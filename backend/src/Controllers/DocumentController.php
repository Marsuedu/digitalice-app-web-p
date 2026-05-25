<?php

declare(strict_types=1);

namespace App\Controllers;

use App\Http\Request;
use App\Http\Response;
use App\Repositories\DocumentRepository;
use App\Storage\StorageProviderInterface;

final class DocumentController
{
    public function __construct(
        private readonly DocumentRepository $documents,
        private readonly StorageProviderInterface $storage,
    ) {
    }

    public function byProject(array $params): void
    {
        Response::json(['data' => $this->documents->byProject((int) $params['projectId'])]);
    }

    public function byWbs(array $params): void
    {
        Response::json(['data' => $this->documents->byWbs((int) $params['wbsId'])]);
    }

    public function upload(): void
    {
        $file = Request::file('file');
        if (!$file || ($file['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_OK) {
            Response::error('file_required', 'Debes adjuntar un archivo válido.', 422);
        }

        $projectId = (int) Request::input('project_id');
        $title = trim((string) Request::input('title', pathinfo((string) $file['name'], PATHINFO_FILENAME)));
        if ($projectId <= 0 || $title === '') {
            Response::error('invalid_payload', 'project_id y title son obligatorios.', 422);
        }

        $mimeType = $file['type'] ?: 'application/octet-stream';
        $safeName = preg_replace('/[^a-zA-Z0-9._-]+/', '-', (string) $file['name']);
        $prefix = trim((string) Request::input('storage_prefix', 'projects/' . $projectId), '/');
        $objectKey = $prefix . '/' . date('Y/m') . '/' . bin2hex(random_bytes(8)) . '-' . $safeName;

        $storedFile = $this->storage->upload($file, $objectKey, $mimeType);
        $document = $this->documents->createWithVersion([
            'project_id' => $projectId,
            'wbs_item_id' => Request::input('wbs_item_id'),
            'link_type' => Request::input('link_type', 'task'),
            'title' => $title,
            'document_code' => Request::input('document_code'),
            'document_type' => Request::input('document_type'),
            'description' => Request::input('description'),
            'owner_user_id' => Request::input('owner_user_id'),
            'due_date' => Request::input('due_date'),
            'visibility' => Request::input('visibility', 'project'),
            'version_label' => Request::input('version_label', 'v1'),
            'change_comment' => Request::input('change_comment'),
            'created_by' => Request::input('created_by'),
        ], $storedFile);

        Response::json(['data' => $document], 201);
    }
}
