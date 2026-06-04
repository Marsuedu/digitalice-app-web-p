<?php

declare(strict_types=1);

namespace App\Repositories;

use PDO;

final class WbsRepository
{
    private static bool $statusEnumChecked = false;

    public function __construct(private readonly PDO $pdo)
    {
    }

    public function byProject(int $projectId): array
    {
        $statement = $this->pdo->prepare(
            "SELECT w.*, u.name AS owner_name, u.avatar_url AS owner_avatar_url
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

    public function create(int $projectId, array $data): array
    {
        $this->ensureStatusEnum();
        $previousProjectEnd = $this->projectEndDate($projectId);
        $startDate = $this->nullable($data['start_date'] ?? null);
        $endDate = $this->nullable($data['end_date'] ?? null);
        $baselineStartDate = $this->nullable($data['baseline_start_date'] ?? null) ?? $startDate;
        $baselineEndDate = $this->nullable($data['baseline_end_date'] ?? null) ?? $endDate;
        $itemType = $data['item_type'] ?? 'task';
        $parentId = $this->nullableInt($data['parent_id'] ?? null);
        $wbsCode = $this->nextWbsCode($projectId, $itemType, $parentId);
        $dependencyCreated = false;

        $statement = $this->pdo->prepare(
            "INSERT INTO wbs_items (
                project_id, parent_id, item_type, wbs_code, title, description, owner_user_id,
                start_date, end_date, baseline_start_date, baseline_end_date, duration_days,
                progress_percent, weight, status, risk_status, priority, sort_order,
                acceptance_criteria, created_by
             ) VALUES (
                :project_id, :parent_id, :item_type, :wbs_code, :title, :description, :owner_user_id,
                :start_date, :end_date, :baseline_start_date, :baseline_end_date, :duration_days,
                :progress_percent, :weight, :status, :risk_status, :priority, :sort_order,
                :acceptance_criteria, :created_by
             )",
        );
        $statement->execute([
            'project_id' => $projectId,
            'parent_id' => $parentId,
            'item_type' => $itemType,
            'wbs_code' => $wbsCode,
            'title' => $data['title'],
            'description' => $this->nullable($data['description'] ?? null),
            'owner_user_id' => $this->nullableInt($data['owner_user_id'] ?? null),
            'start_date' => $startDate,
            'end_date' => $endDate,
            'baseline_start_date' => $baselineStartDate,
            'baseline_end_date' => $baselineEndDate,
            'duration_days' => $this->nullableInt($data['duration_days'] ?? null),
            'progress_percent' => $this->clampPercent($data['progress_percent'] ?? 0),
            'weight' => $this->nullableFloat($data['weight'] ?? 1) ?? 1,
            'status' => $data['status'] ?? 'not_started',
            'risk_status' => $data['risk_status'] ?? 'green',
            'priority' => $data['priority'] ?? 'medium',
            'sort_order' => $this->nullableInt($data['sort_order'] ?? 999) ?? 999,
            'acceptance_criteria' => $this->nullable($data['acceptance_criteria'] ?? null),
            'created_by' => $this->nullableInt($data['created_by'] ?? null),
        ]);

        $itemId = (int) $this->pdo->lastInsertId();
        $dependencyCreated = $this->createDependencies(
            $projectId,
            $itemId,
            $data['dependencies'] ?? [],
            $this->nullableInt($data['created_by'] ?? null),
        ) > 0;
        $createdItem = $this->find($itemId) ?? [];
        $this->insertCreationAuditLog($createdItem, $this->nullableInt($data['created_by'] ?? null));
        $this->recalculateSingleItemFromDependencies(
            $itemId,
            $this->nullableInt($data['created_by'] ?? null),
            'Reprogramación por dependencia inicial',
        );
        $this->recalculateAncestors($parentId);
        $this->recalculateProjectDates($projectId);
        $newProjectEnd = $this->projectEndDate($projectId);

        return [
            'item' => $this->find($itemId) ?? [],
            'schedule_changed' => $previousProjectEnd !== $newProjectEnd,
            'dependency_created' => $dependencyCreated,
        ];
    }

    public function belongsToProject(int $itemId, int $projectId): bool
    {
        $statement = $this->pdo->prepare(
            "SELECT COUNT(*)
             FROM wbs_items
             WHERE id = :id AND project_id = :project_id AND is_deleted = FALSE",
        );
        $statement->execute([
            'id' => $itemId,
            'project_id' => $projectId,
        ]);

        return (int) $statement->fetchColumn() > 0;
    }

    public function belongsToSameProject(int $firstItemId, int $secondItemId): bool
    {
        $statement = $this->pdo->prepare(
            "SELECT COUNT(*) AS total_items, COUNT(DISTINCT project_id) AS total_projects
             FROM wbs_items
             WHERE id IN (:first_id, :second_id) AND is_deleted = FALSE",
        );
        $statement->execute([
            'first_id' => $firstItemId,
            'second_id' => $secondItemId,
        ]);

        $result = $statement->fetch();

        return (int) ($result['total_items'] ?? 0) === 2 && (int) ($result['total_projects'] ?? 0) === 1;
    }

    public function updateStatus(int $id, string $status, ?int $userId = null): ?array
    {
        $current = $this->find($id);
        if (!$current) {
            return null;
        }

        return $this->update($id, [
            'status' => $status,
            'progress_percent' => match ($status) {
                'completed' => 100,
                'not_started' => 0,
                default => $current['progress_percent'] ?? 0,
            },
        ], $userId, null)['item'] ?? null;
    }

    public function update(int $id, array $data, int $userId, ?string $comment = null): array
    {
        $this->ensureStatusEnum();
        $current = $this->find($id);
        if (!$current) {
            return ['item' => null, 'schedule_changed' => false];
        }

        $projectId = (int) $current['project_id'];
        $previousProjectEnd = $this->projectEndDate($projectId);
        $startDate = $this->nullable($data['start_date'] ?? $current['start_date'] ?? null);
        $endDate = $this->nullable($data['end_date'] ?? $current['end_date'] ?? null);
        $baselineStartDate = array_key_exists('baseline_start_date', $data)
            ? ($this->nullable($data['baseline_start_date']) ?? $startDate)
            : $startDate;
        $baselineEndDate = array_key_exists('baseline_end_date', $data)
            ? ($this->nullable($data['baseline_end_date']) ?? $endDate)
            : $endDate;
        $previousProgress = (float) ($current['progress_percent'] ?? 0);
        $newProgress = $this->clampPercent($data['progress_percent'] ?? $previousProgress);
        $nextItemType = $data['item_type'] ?? $current['item_type'];
        $nextParentId = array_key_exists('parent_id', $data)
            ? $this->nullableInt($data['parent_id'])
            : $this->nullableInt($current['parent_id'] ?? null);

        $next = [
            'item_type' => $nextItemType,
            'parent_id' => $nextParentId,
            'wbs_code' => $this->nullable($data['wbs_code'] ?? $current['wbs_code'] ?? null),
            'title' => $data['title'] ?? $current['title'],
            'description' => $this->nullable($data['description'] ?? $current['description'] ?? null),
            'owner_user_id' => $this->nullableInt($data['owner_user_id'] ?? $current['owner_user_id'] ?? null),
            'start_date' => $startDate,
            'end_date' => $endDate,
            'baseline_start_date' => $baselineStartDate,
            'baseline_end_date' => $baselineEndDate,
            'progress_percent' => $newProgress,
            'status' => $data['status'] ?? $current['status'],
            'risk_status' => $data['risk_status'] ?? $current['risk_status'],
            'priority' => $data['priority'] ?? $current['priority'],
            'acceptance_criteria' => $this->nullable($data['acceptance_criteria'] ?? $current['acceptance_criteria'] ?? null),
        ];
        $datesChanged = (string) ($current['start_date'] ?? '') !== (string) ($next['start_date'] ?? '')
            || (string) ($current['end_date'] ?? '') !== (string) ($next['end_date'] ?? '');

        $statement = $this->pdo->prepare(
            "UPDATE wbs_items
             SET item_type = :item_type,
                 parent_id = :parent_id,
                 wbs_code = :wbs_code,
                 title = :title,
                 description = :description,
                 owner_user_id = :owner_user_id,
                 start_date = :start_date,
                 end_date = :end_date,
                 baseline_start_date = :baseline_start_date,
                 baseline_end_date = :baseline_end_date,
                 progress_percent = :progress_percent,
                 status = :status,
                 risk_status = :risk_status,
                 priority = :priority,
                 acceptance_criteria = :acceptance_criteria,
                 updated_by = :updated_by
             WHERE id = :id AND is_deleted = FALSE",
        );
        $statement->execute([
            'id' => $id,
            'updated_by' => $userId,
            ...$next,
        ]);

        $this->insertProgressLog($current, $next, $userId, $comment);
        $this->insertAuditLog($current, $next, $userId);
        if ($comment !== null && trim($comment) !== '') {
            $this->insertComment($current, $comment, $userId);
        }
        $selfScheduleChanged = false;
        if (array_key_exists('dependencies', $data) && is_array($data['dependencies'])) {
            $this->replaceDependencies($projectId, $id, $data['dependencies'], $userId);
            $selfScheduleChanged = $this->recalculateSingleItemFromDependencies(
                $id,
                $userId,
                'Reprogramación por cambio de dependencias',
            );
        }

        $this->recalculateAncestors($this->nullableInt($current['parent_id'] ?? null));
        $cascadeChanged = ($datesChanged || $selfScheduleChanged) ? $this->recalculateScheduleFrom($id, $userId) : false;
        $this->recalculateProjectDates($projectId);
        $newProjectEnd = $this->projectEndDate($projectId);

        return [
            'item' => $this->find($id),
            'schedule_changed' => $previousProjectEnd !== $newProjectEnd || $datesChanged || $selfScheduleChanged || $cascadeChanged,
        ];
    }

    public function history(int $id): array
    {
        $statement = $this->pdo->prepare(
            "(SELECT
                'comment' AS event_type,
                c.comment_text AS message,
                NULL AS old_values,
                NULL AS new_values,
                c.created_at,
                u.name AS user_name
             FROM comments c
             LEFT JOIN users u ON u.id = c.created_by
             WHERE c.entity_type = 'wbs_item' AND c.entity_id = :comment_id)
             UNION ALL
             (SELECT
                'history' AS event_type,
                a.action AS message,
                a.old_values,
                a.new_values,
                a.created_at,
                u.name AS user_name
             FROM audit_logs a
             LEFT JOIN users u ON u.id = a.user_id
             WHERE a.entity_type = 'wbs_item' AND a.entity_id = :audit_id)
             ORDER BY created_at DESC
             LIMIT 80",
        );
        $statement->execute([
            'comment_id' => $id,
            'audit_id' => $id,
        ]);

        return $statement->fetchAll();
    }

