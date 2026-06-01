<?php

declare(strict_types=1);

namespace App\Controllers;

use App\Http\Request;
use App\Http\Response;
use App\Repositories\ProjectRepository;
use App\Repositories\UserRepository;

final class AdminController
{
    private const VALID_MEMBER_STATUSES = ['active', 'inactive'];
    private const VALID_USER_STATUSES = ['active', 'inactive', 'blocked'];
    private const VALID_ORGANIZATION_STATUSES = ['active', 'inactive'];

    public function __construct(
        private readonly UserRepository $users,
        private readonly ProjectRepository $projects,
    ) {
    }

    public function overview(): void
    {
        $this->requireAdmin();

        Response::json([
            'data' => [
                'users' => $this->users->adminUsers(),
                'roles' => $this->users->rolesWithPermissions(),
                'organizations' => $this->users->organizations(),
                'projects' => $this->projects->all(),
                'members' => $this->users->projectMembers(),
            ],
        ]);
    }

    public function createUser(): void
    {
        $this->requireAdmin();

        $name = trim((string) Request::input('name'));
        $email = strtolower(trim((string) Request::input('email')));
        $password = (string) Request::input('password', 'Admin123!');
        $status = (string) Request::input('status', 'active');

        if ($name === '' || $email === '' || !filter_var($email, FILTER_VALIDATE_EMAIL)) {
            Response::error('invalid_payload', 'Ingresa nombre y correo válido para el usuario.', 422);
        }

        if (strlen($password) < 8) {
            Response::error('invalid_payload', 'La contraseña debe tener al menos 8 caracteres.', 422);
        }

        if (!in_array($status, self::VALID_USER_STATUSES, true)) {
            Response::error('invalid_payload', 'Selecciona un estado de usuario válido.', 422);
        }

        if ($this->users->findByEmail($email)) {
            Response::error('email_taken', 'Ya existe un usuario activo con ese correo.', 422);
        }

        $user = $this->users->create([
            'organization_id' => Request::input('organization_id'),
            'name' => $name,
            'email' => $email,
            'password' => $password,
            'phone' => Request::input('phone'),
            'status' => $status,
        ]);

        Response::json(['data' => $user], 201);
    }

    public function updateUser(array $params): void
    {
        $this->requireAdmin();

        $id = (int) $params['id'];
        $status = (string) Request::input('status', '');

        if ($id <= 0 || !in_array($status, self::VALID_USER_STATUSES, true)) {
            Response::error('invalid_payload', 'Selecciona un usuario y estado válidos.', 422);
        }

        $user = $this->users->setUserStatus($id, $status);
        if (!$user) {
            Response::error('user_not_found', 'No se encontró el usuario.', 404);
        }

        Response::json(['data' => $user]);
    }

    public function createOrganization(): void
    {
        $this->requireAdmin();

        $name = trim((string) Request::input('name'));
        $status = (string) Request::input('status', 'active');

        if ($name === '') {
            Response::error('invalid_payload', 'Ingresa el nombre de la organización.', 422);
        }

        if (!in_array($status, self::VALID_ORGANIZATION_STATUSES, true)) {
            Response::error('invalid_payload', 'Selecciona un estado válido para la organización.', 422);
        }

        Response::json([
            'data' => $this->users->createOrganization([
                'name' => $name,
                'tax_id' => Request::input('tax_id'),
                'status' => $status,
            ]),
        ], 201);
    }

    public function updateOrganization(array $params): void
    {
        $this->requireAdmin();

        $id = (int) $params['id'];
        $name = trim((string) Request::input('name'));
        $status = (string) Request::input('status', 'active');

        if ($id <= 0 || $name === '') {
            Response::error('invalid_payload', 'Selecciona una organización y nombre válidos.', 422);
        }

        if (!in_array($status, self::VALID_ORGANIZATION_STATUSES, true)) {
            Response::error('invalid_payload', 'Selecciona un estado válido para la organización.', 422);
        }

        $organization = $this->users->updateOrganization($id, [
            'name' => $name,
            'tax_id' => Request::input('tax_id'),
            'status' => $status,
        ]);
        if (!$organization) {
            Response::error('organization_not_found', 'No se encontró la organización.', 404);
        }

        Response::json(['data' => $organization]);
    }

    public function assignProjectRole(): void
    {
        $adminId = $this->requireAdmin();

        $projectId = (int) Request::input('project_id');
        $userId = (int) Request::input('user_id');
        $roleId = (int) Request::input('role_id');
        $role = $this->users->role($roleId);

        if ($userId <= 0 || $roleId <= 0 || !$role) {
            Response::error('invalid_payload', 'Selecciona usuario y rol válidos.', 422);
        }

        if (($role['name'] ?? '') === 'admin_global') {
            Response::json([
                'data' => $this->users->assignGlobalRole($userId, $roleId, $adminId),
            ], 201);
        }

        if ($projectId <= 0) {
            Response::error('invalid_payload', 'Este rol necesita al menos un proyecto asignado.', 422);
        }

        Response::json([
            'data' => $this->users->assignProjectRole($projectId, $userId, $roleId, $adminId),
        ], 201);
    }

    public function updateProjectMember(array $params): void
    {
        $this->requireAdmin();

        $id = (int) $params['id'];
        $status = (string) Request::input('status', 'active');
        $roleId = Request::input('role_id');

        if ($id <= 0 || !in_array($status, self::VALID_MEMBER_STATUSES, true)) {
            Response::error('invalid_payload', 'Selecciona una asignación y estado válidos.', 422);
        }

        if ($roleId !== null) {
            $role = $this->users->role((int) $roleId);
            if (!$role || ($role['scope'] ?? '') !== 'project') {
                Response::error('invalid_payload', 'Selecciona un rol de proyecto válido.', 422);
            }
        }

        $member = $this->users->updateProjectMember($id, $status, $roleId === null ? null : (int) $roleId);
        if (!$member) {
            Response::error('assignment_not_found', 'No se encontró la asignación.', 404);
        }

        Response::json(['data' => $member]);
    }

    private function requireAdmin(): int
    {
        $userId = Request::bearerUserId();
        if (!$userId || !$this->users->isGlobalAdmin($userId)) {
            Response::error('forbidden', 'Solo un administrador global puede gestionar usuarios y permisos.', 403);
        }

        return $userId;
    }
}
