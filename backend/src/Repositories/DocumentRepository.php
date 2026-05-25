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

    public function byProject(int $projectId): array
    {
        $statement = $this->pdo->prepare(
            "SELECT d.*, u.name AS owner_name
             FROM documents d
             LEFT JOIN users u ON u.id = d.owner_user_id
             WHERE d.project_id = :project_id AND d.is_deleted = FALSE
             ORDER BY d.updated_at DESC, d.created_at DESC",
        );
        $statement->execute(['project_id' => $projectId]);

        return $statement->fetchAll();
    }

    public function byWbs(int $wbsId): array
    {
        $statement = $this->pdo->prepare(
            "SELECT d.*, dl.wbs_item_id, dl.link_type
             FROM document_links dl
             INNER JOIN documents d ON d.id = dl.document_id
             WHERE dl.wbs_item_id = :wbs_id AND d.is_deleted = FALSE
             ORDER BY d.updated_at DESC, d.created_at DESC",
        );
        $statement->execute(['wbs_id' => $wbsId]);

        return $statement->fetchAll();
    }

    public function createWithVersion(array $data, StoredFile $storedFile): array
    {
        $this->pdo->beginTransaction();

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
            'document_code' => $data['document_code'] ?? null,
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
        }

        $this->pdo->commit();

        return $this->find($documentId);
    }

    public function find(int $id): array
    {
        $statement = $this->pdo->prepare("SELECT * FROM documents WHERE id = :id");
        $statement->execute(['id' => $id]);

        return $statement->fetch() ?: [];
    }
}