    public function addComment(int $id, string $comment, int $userId): ?array
    {
        $current = $this->find($id);
        if (!$current || trim($comment) === '') {
            return null;
        }

        $this->insertComment($current, $comment, $userId);

        return $current;
    }

    public function find(int $id): ?array
    {
        $statement = $this->pdo->prepare(
            "SELECT w.*, u.name AS owner_name, u.avatar_url AS owner_avatar_url
             FROM wbs_items w
             LEFT JOIN users u ON u.id = w.owner_user_id
             WHERE w.id = :id AND w.is_deleted = FALSE",
        );
        $statement->execute(['id' => $id]);
        $item = $statement->fetch();

        return $item ?: null;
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

    public function recalculateScheduleFrom(int $predecessorId, ?int $userId = null): bool
    {
        $this->ensureStatusEnum();
        $predecessor = $this->find($predecessorId);
        if (!$predecessor) {
            return false;
        }

        $scheduleChanged = false;
        $queue = [$predecessorId];
        $visited = [];

        while ($queue !== []) {
            $currentId = array_shift($queue);
            if (isset($visited[$currentId])) {
                continue;
            }
            $visited[$currentId] = true;

            foreach ($this->successorsFor($currentId) as $successor) {
                $nextDates = $this->calculateSuccessorDates($successor);
                if ($nextDates === null) {
                    continue;
                }

                $startChanged = (string) ($successor['start_date'] ?? '') !== $nextDates['start_date'];
                $endChanged = (string) ($successor['end_date'] ?? '') !== $nextDates['end_date'];
                if (!$startChanged && !$endChanged) {
                    $queue[] = (int) $successor['id'];
                    continue;
                }

                $scheduleChanged = $this->applyScheduleDates(
                    $successor,
                    $nextDates,
                    $userId,
                    'Reprogramación automática por dependencia',
                ) || $scheduleChanged;
                $queue[] = (int) $successor['id'];
            }
        }

        $this->recalculateProjectDates((int) $predecessor['project_id']);

        return $scheduleChanged;
    }

    private function recalculateSingleItemFromDependencies(int $itemId, ?int $userId, string $action): bool
    {
        $item = $this->find($itemId);
        if (!$item) {
            return false;
        }

        $nextDates = $this->calculateSuccessorDates($item);
        if ($nextDates === null) {
            return false;
        }

        return $this->applyScheduleDates($item, $nextDates, $userId, $action);
    }

    private function replaceDependencies(int $projectId, int $successorId, array $dependencies, ?int $userId): int
    {
        $statement = $this->pdo->prepare(
            "DELETE FROM wbs_dependencies
             WHERE project_id = :project_id AND successor_item_id = :successor_item_id",
        );
        $statement->execute([
            'project_id' => $projectId,
            'successor_item_id' => $successorId,
        ]);

        return $this->createDependencies($projectId, $successorId, $dependencies, $userId);
    }

    private function createDependencies(
        int $projectId,
        int $successorId,
        array $dependencies,
        ?int $userId,
    ): int
    {
        $created = 0;
        $statement = $this->pdo->prepare(
            "INSERT INTO wbs_dependencies (
                project_id, predecessor_item_id, successor_item_id, dependency_type, lag_days, created_by
             ) VALUES (
                :project_id, :predecessor_item_id, :successor_item_id, :dependency_type, :lag_days, :created_by
             )
             ON DUPLICATE KEY UPDATE lag_days = VALUES(lag_days)",
        );

        foreach ($dependencies as $dependency) {
            if (!is_array($dependency)) {
                continue;
            }
            $predecessorId = $this->nullableInt($dependency['predecessor_item_id'] ?? null);
            if ($predecessorId === null || $predecessorId === $successorId) {
                continue;
            }
            $statement->execute([
                'project_id' => $projectId,
                'predecessor_item_id' => $predecessorId,
                'successor_item_id' => $successorId,
                'dependency_type' => $dependency['dependency_type'] ?? 'FS',
                'lag_days' => $this->nullableInt($dependency['lag_days'] ?? 0) ?? 0,
                'created_by' => $userId,
            ]);
            $created++;
        }

        return $created;
    }

