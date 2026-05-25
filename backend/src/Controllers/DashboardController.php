<?php

declare(strict_types=1);

namespace App\Controllers;

use App\Http\Response;
use App\Repositories\DocumentRepository;
use App\Repositories\ProjectRepository;
use App\Repositories\WbsRepository;

final class DashboardController
{
    public function __construct(
        private readonly ProjectRepository $projects,
        private readonly WbsRepository $wbs,
        private readonly DocumentRepository $documents,
    ) {
    }

    public function show(array $params): void
    {
        $projectId = (int) $params['id'];
        $project = $this->projects->find($projectId);
        if (!$project) {
            Response::error('project_not_found', 'Proyecto no encontrado.', 404);
        }

        $dashboard = $this->projects->dashboard($projectId);
        $dashboard['status_breakdown'] = $this->wbs->stats($projectId);
        $dashboard['recent_documents'] = array_slice($this->documents->byProject($projectId), 0, 6);

        Response::json(['data' => $dashboard]);
    }
}
