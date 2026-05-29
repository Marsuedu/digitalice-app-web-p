<?php

declare(strict_types=1);

namespace App\Controllers;

use App\Http\Request;
use App\Http\Response;
use App\Repositories\ProjectRepository;
use App\Repositories\UserRepository;

final class ProjectController
{
    public function __construct(
        private readonly ProjectRepository $projects,
        private readonly UserRepository $users,
    )
    {
    }

    public function index(): void
    {
        $userId = Request::bearerUserId();
        if (!$userId || !$this->users->find($userId)) {
            Response::error('unauthorized', 'Sesión inválida.', 401);
        }

        Response::json([
            'data' => $this->projects->visibleForUser($userId, $this->users->isGlobalAdmin($userId)),
        ]);
    }

    public function show(array $params): void
    {
        $userId = Request::bearerUserId();
        $projectId = (int) $params['id'];
        if (!$userId || !$this->users->find($userId)) {
            Response::error('unauthorized', 'Sesión inválida.', 401);
        }

        if (!$this->projects->userCanAccess($projectId, $userId, $this->users->isGlobalAdmin($userId))) {
            Response::error('forbidden', 'No tienes acceso a este proyecto.', 403);
        }

        $project = $this->projects->find($projectId);
        if (!$project) {
            Response::error('project_not_found', 'Proyecto no encontrado.', 404);
        }

        Response::json(['data' => $project]);
    }

    public function store(): void
    {
        $userId = Request::bearerUserId();
        if (!$userId || !$this->users->isGlobalAdmin($userId)) {
            Response::error('forbidden', 'Solo un administrador puede crear espacios o modificar el cronograma.', 403);
        }

        $name = trim((string) Request::input('name'));
        $code = trim((string) Request::input('code'));

        if ($name === '' || $code === '') {
            Response::error('invalid_payload', 'Ingresa código y nombre del espacio/proyecto.', 422);
        }

        $project = $this->projects->create([
            'code' => $code,
            'name' => $name,
            'client_name' => Request::input('client_name'),
            'description' => Request::input('description'),
            'start_date' => Request::input('start_date'),
            'end_date' => Request::input('end_date'),
            'status' => Request::input('status', 'draft'),
            'priority' => Request::input('priority', 'medium'),
            'risk_status' => Request::input('risk_status', 'green'),
            'created_by' => $userId,
        ]);

        Response::json(['data' => $project], 201);
    }

    public function update(array $params): void
    {
        $userId = Request::bearerUserId();
        $projectId = (int) $params['id'];
        if (!$userId || !$this->users->isGlobalAdmin($userId)) {
            Response::error('forbidden', 'Solo un administrador puede editar los datos del proyecto.', 403);
        }

        $name = trim((string) Request::input('name'));
        $code = trim((string) Request::input('code'));

        if ($projectId <= 0 || $name === '' || $code === '') {
            Response::error('invalid_payload', 'Ingresa código y nombre del proyecto.', 422);
        }

        $project = $this->projects->update($projectId, [
            'code' => $code,
            'name' => $name,
            'client_name' => Request::input('client_name'),
            'description' => Request::input('description'),
            'project_manager_id' => Request::input('project_manager_id'),
            'start_date' => Request::input('start_date'),
            'end_date' => Request::input('end_date'),
            'baseline_start_date' => Request::input('baseline_start_date'),
            'baseline_end_date' => Request::input('baseline_end_date'),
            'status' => Request::input('status', 'draft'),
            'priority' => Request::input('priority', 'medium'),
            'risk_status' => Request::input('risk_status', 'green'),
            'updated_by' => $userId,
        ]);

        if (!$project) {
            Response::error('project_not_found', 'Proyecto no encontrado.', 404);
        }

        Response::json(['data' => $project]);
    }

    public function destroy(array $params): void
    {
        $userId = Request::bearerUserId();
        $projectId = (int) $params['id'];
        if (!$userId || !$this->users->isGlobalAdmin($userId)) {
            Response::error('forbidden', 'Solo un administrador puede eliminar proyectos.', 403);
        }

        if ($projectId <= 0 || !$this->projects->delete($projectId, $userId)) {
            Response::error('project_not_found', 'Proyecto no encontrado.', 404);
        }

        Response::json(['data' => ['deleted' => true]]);
    }
}