    private function successorsFor(int $predecessorId): array
    {
        $statement = $this->pdo->prepare(
            "SELECT w.*
             FROM wbs_dependencies d
             INNER JOIN wbs_items w ON w.id = d.successor_item_id
             WHERE d.predecessor_item_id = :predecessor_id
               AND w.is_deleted = FALSE
             ORDER BY w.start_date, w.id",
        );
        $statement->execute(['predecessor_id' => $predecessorId]);

        return $statement->fetchAll();
    }

    private function dependenciesForSuccessor(int $successorId): array
    {
        $statement = $this->pdo->prepare(
            "SELECT d.dependency_type, d.lag_days, p.*
             FROM wbs_dependencies d
             INNER JOIN wbs_items p ON p.id = d.predecessor_item_id
             WHERE d.successor_item_id = :successor_id
               AND p.is_deleted = FALSE
             ORDER BY d.id",
        );
        $statement->execute(['successor_id' => $successorId]);

        return $statement->fetchAll();
    }

    private function calculateSuccessorDates(array $successor): ?array
    {
        $durationDays = $this->durationDays($successor);
        $requiredStart = null;

        foreach ($this->dependenciesForSuccessor((int) $successor['id']) as $predecessor) {
            $dependencyType = (string) ($predecessor['dependency_type'] ?? 'FS');
            $lagDays = (int) ($predecessor['lag_days'] ?? 0);
            $candidateStart = match ($dependencyType) {
                'FS' => $this->datePlusDays($predecessor['end_date'] ?? null, $lagDays + 1),
                'SS' => $this->datePlusDays($predecessor['start_date'] ?? null, $lagDays),
                'FF' => $this->datePlusDays($predecessor['end_date'] ?? null, $lagDays - $durationDays + 1),
                'SF' => $this->datePlusDays($predecessor['start_date'] ?? null, $lagDays - $durationDays + 1),
                default => null,
            };

            if ($candidateStart !== null && ($requiredStart === null || $candidateStart > $requiredStart)) {
                $requiredStart = $candidateStart;
            }
        }

        if ($requiredStart === null) {
            return null;
        }

        return [
            'start_date' => $requiredStart,
            'end_date' => $this->datePlusDays($requiredStart, $durationDays - 1) ?? $requiredStart,
        ];
    }

