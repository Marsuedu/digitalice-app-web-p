<?php

declare(strict_types=1);

namespace App\Controllers;

use App\Http\Request;
use App\Http\Response;
use App\Repositories\UserRepository;
use App\Repositories\WbsRepository;

final class WbsController
{
    private const VALID_STATUSES = [
        'not_started',
        'in_progress',
        'in_review',
        'observed',
        'completed',
        'delayed',
        'reprogrammed',
        'cancelled',
    ];

    private const VALID_ITEM_TYPES = [
        'phase',
        'milestone',
        'activity',
        'task',
        'subtask',
    ];

    private const VALID_RISKS = ['green', 'amber', 'red'];
    private const VALID_PRIORITIES = ['low', 'medium', 'high', 'critical'];
    private const VALID_DEPENDENCY_TYPES = ['FS', 'SS', 'FF', 'SF'];

    public function __construct(
        private readonly WbsRepository $wbs,
        private readonly UserRepository $users,
    )
    {
    }

    public function index(array $params): void
    {
        $projectId = (int) $params['projectId'];
        Response::json([
            'data' => $this->wbs->byProject($projectId),
            'dependencies' => $this->wbs->dependenciesByProject($projectId),
        ]);
    }

    public function store(array $params): void
    {
        $userId = Request::bearerUserId();
        $projectId = (int) $params['projectId'];
        $this->requireProjectPermission($userId, $projectId, 'wbs.write', 'No tienes permiso para modificar el cronograma.');
        $title = trim((string) Request::input('title'));

        if ($projectId <= 0 || $title === '') {
            Response::error('invalid_payload', 'Ingresa un nombre para la nueva fila.', 422);
        }

        $itemType = (string) Request::input('item_type', 'task');
        $status = (string) Request::input('status', 'not_started');
        if (!in_array($itemType, self::VALID_ITEM_TYPES, true) || !in_array($status, self::VALID_STATUSES, true)) {
            Response::error('invalid_payload', 'Selecciona un tipo y estado válidos.', 422);
        }

        $dependencies = $this->dependencyPayload($projectId);

        $result = $this->wbs->create($projectId, [
            'parent_id' => Request::input('parent_id'),
            'dependencies' => $dependencies,
            'item_type' => $itemType,
            'wbs_code' => Request::input('wbs_code'),
            'title' => $title,
            'description' => Request::input('description'),
            'owner_user_id' => Request::input('owner_user_id'),
            'start_date' => Request::input('start_date'),
            'end_date' => Request::input('end_date'),
            'baseline_start_date' => Request::input('baseline_start_date'),
            'baseline_end_date' => Request::input('baseline_end_date'),
            'progress_percent' => Request::input('progress_percent', 0),
            'status' => $status,
            'risk_status' => Request::input('risk_status', 'green'),
            'priority' => Request::input('priority', 'medium'),
            'sort_order' => Request::input('sort_order', 999),
            'acceptance_criteria' => Request::input('acceptance_criteria'),
            'created_by' => $userId,
        ]);

        Response::json([
            'data' => $result['item'],
            'meta' => [
                'schedule_changed' => $result['schedule_changed'],
                'dependency_created' => $result['dependency_created'] ?? false,
            ],
        ], 201);
    }

    public function updateStatus(array $params): void
    {
        $userId = Request::bearerUserId();
        $id = (int) $params['id'];
        $current = $id > 0 ? $this->wbs->find($id) : null;
        if (!$current) {
            Response::error('wbs_not_found', 'No se encontró la fila WBS.', 404);
        }
        $this->requireProjectPermission($userId, (int) $current['project_id'], 'wbs.progress', 'No tienes permiso para actualizar avances.');
        $status = (string) Request::input('status', '');
        if ($id <= 0 || !in_array($status, self::VALID_STATUSES, true)) {
            Response::error('invalid_payload', 'Selecciona un estado válido.', 422);
        }

        $item = $this->wbs->updateStatus($id, $status, $userId);
        if (!$item) {
            Response::error('wbs_not_found', 'No se encontró la fila WBS.', 404);
        }

        $scheduleChanged = false;
        if ($status === 'completed') {
            // Dispara el cálculo en cascada desde el repositorio
            $scheduleChanged = $this->wbs->recalculateScheduleFrom($id, $userId);
        }

        Response::json([
            'data' => $item,
            'meta' => ['schedule_changed' => $scheduleChanged]
        ]);
    }

