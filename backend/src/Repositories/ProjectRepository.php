<?php

declare(strict_types=1);

namespace App\Repositories;

use PDO;

final class ProjectRepository
{
    public function __construct(private readonly PDO $pdo)
    {
    }

    public function all(): array
    {
        $sql = "SELECT p.*, u.name AS project_manager_name
                FROM projects p
                LEFT JOIN users u ON u.id = p.project_manager_id
                WHERE p.is_deleted = FALSE
                ORDER BY p.created_at DESC";

        return $this->pdo->query($sql)->fetchAll();
    }

    public function find(int $id): ?array
    {
        $statement = $this->pdo->prepare(
            "SELECT p.*, u.name AS project_manager_name
             FROM projects p
             LEFT JOIN users u ON u.id = p.project_manager_id
             WHERE p.id = :id AND p.is_deleted = FALSE",
        );
        $statement->execute(['id' => $id]);
        $project = $statement->fetch();

        return $project ?: null;
    }

    public function dashboard(int $projectId): array
    {
        $statement = $this->pdo->prepare(
            "SELECT
                COUNT(*) AS total_items,
                SUM(status = 'completed') AS completed_items,
                SUM(status = 'delayed') AS delayed_items,
                AVG(progress_percent) AS average_progress
             FROM wbs_items
             WHERE project_id = :project_id AND is_deleted = FALSE",
        );
        $statement->execute(['project_id' => $projectId]);
        $wbs = $statement->fetch() ?: [];

        $statement = $this->pdo->prepare(
            "SELECT
                COUNT(*) AS total_documents,
                SUM(status = 'approved') AS approved_documents,
                SUM(status = 'observed') AS observed_documents,
                SUM(status IN ('uploaded','in_review','pending_upload')) AS pending_documents
             FROM documents
             WHERE project_id = :project_id AND is_deleted = FALSE",
        );
        $statement->execute(['project_id' => $projectId]);
        $documents = $statement->fetch() ?: [];

        $statement = $this->pdo->prepare(
            "SELECT COUNT(*) AS open_comments
             FROM comments
             WHERE project_id = :project_id AND status = 'open'",
        );
        $statement->execute(['project_id' => $projectId]);
        $comments = $statement->fetch() ?: [];

        return [
            'wbs' => $wbs,
            'documents' => $documents,
            'comments' => $comments,
        ];
    }
}
