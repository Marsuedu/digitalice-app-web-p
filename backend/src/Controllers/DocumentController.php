<?php

declare(strict_types=1);

namespace App\Controllers;

use App\Config\Config;
use App\Http\Request;
use App\Http\Response;
use App\Repositories\DocumentRepository;
use App\Repositories\UserRepository;
use App\Storage\StorageProviderInterface;

final class DocumentController
{
    private const DEFAULT_MAX_UPLOAD_BYTES = 104857600;
    private const DEFAULT_ALLOWED_EXTENSIONS = ['pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'zip'];
    private const VALID_STATUSES = ['in_review', 'observed', 'approved', 'rejected'];
    private const EXTERNAL_CLIENT_VISIBLE_STATUSES = ['in_review', 'observed', 'approved'];

    public function __construct(
        private readonly DocumentRepository $documents,
        private readonly StorageProviderInterface $storage,
        private readonly UserRepository $users,
    ) {
    }

    public function byProject(array $params): void
    {
        $userId = $this->requireUser();
        $projectId = (int) $params['projectId'];
        $this->requireDocumentRead($userId, $projectId);

        Response::json([
            'data' => $this->documents->byProject($projectId, $this->documentStatusFilterFor($userId, $projectId)),
        ]);
    }

    public function byWbs(array $params): void
    {
        $userId = $this->requireUser();
        $wbsId = (int) $params['wbsId'];
        $projectId = $this->documents->projectIdForWbs($wbsId);
        if ($projectId === null) {
            Response::error('wbs_not_found', 'Actividad no encontrada.', 404);
        }
        $this->requireDocumentRead($userId, $projectId);

        Response::json([
            'data' => $this->documents->byWbs($wbsId, $this->documentStatusFilterFor($userId, $projectId)),
        ]);
    }

    public function open(array $params): void
    {
        $userId = $this->requireUser();
        $document = $this->documents->find((int) $params['id']);
        if (!$document) {
            Response::error('document_not_found', 'Documento no encontrado.', 404);
        }
        $projectId = (int) $document['project_id'];
        $this->requireDocumentRead($userId, $projectId);

        $statusFilter = $this->documentStatusFilterFor($userId, $projectId);
        if ($statusFilter !== null && !in_array((string) $document['status'], $statusFilter, true)) {
            Response::error('document_not_found', 'Documento no encontrado.', 404);
        }

        $url = (string) ($document['web_url'] ?? '');
        if ($url === '') {
            Response::error('document_unavailable', 'El documento no tiene una URL disponible.', 404);
        }

        header('Location: ' . $url, true, 302);
        exit;
    }

    public function upload(): void
    {
        $userId = Request::bearerUserId();
        if (!$userId) {
            Response::error('unauthorized', 'Sesión no encontrada.', 401);
        }

        $file = Request::file('file');
        $uploadError = $file['error'] ?? UPLOAD_ERR_NO_FILE;
        if (!$file || $uploadError !== UPLOAD_ERR_OK) {
            if (in_array($uploadError, [UPLOAD_ERR_INI_SIZE, UPLOAD_ERR_FORM_SIZE], true)) {
                Response::error('file_too_large', 'El archivo supera el tamaño máximo permitido de ' . $this->formatBytes($this->maxUploadBytes()) . '.', 413);
            }
            Response::error('file_required', 'Debes adjuntar un archivo válido.', 422);
        }

        $allowedExtensions = $this->allowedExtensions();
        $extension = strtolower(pathinfo((string) ($file['name'] ?? ''), PATHINFO_EXTENSION));
        if ($extension === '' || !in_array($extension, $allowedExtensions, true)) {
            Response::error(
                'file_type_not_allowed',
                'Formato no permitido. Usa: ' . strtoupper(implode(', ', $allowedExtensions)) . '.',
                422,
            );
        }

        if ((int) ($file['size'] ?? 0) > $this->maxUploadBytes()) {
            Response::error('file_too_large', 'El archivo supera el tamaño máximo permitido de ' . $this->formatBytes($this->maxUploadBytes()) . '.', 413);
        }

        $projectId = (int) Request::input('project_id');
        $title = trim((string) Request::input('title', pathinfo((string) $file['name'], PATHINFO_FILENAME)));
        if ($projectId <= 0 || $title === '') {
            Response::error('invalid_payload', 'project_id y title son obligatorios.', 422);
        }

        $userId = Request::bearerUserId();
        if (!$userId) {
            Response::error('unauthorized', 'Sesión no encontrada.', 401);
        }
        if (!$this->users->hasProjectPermission($userId, $projectId, 'documents.upload')) {
            Response::error('forbidden', 'No tienes permiso para cargar documentos en este proyecto.', 403);
        }

        $mimeType = $this->detectMimeType($file);
        $safeName = preg_replace('/[^a-zA-Z0-9._-]+/', '-', (string) $file['name']);
        $prefix = trim((string) Request::input('storage_prefix', 'projects/' . $projectId), '/');
        $objectKey = $prefix . '/' . date('Y/m') . '/' . bin2hex(random_bytes(8)) . '-' . $safeName;

        $storedFile = $this->storage->upload($file, $objectKey, $mimeType);
        $document = $this->documents->createWithVersion([
            'project_id' => $projectId,
            'wbs_item_id' => Request::input('wbs_item_id'),
            'link_type' => Request::input('link_type', 'task'),
            'title' => $title,
            'document_type' => Request::input('document_type'),
            'description' => Request::input('description'),
            'owner_user_id' => Request::input('owner_user_id'),
            'visibility' => Request::input('visibility', 'project'),
            'version_label' => Request::input('version_label', 'v1'),
            'change_comment' => Request::input('change_comment'),
            'created_by' => $userId,
        ], $storedFile);

        Response::json(['data' => $document], 201);
    }

    public function update(array $params): void
    {
        $id = (int) $params['id'];
        $document = $this->documents->find($id);
        if (!$document) {
            Response::error('document_not_found', 'Documento no encontrado.', 404);
        }

        $userId = Request::bearerUserId();
        if (!$userId) {
            Response::error('unauthorized', 'Sesión no encontrada.', 401);
        }
        if (!$this->users->hasProjectPermission($userId, (int) $document['project_id'], 'documents.review')) {
            Response::error('forbidden', 'No tienes permiso para editar el documento.', 403);
        }

        $status = (string) Request::input('status', $document['status']);
        if (!in_array($status, self::VALID_STATUSES, true)) {
            Response::error('invalid_status', 'Estado documental inválido.', 422);
        }

        $updated = $this->documents->update($id, [
            'title' => Request::input('title', $document['title']),
            'document_type' => Request::input('document_type', $document['document_type'] ?? null),
            'description' => Request::input('description', $document['description'] ?? null),
            'status' => $status,
            'owner_user_id' => Request::input('owner_user_id', $document['owner_user_id'] ?? null),
            'visibility' => Request::input('visibility', $document['visibility'] ?? 'project'),
        ], $userId);

        Response::json(['data' => $updated]);
    }

    public function destroy(array $params): void
    {
        $id = (int) $params['id'];
        $document = $this->documents->find($id);
        if (!$document) {
            Response::error('document_not_found', 'Documento no encontrado.', 404);
        }

        $userId = Request::bearerUserId();
        if (!$userId) {
            Response::error('unauthorized', 'SesiÃ³n no encontrada.', 401);
        }
        if (!$this->users->hasProjectPermission($userId, (int) $document['project_id'], 'documents.review')) {
            Response::error('forbidden', 'No tienes permiso para eliminar el documento.', 403);
        }

        if (!$this->documents->delete($id, $userId)) {
            Response::error('document_not_found', 'Documento no encontrado.', 404);
        }

        Response::json(['data' => ['deleted' => true]]);
    }

    private function allowedExtensions(): array
    {
        $configured = (string) Config::get('DOCUMENT_ALLOWED_EXTENSIONS', '');
        if ($configured === '') {
            return self::DEFAULT_ALLOWED_EXTENSIONS;
        }

        $extensions = array_values(array_filter(array_map(
            static fn (string $extension): string => strtolower(trim($extension, " .\t\n\r\0\x0B")),
            explode(',', $configured),
        )));

        return $extensions === [] ? self::DEFAULT_ALLOWED_EXTENSIONS : $extensions;
    }

    private function maxUploadBytes(): int
    {
        return max(1, (int) Config::get('DOCUMENT_MAX_UPLOAD_BYTES', self::DEFAULT_MAX_UPLOAD_BYTES));
    }

    private function detectMimeType(array $file): string
    {
        $tmpName = (string) ($file['tmp_name'] ?? '');
        if ($tmpName !== '' && is_file($tmpName)) {
            $finfo = finfo_open(FILEINFO_MIME_TYPE);
            $detected = $finfo ? finfo_file($finfo, $tmpName) : false;
            if ($finfo) {
                finfo_close($finfo);
            }
            if (is_string($detected) && $detected !== '') {
                return $detected;
            }
        }

        return (string) ($file['type'] ?: 'application/octet-stream');
    }

    private function formatBytes(int $bytes): string
    {
        if ($bytes >= 1024 * 1024) {
            return rtrim(rtrim(number_format($bytes / 1024 / 1024, 1, '.', ''), '0'), '.') . ' MB';
        }

        if ($bytes >= 1024) {
            return rtrim(rtrim(number_format($bytes / 1024, 1, '.', ''), '0'), '.') . ' KB';
        }

        return $bytes . ' B';
    }

    private function requireUser(): int
    {
        $userId = Request::bearerUserId() ?? $this->queryTokenUserId();
        if (!$userId) {
            Response::error('unauthorized', 'SesiÃ³n no encontrada.', 401);
        }

        return $userId;
    }

    private function requireDocumentRead(int $userId, int $projectId): void
    {
        if (!$this->users->hasProjectPermission($userId, $projectId, 'documents.read')) {
            Response::error('forbidden', 'No tienes permiso para ver documentos en este proyecto.', 403);
        }
    }

    private function documentStatusFilterFor(int $userId, int $projectId): ?array
    {
        if ($this->users->isGlobalAdmin($userId)) {
            return null;
        }

        return $this->users->hasProjectRole($userId, $projectId, 'external_client')
            ? self::EXTERNAL_CLIENT_VISIBLE_STATUSES
            : null;
    }

    private function queryTokenUserId(): ?int
    {
        $token = (string) ($_GET['token'] ?? '');
        if ($token === '') {
            return null;
        }

        $payload = json_decode(base64_decode($token, true) ?: '', true);
        $userId = (int) ($payload['user_id'] ?? 0);

        return $userId > 0 ? $userId : null;
    }
}
