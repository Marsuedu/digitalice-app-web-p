<?php

declare(strict_types=1);

namespace App\Repositories;

use PDO;

final class WbsRepository
{
    public function __construct(private readonly PDO $pdo)
    {
    }

    public function byProject(int $projectId): array
    {
        $statement = $this->pdo->prepare(
            "SELECT w.*, u.name AS owner_name
             FROM wbs_items w
             LEFT JOIN users u ON u.id = w.owner_user_id
             WHERE w.project_id = :project_id AND w.is_deleted = FALSE
             ORDER BY COALESCE(w.parent_id, 0), w.sort_order, w.start_date, w.id",
        );
        $statement->execute(['project_id' => $projectId]);

        return $statement->fetchAll();
    }

    public function dependenciesByProject(int $projectId): array
    {
        $statement = $this->pdo->prepare(
            "SELECT *
             FROM wbs_dependencies
             WHERE project_id = :project_id
             ORDER BY id",
        );
        $statement->execute(['project_id' => $projectId]);

        return $statement->fetchAll();
    }

    public function stats(int $projectId): array
    {
        $statement = $this->pdo->prepare(
            "SELECT status, COUNT(*) AS total
             FROM wbs_items
             WHERE project_id = :project_id AND is_deleted = FALSE
             GROUP BY status",
        );
        $statement->execute(['project_id' => $projectId]);

        return $statement->fetchAll();
    }
}
