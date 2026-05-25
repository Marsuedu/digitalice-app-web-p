<?php

declare(strict_types=1);

namespace App\Controllers;

use App\Http\Response;
use PDO;

final class HealthController
{
    public function __construct(private readonly PDO $pdo)
    {
    }

    public function show(): void
    {
        $this->pdo->query('SELECT 1');
        Response::json([
            'status' => 'ok',
            'service' => 'project-docs-api',
            'time' => gmdate('c'),
        ]);
    }
}
