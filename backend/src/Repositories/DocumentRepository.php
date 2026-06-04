<?php

declare(strict_types=1);

namespace App\Repositories;

use App\Storage\StoredFile;
use PDO;

final class DocumentRepository
{
    public function __construct(private readonly PDO $pdo)
    {
    }

    public function byProject(int $projectId, ?array $allowedStatuses = null): array
    {
        [$statusSql, $statusParams] = $this->statusFilterSql($allowedStatuses);
        $statement = $this->pdo->prepare(
            "SELECT d.*, u.name AS owner_name, cu.name AS created_by_name, uu.name AS updated_by_name,
                    dl.wbs_item_id, dl.link_type, w.wbs_code, w.title AS wbs_title
             FROM documents d
             LEFT JOIN users u ON u.id = d.owner_user_id
             LEFT JOIN users cu ON cu.id = d.created_by
             LEFT JOIN users uu ON uu.id = d.updated_by
             LEFT JOIN document_links dl ON dl.document_id = d.id
             LEFT JOIN wbs_items w ON w.id = dl.wbs_item_id
             WHERE d.project_id = :project_id AND d.is_deleted = FALSE
             {$statusSql}
             ORDER BY d.updated_at DESC, d.created_at DESC",
        );
        $statement->execute(['project_id' => $projectId, ...$statusParams]);

        return $statement->fetchAll();
    }

    public function byWbs(int $wbsId, ?array $allowedStatuses = null): array
    {
        [$statusSql, $statusParams] = $this->statusFilterSql($allowedStatuses);
        $statement = $this->pdo->prepare(
            "SELECT d.*, cu.name AS created_by_name, uu.name AS updated_by_name, dl.wbs_item_id, dl.link_type
             FROM document_links dl
             INNER JOIN documents d ON d.id = dl.document_id
             LEFT JOIN users cu ON cu.id = d.created_by
             LEFT JOIN users uu ON uu.id = d.updated_by
             WHERE dl.wbs_item_id = :wbs_id AND d.is_deleted = FALSE
             {$statusSql}
             ORDER BY d.updated_at DESC, d.created_at DESC",
        );
        $statement->execute(['wbs_id' => $wbsId, ...$statusParams]);

        return $statement->fetchAll();
    }

    public function createWithVersion(array $data, StoredFile $storedFile): array
    {
        $this->pdo->beginTransaction();
        $documentCode = $this->nextDocumentCode((int) $data['project_id']);

        $statement = $this->pdo->prepare(
            "INSERT INTO documents (
                project_id, title, document_code, document_type, description, status,
                storage_provider, storage_container, storage_path, external_file_id, web_url,
                mime_type, file_size_bytes, checksum_sha256, current_version_number, owner_user_id, due_date,
                visibility, created_by, updated_by
             ) VALUES (
                :project_id, :title, :document_code, :document_type, :description, 'uploaded',
                :storage_provider, :storage_container, :storage_path, :external_file_id, :web_url,
                :mime_type, :file_size_bytes, :checksum_sha256, 1, :owner_user_id, :due_date,
                :visibility, :created_by, :updated_by
             )",
        );
        $statement->execute([
            'project_id' => $data['project_id'],
            'title' => $data['title'],
            'document_code' => $documentCode,
            'document_type' => $data['document_type'] ?? null,
            'description' => $data['description'] ?? null,
            'storage_provider' => $storedFile->provider,
            'storage_container' => $storedFile->container,
            'storage_path' => $storedFile->path,
            'external_file_id' => $storedFile->externalId,
            'web_url' => $storedFile->webUrl,
            'mime_type' => $storedFile->mimeType,
            'file_size_bytes' => $storedFile->sizeBytes,
            'checksum_sha256' => $storedFile->checksumSha256,
            'owner_user_id' => $data['owner_user_id'] ?? null,
            'due_date' => $data['due_date'] ?? null,
            'visibility' => $data['visibility'] ?? 'project',
            'created_by' => $data['created_by'] ?? null,
            'updated_by' => $data['created_by'] ?? null,
        ]);