    public function update(array $params): void
    {
        $userId = Request::bearerUserId();
        $id = (int) $params['id'];
        $current = $id > 0 ? $this->wbs->find($id) : null;
        if (!$current) {
            Response::error('wbs_not_found', 'No se encontró la fila WBS.', 404);
        }
        $this->requireProjectPermission($userId, (int) $current['project_id'], 'wbs.write', 'No tienes permiso para modificar el cronograma.');
        $title = trim((string) Request::input('title'));
        $itemType = (string) Request::input('item_type', 'task');
        $status = (string) Request::input('status', 'not_started');
        $riskStatus = (string) Request::input('risk_status', 'green');
        $priority = (string) Request::input('priority', 'medium');
        $dependencies = $this->dependencyPayload(null, $id);

        if ($id <= 0 || $title === '') {
            Response::error('invalid_payload', 'Ingresa un nombre para la actividad.', 422);
        }

        if (
            !in_array($itemType, self::VALID_ITEM_TYPES, true)
            || !in_array($status, self::VALID_STATUSES, true)
            || !in_array($riskStatus, self::VALID_RISKS, true)
            || !in_array($priority, self::VALID_PRIORITIES, true)
        ) {
            Response::error('invalid_payload', 'Selecciona tipo, estado, riesgo y prioridad válidos.', 422);
        }

        $result = $this->wbs->update($id, [
            'parent_id' => Request::input('parent_id'),
            'item_type' => $itemType,
            'wbs_code' => Request::input('wbs_code'),
            'title' => $title,
            'description' => Request::input('description'),
            'owner_user_id' => Request::input('owner_user_id'),
            'start_date' => Request::input('start_date'),
            'end_date' => Request::input('end_date'),
            'baseline_start_date' => Request::input('baseline_start_date'),
            'baseline_end_date' => Request::input('baseline_end_date'),
            'progress_percent' => Request::input('progress_percent', 0),
            'status' => $status,
            'risk_status' => $riskStatus,
            'priority' => $priority,
            'acceptance_criteria' => Request::input('acceptance_criteria'),
            'dependencies' => $dependencies,
        ], $userId, Request::input('comment'));

        if (!$result['item']) {
            Response::error('wbs_not_found', 'No se encontró la fila WBS.', 404);
        }

        Response::json([
            'data' => $result['item'],
            'meta' => ['schedule_changed' => $result['schedule_changed']],
        ]);
    }

    public function history(array $params): void
    {
        $id = (int) $params['id'];
        if ($id <= 0) {
            Response::error('invalid_payload', 'Actividad inválida.', 422);
        }

        Response::json(['data' => $this->wbs->history($id)]);
    }

    public function addComment(array $params): void
    {
        $userId = Request::bearerUserId();
        if (!$userId) {
            Response::error('unauthorized', 'Sesión no encontrada.', 401);
        }

        $id = (int) $params['id'];
        $comment = trim((string) Request::input('comment'));
        if ($id <= 0 || $comment === '') {
            Response::error('invalid_payload', 'Ingresa un comentario para la actividad.', 422);
        }

        $current = $this->wbs->find($id);
        if (!$current) {
            Response::error('wbs_not_found', 'No se encontró la fila WBS.', 404);
        }
        $this->requireProjectPermission($userId, (int) $current['project_id'], 'comments.write', 'No tienes permiso para comentar en esta actividad.');

        $item = $this->wbs->addComment($id, $comment, $userId);
        if (!$item) {
            Response::error('wbs_not_found', 'No se encontró la fila WBS.', 404);
        }

        Response::json(['data' => $item], 201);
    }

    private function dependencyPayload(?int $projectId = null, ?int $successorId = null): array
    {
        $rawDependencies = Request::input('dependencies', []);
        if (!is_array($rawDependencies)) {
            $rawDependencies = [];
        }

        if ($rawDependencies === [] && Request::input('predecessor_item_id') !== null) {
            $rawDependencies[] = [
                'predecessor_item_id' => Request::input('predecessor_item_id'),
                'dependency_type' => Request::input('dependency_type', 'FS'),
                'lag_days' => Request::input('lag_days', 0),
            ];
        }

        $dependencies = [];
        foreach ($rawDependencies as $dependency) {
            if (!is_array($dependency)) {
                continue;
            }

            $predecessorId = (int) ($dependency['predecessor_item_id'] ?? 0);
            $dependencyType = (string) ($dependency['dependency_type'] ?? 'FS');
            if ($predecessorId <= 0 || ($successorId !== null && $predecessorId === $successorId)) {
                continue;
            }

            if (!in_array($dependencyType, self::VALID_DEPENDENCY_TYPES, true)) {
                Response::error('invalid_payload', 'Selecciona un tipo de dependencia válido.', 422);
            }

            if ($projectId !== null && !$this->wbs->belongsToProject($predecessorId, $projectId)) {
                Response::error('invalid_payload', 'La actividad predecesora no pertenece al proyecto seleccionado.', 422);
            }

            if ($successorId !== null && !$this->wbs->belongsToSameProject($predecessorId, $successorId)) {
                Response::error('invalid_payload', 'La actividad predecesora no pertenece al mismo proyecto.', 422);
            }

            $dependencies[] = [
                'predecessor_item_id' => $predecessorId,
                'dependency_type' => $dependencyType,
                'lag_days' => (int) ($dependency['lag_days'] ?? 0),
            ];
        }

        return $dependencies;
    }

    private function requireProjectPermission(?int $userId, int $projectId, string $permission, string $message): void
    {
        if (!$userId) {
            Response::error('unauthorized', 'Sesión no encontrada.', 401);
        }

        if (!$this->users->hasProjectPermission($userId, $projectId, $permission)) {
            Response::error('forbidden', $message, 403);
        }
    }
}
