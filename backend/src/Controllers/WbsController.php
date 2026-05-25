<?php

declare(strict_types=1);

namespace App\Controllers;

use App\Http\Response;
use App\Repositories\WbsRepository;

final class WbsController
{
    public function __construct(private readonly WbsRepository $wbs)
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
}
