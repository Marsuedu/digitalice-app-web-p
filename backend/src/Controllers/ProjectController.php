<?php

declare(strict_types=1);

namespace App\Controllers;

use App\Http\Response;
use App\Repositories\ProjectRepository;

final class ProjectController
{
    public function __construct(private readonly ProjectRepository $projects)
    {
    }

    public function index(): void
    {
        Response::json(['data' => $this->projects->all()]);
    }

    public function show(array $params): void
    {
        $project = $this->projects->find((int) $params['id']);
        if (!$project) {
            Response::error('project_not_found', 'Proyecto no encontrado.', 404);
        }

        Response::json(['data' => $project]);
    }
}