    private function applyScheduleDates(array $current, array $nextDates, ?int $userId, string $action): bool
    {
        $startChanged = (string) ($current['start_date'] ?? '') !== (string) ($nextDates['start_date'] ?? '');
        $endChanged = (string) ($current['end_date'] ?? '') !== (string) ($nextDates['end_date'] ?? '');
        if (!$startChanged && !$endChanged) {
            return false;
        }

        $next = [
            'start_date' => $nextDates['start_date'],
            'end_date' => $nextDates['end_date'],
            'baseline_start_date' => $nextDates['start_date'],
            'baseline_end_date' => $nextDates['end_date'],
            'status' => 'reprogrammed',
        ];

        $statement = $this->pdo->prepare(
            "UPDATE wbs_items
             SET start_date = :start_date,
                 end_date = :end_date,
                 baseline_start_date = :baseline_start_date,
                 baseline_end_date = :baseline_end_date,
                 status = :status,
                 updated_by = :updated_by
             WHERE id = :id AND is_deleted = FALSE",
        );
        $statement->execute([
            'id' => $current['id'],
            'updated_by' => $userId,
            ...$next,
        ]);

        $this->insertScheduleChangeAuditLog($current, $next, $userId, $action);
        $this->recalculateAncestors($this->nullableInt($current['parent_id'] ?? null));

        return true;
    }