        $documentId = (int) $this->pdo->lastInsertId();
        $this->insertAuditLog(
            (int) $data['project_id'],
            $documentId,
            'Documento cargado',
            null,
            [
                'title' => $data['title'],
                'document_code' => $documentCode,
                'status' => 'uploaded',
                'storage_provider' => $storedFile->provider,
            ],
            $data['created_by'] ?? null,
        );

        $statement = $this->pdo->prepare(
            "INSERT INTO document_versions (
                document_id, version_number, version_label, storage_provider, storage_container,
                storage_path, external_file_id, web_url, mime_type, file_size_bytes,
                checksum_sha256, etag, change_comment, uploaded_by
             ) VALUES (
                :document_id, 1, :version_label, :storage_provider, :storage_container,
                :storage_path, :external_file_id, :web_url, :mime_type, :file_size_bytes,
                :checksum_sha256, :etag, :change_comment, :uploaded_by
             )",
        );
        $statement->execute([
            'document_id' => $documentId,
            'version_label' => $data['version_label'] ?? 'v1',
            'storage_provider' => $storedFile->provider,
            'storage_container' => $storedFile->container,
            'storage_path' => $storedFile->path,
            'external_file_id' => $storedFile->externalId,
            'web_url' => $storedFile->webUrl,
            'mime_type' => $storedFile->mimeType,
            'file_size_bytes' => $storedFile->sizeBytes,
            'checksum_sha256' => $storedFile->checksumSha256,
            'etag' => $storedFile->externalId,
            'change_comment' => $data['change_comment'] ?? null,
            'uploaded_by' => $data['created_by'] ?? null,
        ]);

        if (!empty($data['wbs_item_id'])) {
            $statement = $this->pdo->prepare(
                "INSERT INTO document_links (
                    project_id, document_id, wbs_item_id, link_type, is_required, requirement_status, created_by
                 ) VALUES (
                    :project_id, :document_id, :wbs_item_id, :link_type, :is_required, :requirement_status, :created_by
                 )",
            );
            $statement->execute([
                'project_id' => $data['project_id'],
                'document_id' => $documentId,
                'wbs_item_id' => $data['wbs_item_id'],
                'link_type' => $data['link_type'] ?? 'task',
                'is_required' => !empty($data['is_required']) ? 1 : 0,
                'requirement_status' => $data['requirement_status'] ?? 'deliverable',
                'created_by' => $data['created_by'] ?? null,
            ]);

            $statement = $this->pdo->prepare(
                "INSERT INTO audit_logs (
                    user_id, project_id, entity_type, entity_id, action, old_values, new_values, ip_address, user_agent
                 ) VALUES (
                    :user_id, :project_id, 'wbs_item', :entity_id, 'Documento cargado',
                    NULL, :new_values, :ip_address, :user_agent
                 )",
            );
            $statement->execute([
                'user_id' => $data['created_by'] ?? null,
                'project_id' => $data['project_id'],
                'entity_id' => $data['wbs_item_id'],
                'new_values' => json_encode([
                    'document_id' => $documentId,
                    'document_code' => $documentCode,
                    'title' => $data['title'],
                    'storage_provider' => $storedFile->provider,
                ], JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE),
                'ip_address' => $_SERVER['REMOTE_ADDR'] ?? null,
                'user_agent' => $_SERVER['HTTP_USER_AGENT'] ?? null,
            ]);
        }

        $this->pdo->commit();

        return $this->find($documentId);
    }

    public function update(int $id, array $data, int $userId): array
    {
        $current = $this->find($id);
        if (!$current) {
            return [];
        }

        $next = [
            'title' => $data['title'] ?? $current['title'],
            'document_code' => $current['document_code'],
            'document_type' => $data['document_type'] ?? $current['document_type'],
            'description' => $data['description'] ?? $current['description'],
            'status' => $data['status'] ?? $current['status'],
            'owner_user_id' => $data['owner_user_id'] ?? $current['owner_user_id'],
            'due_date' => $current['due_date'],
            'visibility' => $data['visibility'] ?? $current['visibility'],
        ];

        $statement = $this->pdo->prepare(
            "UPDATE documents
             SET title = :title,
                 document_code = :document_code,
                 document_type = :document_type,
                 description = :description,
                 status = :status,
                 owner_user_id = :owner_user_id,
                 due_date = :due_date,
                 visibility = :visibility,
                 updated_by = :updated_by
             WHERE id = :id AND is_deleted = FALSE",
        );
        $statement->execute([
            'id' => $id,
            'updated_by' => $userId,
            ...$next,
        ]);

        $oldValues = [];
        $newValues = [];
        foreach ($next as $key => $value) {
            if ((string) ($current[$key] ?? '') === (string) ($value ?? '')) {
                continue;
            }
            $oldValues[$key] = $current[$key] ?? null;
            $newValues[$key] = $value;
        }

        if ($newValues !== []) {
            $this->insertAuditLog((int) $current['project_id'], $id, 'Documento actualizado', $oldValues, $newValues, $userId);
            foreach ($this->linkedWbsIds($id) as $wbsId) {
                $this->insertWbsDocumentAudit((int) $current['project_id'], $wbsId, 'Documento actualizado', $newValues, $userId);
            }
        }

        return $this->find($id);
    }

    public function delete(int $id, int $userId): bool
    {
        $current = $this->find($id);
        if (!$current) {
            return false;
        }

        $statement = $this->pdo->prepare(
            "UPDATE documents
             SET is_deleted = TRUE,
                 updated_by = :updated_by
             WHERE id = :id AND is_deleted = FALSE",
        );
        $statement->execute([
            'id' => $id,
            'updated_by' => $userId,
        ]);

        if ($statement->rowCount() === 0) {
            return false;
        }

        $this->insertAuditLog(
            (int) $current['project_id'],
            $id,
            'Documento eliminado',
            [
                'is_deleted' => false,
                'title' => $current['title'] ?? null,
                'document_code' => $current['document_code'] ?? null,
            ],
            [
                'is_deleted' => true,
                'title' => $current['title'] ?? null,
                'document_code' => $current['document_code'] ?? null,
            ],
            $userId,
        );

        foreach ($this->linkedWbsIds($id) as $wbsId) {
            $this->insertWbsDocumentAudit((int) $current['project_id'], $wbsId, 'Documento eliminado', [
                'document_id' => $id,
                'document_code' => $current['document_code'] ?? null,
                'title' => $current['title'] ?? null,
            ], $userId);
        }

        return true;
    }

    public function find(int $id): array
    {
        $statement = $this->pdo->prepare(
            "SELECT d.*, cu.name AS created_by_name, uu.name AS updated_by_name
             FROM documents d
             LEFT JOIN users cu ON cu.id = d.created_by
             LEFT JOIN users uu ON uu.id = d.updated_by
             WHERE d.id = :id AND d.is_deleted = FALSE",
        );
        $statement->execute(['id' => $id]);

        return $statement->fetch() ?: [];
    }

    public function projectIdForWbs(int $wbsId): ?int
    {
        $statement = $this->pdo->prepare(
            "SELECT project_id
             FROM wbs_items
             WHERE id = :id AND is_deleted = FALSE
             LIMIT 1",
        );
        $statement->execute(['id' => $wbsId]);
        $value = $statement->fetchColumn();

        return $value === false ? null : (int) $value;
    }

    private function insertAuditLog(int $projectId, int $documentId, string $action, ?array $oldValues, array $newValues, ?int $userId): void
    {
        $statement = $this->pdo->prepare(
            "INSERT INTO audit_logs (
                user_id, project_id, entity_type, entity_id, action, old_values, new_values, ip_address, user_agent
             ) VALUES (
                :user_id, :project_id, 'document', :entity_id, :action,
                :old_values, :new_values, :ip_address, :user_agent
             )",
        );
        $statement->execute([
            'user_id' => $userId,
            'project_id' => $projectId,
            'entity_id' => $documentId,
            'action' => $action,
            'old_values' => $oldValues === null ? null : json_encode($oldValues, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE),
            'new_values' => json_encode($newValues, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE),
            'ip_address' => $_SERVER['REMOTE_ADDR'] ?? null,
            'user_agent' => $_SERVER['HTTP_USER_AGENT'] ?? null,
        ]);
    }

    private function nextDocumentCode(int $projectId): string
    {
        $project = $this->pdo->prepare("SELECT code FROM projects WHERE id = :id LIMIT 1");
        $project->execute(['id' => $projectId]);
        $projectCode = strtoupper((string) ($project->fetchColumn() ?: 'PRJ'));
        $prefix = preg_replace('/[^A-Z0-9]+/', '-', $projectCode) ?: 'PRJ';
        $prefix = trim($prefix, '-');

        $statement = $this->pdo->prepare(
            "SELECT document_code
             FROM documents
             WHERE project_id = :project_id
               AND document_code LIKE :prefix
             ORDER BY id DESC
             LIMIT 1
             FOR UPDATE",
        );
        $statement->execute([
            'project_id' => $projectId,
            'prefix' => $prefix . '-DOC-%',
        ]);

        $lastCode = (string) ($statement->fetchColumn() ?: '');
        $next = 1;
        if (preg_match('/-DOC-(\d+)$/', $lastCode, $matches)) {
            $next = ((int) $matches[1]) + 1;
        }

        return sprintf('%s-DOC-%04d', $prefix, $next);
    }

    private function linkedWbsIds(int $documentId): array
    {
        $statement = $this->pdo->prepare(
            "SELECT wbs_item_id
             FROM document_links
             WHERE document_id = :document_id AND wbs_item_id IS NOT NULL",
        );
        $statement->execute(['document_id' => $documentId]);

        return array_map('intval', $statement->fetchAll(PDO::FETCH_COLUMN));
    }

    private function insertWbsDocumentAudit(int $projectId, int $wbsId, string $action, array $newValues, ?int $userId): void
    {
        $statement = $this->pdo->prepare(
            "INSERT INTO audit_logs (
                user_id, project_id, entity_type, entity_id, action, old_values, new_values, ip_address, user_agent
             ) VALUES (
                :user_id, :project_id, 'wbs_item', :entity_id, :action,
                NULL, :new_values, :ip_address, :user_agent
             )",
        );
        $statement->execute([
            'user_id' => $userId,
            'project_id' => $projectId,
            'entity_id' => $wbsId,
            'action' => $action,
            'new_values' => json_encode($newValues, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE),
            'ip_address' => $_SERVER['REMOTE_ADDR'] ?? null,
            'user_agent' => $_SERVER['HTTP_USER_AGENT'] ?? null,
        ]);
    }

    private function statusFilterSql(?array $allowedStatuses): array
    {
        if ($allowedStatuses === null) {
            return ['', []];
        }

        $allowedStatuses = array_values(array_unique(array_filter(
            $allowedStatuses,
            static fn (mixed $status): bool => is_string($status) && $status !== '',
        )));
        if ($allowedStatuses === []) {
            return [' AND 1 = 0', []];
        }

        $placeholders = [];
        $params = [];
        foreach ($allowedStatuses as $index => $status) {
            $name = 'status_' . $index;
            $placeholders[] = ':' . $name;
            $params[$name] = $status;
        }

        return [' AND d.status IN (' . implode(',', $placeholders) . ')', $params];
    }
}
