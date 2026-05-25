<?php

declare(strict_types=1);

use App\Config\Database;
use App\Controllers\AuthController;
use App\Controllers\DashboardController;
use App\Controllers\DocumentController;
use App\Controllers\HealthController;
use App\Controllers\ProjectController;
use App\Controllers\WbsController;
use App\Http\Response;
use App\Http\Router;
use App\Repositories\DocumentRepository;
use App\Repositories\ProjectRepository;
use App\Repositories\UserRepository;
use App\Repositories\WbsRepository;
use App\Storage\StorageManager;

require_once __DIR__ . '/../src/bootstrap.php';

header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Headers: Authorization, Content-Type, X-Requested-With');
header('Access-Control-Allow-Methods: GET, POST, PUT, PATCH, DELETE, OPTIONS');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(204);
    exit;
}

$pdo = Database::connection();
$projects = new ProjectRepository($pdo);
$wbs = new WbsRepository($pdo);
$documents = new DocumentRepository($pdo);
$users = new UserRepository($pdo);

$router = new Router('/api');
$router->get('/health', [new HealthController($pdo), 'show']);
$router->post('/auth/login', [new AuthController($users), 'login']);
$router->get('/auth/me', [new AuthController($users), 'me']);
$router->get('/projects', [new ProjectController($projects), 'index']);
$router->get('/projects/{id}', [new ProjectController($projects), 'show']);
$router->get('/projects/{id}/dashboard', [new DashboardController($projects, $wbs, $documents), 'show']);
$router->get('/projects/{projectId}/wbs', [new WbsController($wbs), 'index']);
$router->get('/projects/{projectId}/documents', [new DocumentController($documents, StorageManager::fromEnvironment()), 'byProject']);
$router->get('/wbs/{wbsId}/documents', [new DocumentController($documents, StorageManager::fromEnvironment()), 'byWbs']);
$router->post('/documents/upload', [new DocumentController($documents, StorageManager::fromEnvironment()), 'upload']);

try {
    $router->dispatch($_SERVER['REQUEST_METHOD'], $_SERVER['REQUEST_URI']);
} catch (Throwable $exception) {
    Response::error('server_error', $exception->getMessage(), 500);
}