    private function insertProgressLog(array $current, array $next, int $userId, ?string $comment): void
    {
        $statement = $this->pdo->prepare(
            "INSERT INTO wbs_progress_logs (
                project_id, wbs_item_id, previous_progress_percent, new_progress_percent,
                previous_status, new_status, comment, created_by
             ) VALUES (
                :project_id, :wbs_item_id, :previous_progress_percent, :new_progress_percent,
                :previous_status, :new_status, :comment, :created_by
             )",
        );
        $statement->execute([
            'project_id' => $current['project_id'],
            'wbs_item_id' => $current['id'],
            'previous_progress_percent' => $current['progress_percent'] ?? null,
            'new_progress_percent' => $next['progress_percent'],
            'previous_status' => $current['status'] ?? null,
            'new_status' => $next['status'],
            'comment' => $this->nullable($comment),
            'created_by' => $userId,
        ]);
    }

    private function insertScheduleChangeAuditLog(array $current, array $next, ?int $userId, string $action): void
    {
        $oldValues = [
            'start_date' => $current['start_date'] ?? null,
            'end_date' => $current['end_date'] ?? null,
            'status' => $current['status'] ?? null,
        ];
        $newValues = [
            'start_date' => $next['start_date'] ?? null,
            'end_date' => $next['end_date'] ?? null,
            'status' => $next['status'] ?? null,
        ];

        $statement = $this->pdo->prepare(
            "INSERT INTO audit_logs (
                user_id, project_id, entity_type, entity_id, action, old_values, new_values, ip_address, user_agent
             ) VALUES (
                :user_id, :project_id, 'wbs_item', :entity_id, :action,
                :old_values, :new_values, :ip_address, :user_agent
             )",
        );
        $statement->execute([
            'user_id' => $userId,
            'project_id' => $current['project_id'],
            'entity_id' => $current['id'],
            'action' => $action,
            'old_values' => json_encode($oldValues, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE),
            'new_values' => json_encode($newValues, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE),
            'ip_address' => $_SERVER['REMOTE_ADDR'] ?? null,
            'user_agent' => $_SERVER['HTTP_USER_AGENT'] ?? null,
        ]);
    }

    private function insertAuditLog(array $current, array $next, int $userId): void
    {
        $oldValues = [];
        $newValues = [];
        foreach ($next as $key => $value) {
            $old = $current[$key] ?? null;
            if ((string) $old === (string) $value) {
                continue;
            }
            $oldValues[$key] = $old;
            $newValues[$key] = $value;
        }

        if (array_key_exists('start_date', $oldValues) || array_key_exists('end_date', $oldValues)) {
            $oldValues['start_date'] = $current['start_date'] ?? null;
            $oldValues['end_date'] = $current['end_date'] ?? null;
            $newValues['start_date'] = $next['start_date'] ?? null;
            $newValues['end_date'] = $next['end_date'] ?? null;
        }

        if ($newValues === []) {
            return;
        }

        $statement = $this->pdo->prepare(
            "INSERT INTO audit_logs (
                user_id, project_id, entity_type, entity_id, action, old_values, new_values, ip_address, user_agent
             ) VALUES (
                :user_id, :project_id, 'wbs_item', :entity_id, 'Actualización WBS',
                :old_values, :new_values, :ip_address, :user_agent
             )",
        );
        $statement->execute([
            'user_id' => $userId,
            'project_id' => $current['project_id'],
            'entity_id' => $current['id'],
            'old_values' => json_encode($oldValues, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE),
            'new_values' => json_encode($newValues, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE),
            'ip_address' => $_SERVER['REMOTE_ADDR'] ?? null,
            'user_agent' => $_SERVER['HTTP_USER_AGENT'] ?? null,
        ]);
    }

    private function insertCreationAuditLog(array $item, ?int $userId): void
    {
        if (!$item) {
            return;
        }

        $statement = $this->pdo->prepare(
            "INSERT INTO audit_logs (
                user_id, project_id, entity_type, entity_id, action, old_values, new_values, ip_address, user_agent
             ) VALUES (
                :user_id, :project_id, 'wbs_item', :entity_id, 'Creación WBS',
                NULL, :new_values, :ip_address, :user_agent
             )",
        );
        $statement->execute([
            'user_id' => $userId,
            'project_id' => $item['project_id'],
            'entity_id' => $item['id'],
            'new_values' => json_encode([
                'wbs_code' => $item['wbs_code'] ?? null,
                'title' => $item['title'] ?? null,
                'item_type' => $item['item_type'] ?? null,
                'status' => $item['status'] ?? null,
            ], JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE),
            'ip_address' => $_SERVER['REMOTE_ADDR'] ?? null,
            'user_agent' => $_SERVER['HTTP_USER_AGENT'] ?? null,
        ]);
    }

    private function insertComment(array $current, string $comment, int $userId): void
    {
        $statement = $this->pdo->prepare(
            "INSERT INTO comments (project_id, entity_type, entity_id, comment_text, status, created_by)
             VALUES (:project_id, 'wbs_item', :entity_id, :comment_text, 'open', :created_by)",
        );
        $statement->execute([
            'project_id' => $current['project_id'],
            'entity_id' => $current['id'],
            'comment_text' => trim($comment),
            'created_by' => $userId,
        ]);
    }

    private function recalculateAncestors(?int $parentId): void
    {
        while ($parentId !== null) {
            $summary = $this->childrenSummary($parentId);
            if (!$summary || (int) $summary['children_count'] === 0) {
                return;
            }

            $statement = $this->pdo->prepare(
                "UPDATE wbs_items
                 SET start_date = :start_date,
                     end_date = :end_date,
                     baseline_start_date = :baseline_start_date,
                     baseline_end_date = :baseline_end_date,
                     progress_percent = :progress_percent
                 WHERE id = :id AND is_deleted = FALSE",
            );
            $statement->execute([
                'id' => $parentId,
                'start_date' => $summary['start_date'],
                'end_date' => $summary['end_date'],
                'baseline_start_date' => $summary['baseline_start_date'],
                'baseline_end_date' => $summary['baseline_end_date'],
                'progress_percent' => $summary['progress_percent'] ?? 0,
            ]);

            $parent = $this->find($parentId);
            $parentId = $parent ? $this->nullableInt($parent['parent_id'] ?? null) : null;
        }
    }

    private function childrenSummary(int $parentId): ?array
    {
        $statement = $this->pdo->prepare(
            "SELECT
                COUNT(*) AS children_count,
                MIN(start_date) AS start_date,
                MAX(end_date) AS end_date,
                MIN(baseline_start_date) AS baseline_start_date,
                MAX(baseline_end_date) AS baseline_end_date,
                AVG(progress_percent) AS progress_percent
             FROM wbs_items
             WHERE parent_id = :parent_id AND is_deleted = FALSE",
        );
        $statement->execute(['parent_id' => $parentId]);
        $summary = $statement->fetch();

        return $summary ?: null;
    }

    private function recalculateProjectDates(int $projectId): void
    {
        $statement = $this->pdo->prepare(
            "SELECT
                MIN(start_date) AS start_date,
                MAX(end_date) AS end_date,
                MIN(baseline_start_date) AS baseline_start_date,
                MAX(baseline_end_date) AS baseline_end_date,
                AVG(progress_percent) AS progress_percent
             FROM wbs_items
             WHERE project_id = :project_id AND is_deleted = FALSE",
        );
        $statement->execute(['project_id' => $projectId]);
        $summary = $statement->fetch();
        if (!$summary) {
            return;
        }

        $statement = $this->pdo->prepare(
            "UPDATE projects
             SET start_date = :start_date,
                 end_date = :end_date,
                 baseline_start_date = :baseline_start_date,
                 baseline_end_date = :baseline_end_date,
                 progress_percent = :progress_percent
             WHERE id = :project_id AND is_deleted = FALSE",
        );
        $statement->execute([
            'project_id' => $projectId,
            'start_date' => $summary['start_date'],
            'end_date' => $summary['end_date'],
            'baseline_start_date' => $summary['baseline_start_date'],
            'baseline_end_date' => $summary['baseline_end_date'],
            'progress_percent' => $summary['progress_percent'] ?? 0,
        ]);
    }

    private function projectEndDate(int $projectId): ?string
    {
        $statement = $this->pdo->prepare("SELECT end_date FROM projects WHERE id = :id AND is_deleted = FALSE");
        $statement->execute(['id' => $projectId]);
        $value = $statement->fetchColumn();

        return $value === false ? null : (string) $value;
    }

    private function nextWbsCode(int $projectId, string $itemType, ?int &$parentId): string
    {
        if (in_array($itemType, ['phase', 'milestone'], true)) {
            $parentId = null;
            return (string) $this->nextRootWbsNumber($projectId);
        }

        if ($parentId === null) {
            $parentId = $this->lastRootWbsId($projectId);
        }

        if ($parentId === null) {
            return (string) $this->nextRootWbsNumber($projectId);
        }

        $parentCode = $this->wbsCodeById($parentId) ?? (string) $this->nextRootWbsNumber($projectId);
        return $parentCode . '.' . $this->nextChildWbsNumber($projectId, $parentId);
    }

    private function nextRootWbsNumber(int $projectId): int
    {
        $statement = $this->pdo->prepare(
            "SELECT COALESCE(MAX(CAST(SUBSTRING_INDEX(wbs_code, '.', 1) AS UNSIGNED)), 0) + 1
             FROM wbs_items
             WHERE project_id = :project_id
               AND parent_id IS NULL
               AND is_deleted = FALSE",
        );
        $statement->execute(['project_id' => $projectId]);

        return (int) $statement->fetchColumn();
    }

    private function nextChildWbsNumber(int $projectId, int $parentId): int
    {
        $statement = $this->pdo->prepare(
            "SELECT COALESCE(MAX(CAST(SUBSTRING_INDEX(wbs_code, '.', -1) AS UNSIGNED)), 0) + 1
             FROM wbs_items
             WHERE project_id = :project_id
               AND parent_id = :parent_id
               AND is_deleted = FALSE",
        );
        $statement->execute([
            'project_id' => $projectId,
            'parent_id' => $parentId,
        ]);

        return (int) $statement->fetchColumn();
    }

    private function lastRootWbsId(int $projectId): ?int
    {
        $statement = $this->pdo->prepare(
            "SELECT id
             FROM wbs_items
             WHERE project_id = :project_id
               AND parent_id IS NULL
               AND is_deleted = FALSE
             ORDER BY CAST(SUBSTRING_INDEX(wbs_code, '.', 1) AS UNSIGNED) DESC, sort_order DESC, id DESC
             LIMIT 1",
        );
        $statement->execute(['project_id' => $projectId]);
        $value = $statement->fetchColumn();

        return $value === false ? null : (int) $value;
    }

    private function wbsCodeById(int $id): ?string
    {
        $statement = $this->pdo->prepare("SELECT wbs_code FROM wbs_items WHERE id = :id AND is_deleted = FALSE");
        $statement->execute(['id' => $id]);
        $value = $statement->fetchColumn();

        return $value === false ? null : (string) $value;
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

    private function nullableFloat(mixed $value): ?float
    {
        if ($value === null || $value === '') {
            return null;
        }

        return (float) $value;
    }

    private function clampPercent(mixed $value): float
    {
        return min(100, max(0, (float) ($this->nullableFloat($value) ?? 0)));
    }

    private function durationDays(array $item): int
    {
        $durationDays = $this->nullableInt($item['duration_days'] ?? null);
        if ($durationDays !== null && $durationDays > 0) {
            return $durationDays;
        }

        $startDate = $this->dateFromString($item['start_date'] ?? null);
        $endDate = $this->dateFromString($item['end_date'] ?? null);
        if ($startDate !== null && $endDate !== null) {
            return max(1, (int) $startDate->diff($endDate)->format('%r%a') + 1);
        }

        return 1;
    }

    private function datePlusDays(mixed $date, int $days): ?string
    {
        $value = $this->dateFromString($date);
        if ($value === null) {
            return null;
        }

        return $value->modify(sprintf('%+d days', $days))->format('Y-m-d');
    }

    private function dateFromString(mixed $date): ?\DateTimeImmutable
    {
        $value = $this->nullable($date);
        if ($value === null) {
            return null;
        }

        $parsed = \DateTimeImmutable::createFromFormat('!Y-m-d', (string) $value);

        return $parsed ?: null;
    }

    private function ensureStatusEnum(): void
    {
        if (self::$statusEnumChecked) {
            return;
        }

        $statement = $this->pdo->query("SHOW COLUMNS FROM wbs_items LIKE 'status'");
        $column = $statement ? $statement->fetch() : false;
        $type = is_array($column) ? (string) ($column['Type'] ?? '') : '';

        if ($type !== '' && strpos($type, "'reprogrammed'") === false) {
            $this->pdo->exec(
                "ALTER TABLE wbs_items
                 MODIFY status ENUM(
                    'not_started',
                    'in_progress',
                    'in_review',
                    'observed',
                    'completed',
                    'delayed',
                    'reprogrammed',
                    'cancelled'
                 ) NOT NULL DEFAULT 'not_started'",
            );
        }

        self::$statusEnumChecked = true;
    }
}
