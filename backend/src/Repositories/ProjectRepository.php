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

    public function visibleForUser(int $userId, bool $isGlobalAdmin): array
    {
        if ($isGlobalAdmin) {
            $projects = $this->all();
        } else {
            $statement = $this->pdo->prepare(
                "SELECT DISTINCT p.*, u.name AS project_manager_name
                 FROM projects p
                 LEFT JOIN users u ON u.id = p.project_manager_id
                 INNER JOIN project_members pm ON pm.project_id = p.id
                 WHERE p.is_deleted = FALSE
                   AND pm.user_id = :user_id
                   AND pm.status = 'active'
                 ORDER BY p.created_at DESC",
            );
            $statement->execute(['user_id' => $userId]);
            $projects = $statement->fetchAll();
        }

        return array_map(fn (array $project) => [
            ...$project,
            'user_roles' => $this->userProjectRoles($userId, (int) $project['id']),
            'permissions' => $this->userProjectPermissions($userId, (int) $project['id'], $isGlobalAdmin),
        ], $projects);
    }

    public function userCanAccess(int $projectId, int $userId, bool $isGlobalAdmin): bool
    {
        if ($isGlobalAdmin) {
            return true;
        }

        $statement = $this->pdo->prepare(
            "SELECT 1
             FROM project_members
             WHERE project_id = :project_id
               AND user_id = :user_id
               AND status = 'active'
             LIMIT 1",
        );
        $statement->execute([
            'project_id' => $projectId,
            'user_id' => $userId,
        ]);

        return (bool) $statement->fetchColumn();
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

    public function create(array $data): array
    {
        $startDate = $this->nullable($data['start_date'] ?? null);
        $endDate = $this->nullable($data['end_date'] ?? null);
        $baselineStartDate = $this->nullable($data['baseline_start_date'] ?? null) ?? $startDate;
        $baselineEndDate = $this->nullable($data['baseline_end_date'] ?? null) ?? $endDate;

        $statement = $this->pdo->prepare(
            "INSERT INTO projects (
                organization_id, code, name, client_name, description, project_manager_id,
                start_date, end_date, baseline_start_date, baseline_end_date, progress_percent,
                status, priority, risk_status, created_by
             ) VALUES (
                :organization_id, :code, :name, :client_name, :description, :project_manager_id,
                :start_date, :end_date, :baseline_start_date, :baseline_end_date, 0,
                :status, :priority, :risk_status, :created_by
             )",
        );
        $statement->execute([
            'organization_id' => $this->nullableInt($data['organization_id'] ?? null),
            'code' => $data['code'],
            'name' => $data['name'],
            'client_name' => $this->nullable($data['client_name'] ?? null),
            'description' => $this->nullable($data['description'] ?? null),
            'project_manager_id' => $this->nullableInt($data['project_manager_id'] ?? null),
            'start_date' => $startDate,
            'end_date' => $endDate,
            'baseline_start_date' => $baselineStartDate,
            'baseline_end_date' => $baselineEndDate,
            'status' => $data['status'] ?? 'draft',
            'priority' => $data['priority'] ?? 'medium',
            'risk_status' => $data['risk_status'] ?? 'green',
            'created_by' => $this->nullableInt($data['created_by'] ?? null),
        ]);

        return $this->find((int) $this->pdo->lastInsertId()) ?? [];
    }

    public function update(int $id, array $data): ?array
    {
        $current = $this->find($id);
        if (!$current) {
            return null;
        }

        $startDate = $this->nullable($data['start_date'] ?? $current['start_date'] ?? null);
        $endDate = $this->nullable($data['end_date'] ?? $current['end_date'] ?? null);
        $baselineStartDate = $this->nullable($data['baseline_start_date'] ?? $current['baseline_start_date'] ?? null) ?? $startDate;
        $baselineEndDate = $this->nullable($data['baseline_end_date'] ?? $current['baseline_end_date'] ?? null) ?? $endDate;

        $statement = $this->pdo->prepare(
            "UPDATE projects
             SET organization_id = :organization_id,
                 code = :code,
                 name = :name,
                 client_name = :client_name,
                 description = :description,
                 project_manager_id = :project_manager_id,
                 start_date = :start_date,
                 end_date = :end_date,
                 baseline_start_date = :baseline_start_date,
                 baseline_end_date = :baseline_end_date,
                 status = :status,
                 priority = :priority,
                 risk_status = :risk_status,
                 updated_by = :updated_by
             WHERE id = :id AND is_deleted = FALSE",
        );
        $statement->execute([
            'id' => $id,
            'organization_id' => $this->nullableInt($data['organization_id'] ?? $current['organization_id'] ?? null),
            'code' => $data['code'] ?? $current['code'],
            'name' => $data['name'] ?? $current['name'],
            'client_name' => $this->nullable($data['client_name'] ?? $current['client_name'] ?? null),
            'description' => $this->nullable($data['description'] ?? $current['description'] ?? null),
            'project_manager_id' => $this->nullableInt($data['project_manager_id'] ?? $current['project_manager_id'] ?? null),
            'start_date' => $startDate,
            'end_date' => $endDate,
            'baseline_start_date' => $baselineStartDate,
            'baseline_end_date' => $baselineEndDate,
            'status' => $data['status'] ?? $current['status'],
            'priority' => $data['priority'] ?? $current['priority'],
            'risk_status' => $data['risk_status'] ?? $current['risk_status'],
            'updated_by' => $this->nullableInt($data['updated_by'] ?? null),
        ]);

        return $this->find($id);
    }

    public function delete(int $id, int $userId): bool
    {
        $statement = $this->pdo->prepare(
            "UPDATE projects
             SET is_deleted = TRUE,
                 updated_by = :updated_by
             WHERE id = :id AND is_deleted = FALSE",
        );
        $statement->execute([
            'id' => $id,
            'updated_by' => $userId,
        ]);

        return $statement->rowCount() > 0;
    }

    public function dashboard(int $projectId, ?array $documentStatuses = null): array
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

        [$documentStatusSql, $documentStatusParams] = $this->documentStatusFilterSql($documentStatuses);
        $statement = $this->pdo->prepare(
            "SELECT
                COUNT(*) AS total_documents,
                SUM(status = 'approved') AS approved_documents,
                SUM(status = 'observed') AS observed_documents,
                SUM(status = 'in_review') AS in_review_documents,
                SUM(status = 'rejected') AS rejected_documents,
                SUM(status IN ('uploaded','in_review','pending_upload','rejected','expired')) AS pending_documents
             FROM documents
             WHERE project_id = :project_id AND is_deleted = FALSE
             {$documentStatusSql}",
        );
        $statement->execute(['project_id' => $projectId, ...$documentStatusParams]);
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

    private function nullable(mixed $value): mixed
    {
        return $value === '' ? null : $value;
    }

    private function nullableInt(mixed $value): ?int
    {
        if ($value === null || $value === '') {
            return null;
        }

        return (int) $value;
    }

    private function documentStatusFilterSql(?array $documentStatuses): array
    {
        if ($documentStatuses === null) {
            return ['', []];
        }

        $documentStatuses = array_values(array_unique(array_filter(
            $documentStatuses,
            static fn (mixed $status): bool => is_string($status) && $status !== '',
        )));
        if ($documentStatuses === []) {
            return [' AND 1 = 0', []];
        }

        $placeholders = [];
        $params = [];
        foreach ($documentStatuses as $index => $status) {
            $name = 'document_status_' . $index;
            $placeholders[] = ':' . $name;
            $params[$name] = $status;
        }

        return [' AND status IN (' . implode(',', $placeholders) . ')', $params];
    }

    private function userProjectPermissions(int $userId, int $projectId, bool $isGlobalAdmin): array
    {
        $statement = $this->pdo->prepare(
            "SELECT DISTINCT p.code
             FROM project_members pm
             INNER JOIN role_permissions rp ON rp.role_id = pm.role_id
             INNER JOIN permissions p ON p.id = rp.permission_id
             WHERE pm.user_id = :user_id
               AND pm.project_id = :project_id
               AND pm.status = 'active'
             ORDER BY p.code",
        );
        $statement->execute([
            'user_id' => $userId,
            'project_id' => $projectId,
        ]);
        $permissions = array_map('strval', $statement->fetchAll(PDO::FETCH_COLUMN));

        if (!$isGlobalAdmin) {
            return $permissions;
        }

        $global = $this->pdo->query("SELECT code FROM permissions ORDER BY code")->fetchAll(PDO::FETCH_COLUMN);
        return array_values(array_unique([...$permissions, ...array_map('strval', $global)]));
    }

    private function userProjectRoles(int $userId, int $projectId): array
    {
        $statement = $this->pdo->prepare(
            "SELECT DISTINCT r.name
             FROM project_members pm
             INNER JOIN roles r ON r.id = pm.role_id
             WHERE pm.user_id = :user_id
               AND pm.project_id = :project_id
               AND pm.status = 'active'
             ORDER BY r.name",
        );
        $statement->execute([
            'user_id' => $userId,
            'project_id' => $projectId,
        ]);

        return array_map('strval', $statement->fetchAll(PDO::FETCH_COLUMN));
    }
}
