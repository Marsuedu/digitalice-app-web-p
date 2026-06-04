<?php

declare(strict_types=1);

namespace App\Controllers;

use App\Http\Request;
use App\Http\Response;
use App\Repositories\DocumentRepository;
use App\Repositories\ProjectRepository;
use App\Repositories\UserRepository;
use App\Repositories\WbsRepository;

final class DashboardController
{
    public function __construct(
        private readonly ProjectRepository $projects,
        private readonly WbsRepository $wbs,
        private readonly DocumentRepository $documents,
        private readonly UserRepository $users,
    ) {
    }

    public function show(array $params): void
    {
        $userId = Request::bearerUserId();
        if (!$userId) {
            Response::error('unauthorized', 'SesiÃ³n no encontrada.', 401);
        }

        $projectId = (int) $params['id'];
        $project = $this->projects->find($projectId);
        if (!$project) {
            Response::error('project_not_found', 'Proyecto no encontrado.', 404);
        }
        if (!$this->users->hasProjectPermission($userId, $projectId, 'projects.read')) {
            Response::error('forbidden', 'No tienes permiso para ver este proyecto.', 403);
        }

        $documentStatusFilter = $this->documentStatusFilterFor($userId, $projectId);
        $dashboard = $this->projects->dashboard($projectId, $documentStatusFilter);
        $dashboard['status_breakdown'] = $this->wbs->stats($projectId);
        $dashboard['recent_documents'] = array_slice($this->documents->byProject($projectId, $documentStatusFilter), 0, 6);

        Response::json(['data' => $dashboard]);
    }

    private function documentStatusFilterFor(int $userId, int $projectId): ?array
    {
        if ($this->users->isGlobalAdmin($userId)) {
            return null;
        }

        return $this->users->hasProjectRole($userId, $projectId, 'external_client')
            ? ['in_review', 'observed', 'approved']
            : null;
    }
}
