<?php

declare(strict_types=1);

use App\Config\Database;
use App\Controllers\AdminController;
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
use App\Services\Mailer;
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
$auth = new AuthController($users, new Mailer());

$router = new Router('/api');
$router->get('/health', [new HealthController($pdo), 'show']);
$router->post('/auth/login', [$auth, 'login']);
$router->get('/auth/me', [$auth, 'me']);
$router->post('/auth/avatar', [$auth, 'uploadAvatar']);
$router->put('/auth/profile', [$auth, 'updateProfile']);
$router->put('/auth/password', [$auth, 'updatePassword']);
$router->get('/users', [$auth, 'users']);
$router->get('/admin/overview', [new AdminController($users, $projects), 'overview']);
$router->post('/admin/users', [new AdminController($users, $projects), 'createUser']);
$router->put('/admin/users/{id}', [new AdminController($users, $projects), 'updateUser']);
$router->post('/admin/organizations', [new AdminController($users, $projects), 'createOrganization']);
$router->put('/admin/organizations/{id}', [new AdminController($users, $projects), 'updateOrganization']);
$router->post('/admin/project-members', [new AdminController($users, $projects), 'assignProjectRole']);
$router->put('/admin/project-members/{id}', [new AdminController($users, $projects), 'updateProjectMember']);
$router->get('/projects', [new ProjectController($projects, $users), 'index']);
$router->post('/projects', [new ProjectController($projects, $users), 'store']);
$router->get('/projects/{id}', [new ProjectController($projects, $users), 'show']);
$router->put('/projects/{id}', [new ProjectController($projects, $users), 'update']);
$router->delete('/projects/{id}', [new ProjectController($projects, $users), 'destroy']);
$router->get('/projects/{id}/dashboard', [new DashboardController($projects, $wbs, $documents, $users), 'show']);
$router->get('/projects/{projectId}/wbs', [new WbsController($wbs, $users), 'index']);
$router->post('/projects/{projectId}/wbs', [new WbsController($wbs, $users), 'store']);
$router->get('/wbs/{id}/history', [new WbsController($wbs, $users), 'history']);
$router->put('/wbs/{id}', [new WbsController($wbs, $users), 'update']);
$router->put('/wbs/{id}/status', [new WbsController($wbs, $users), 'updateStatus']);
$router->post('/wbs/{id}/comments', [new WbsController($wbs, $users), 'addComment']);
$router->get('/projects/{projectId}/documents', [new DocumentController($documents, StorageManager::fromEnvironment(), $users), 'byProject']);
$router->get('/wbs/{wbsId}/documents', [new DocumentController($documents, StorageManager::fromEnvironment(), $users), 'byWbs']);
$router->get('/documents/{id}/open', [new DocumentController($documents, StorageManager::fromEnvironment(), $users), 'open']);
$router->put('/documents/{id}', [new DocumentController($documents, StorageManager::fromEnvironment(), $users), 'update']);
$router->delete('/documents/{id}', [new DocumentController($documents, StorageManager::fromEnvironment(), $users), 'destroy']);
$router->post('/documents/upload', [new DocumentController($documents, StorageManager::fromEnvironment(), $users), 'upload']);

try {
    $router->dispatch($_SERVER['REQUEST_METHOD'], $_SERVER['REQUEST_URI']);
} catch (Throwable $exception) {
    $message = str_contains($exception->getMessage(), 'Incorrect date value')
        ? 'Revisa las fechas ingresadas. El sistema no pudo guardar una fecha vacía o inválida.'
        : 'No se pudo completar la operación. Revisa los datos e intenta nuevamente.';
    Response::error('server_error', $message, 500);
}
