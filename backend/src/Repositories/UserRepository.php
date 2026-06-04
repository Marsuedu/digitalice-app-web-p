<?php

declare(strict_types=1);

namespace App\Repositories;

use PDO;

final class UserRepository
{
    public function __construct(private readonly PDO $pdo)
    {
    }

    public function findByEmail(string $email): ?array
    {
        $statement = $this->pdo->prepare(
            "SELECT u.*, o.name AS organization_name
             FROM users u
             LEFT JOIN organizations o ON o.id = u.organization_id
             WHERE u.email = :email AND u.status = 'active'
             LIMIT 1",
        );
        $statement->execute(['email' => $email]);
        $user = $statement->fetch();

        return $user ?: null;
    }

    public function findWithPassword(int $id): ?array
    {
        $statement = $this->pdo->prepare(
            "SELECT u.*, o.name AS organization_name
             FROM users u
             LEFT JOIN organizations o ON o.id = u.organization_id
             WHERE u.id = :id AND u.status = 'active'
             LIMIT 1",
        );
        $statement->execute(['id' => $id]);
        $user = $statement->fetch();

        return $user ?: null;
    }

    public function find(int $id): ?array
    {
        $statement = $this->pdo->prepare(
            "SELECT u.id, u.name, u.email, u.phone, u.status, u.avatar_url, o.name AS organization_name
             FROM users u
             LEFT JOIN organizations o ON o.id = u.organization_id
             WHERE u.id = :id AND u.status = 'active'
             LIMIT 1",
        );
        $statement->execute(['id' => $id]);
        $user = $statement->fetch();

        return $user ?: null;
    }

    public function active(): array
    {
        $statement = $this->pdo->query(
            "SELECT u.id, u.name, u.email, u.phone, u.avatar_url, o.name AS organization_name
             FROM users u
             LEFT JOIN organizations o ON o.id = u.organization_id
             WHERE u.status = 'active'
             ORDER BY u.name",
        );

        return $statement->fetchAll();
    }

    public function adminUsers(): array
    {
        $statement = $this->pdo->query(
            "SELECT
                u.id,
                u.organization_id,
                o.name AS organization_name,
                u.name,
                u.email,
                u.phone,
                u.avatar_url,
                u.status,
                u.created_at,
                GROUP_CONCAT(DISTINCT r.name ORDER BY r.name SEPARATOR ',') AS role_names
             FROM users u
             LEFT JOIN organizations o ON o.id = u.organization_id
             LEFT JOIN project_members pm ON pm.user_id = u.id AND pm.status = 'active'
             LEFT JOIN roles r ON r.id = pm.role_id
             GROUP BY u.id, u.organization_id, o.name, u.name, u.email, u.phone, u.avatar_url, u.status, u.created_at
             ORDER BY u.name",
        );

        $globalRoles = $this->globalRolesByUser();

        return array_map(function (array $user) use ($globalRoles) {
            $roleNames = array_values(array_unique([
                ...$this->csv($user['role_names'] ?? null),
                ...($globalRoles[(int) $user['id']] ?? []),
            ]));

            return [
                ...$user,
                'role_names' => $roleNames,
            ];
        }, $statement->fetchAll());
    }

    public function create(array $data): array
    {
        $statement = $this->pdo->prepare(
            "INSERT INTO users (
                organization_id, name, email, password_hash, phone, status, email_verified_at
             ) VALUES (
                :organization_id, :name, :email, :password_hash, :phone, :status, CURRENT_TIMESTAMP
             )",
        );
        $statement->execute([
            'organization_id' => $this->nullableInt($data['organization_id'] ?? null),
            'name' => $data['name'],
            'email' => strtolower((string) $data['email']),
            'password_hash' => password_hash((string) $data['password'], PASSWORD_DEFAULT),
            'phone' => $this->nullable($data['phone'] ?? null),
            'status' => $data['status'] ?? 'active',
        ]);

        return $this->find((int) $this->pdo->lastInsertId()) ?? [];
    }

    public function setUserStatus(int $id, string $status): ?array
    {
        $statement = $this->pdo->prepare(
            "UPDATE users
             SET status = :status
             WHERE id = :id",
        );
        $statement->execute([
            'id' => $id,
            'status' => $status,
        ]);

        return $this->find($id);
    }

    public function emailBelongsToOtherUser(string $email, int $userId): bool
    {
        $statement = $this->pdo->prepare(
            "SELECT COUNT(*)
             FROM users
             WHERE email = :email AND id <> :id",
        );
        $statement->execute([
            'email' => strtolower($email),
            'id' => $userId,
        ]);

        return (int) $statement->fetchColumn() > 0;
    }

    public function updateProfile(int $id, array $data): ?array
    {
        $statement = $this->pdo->prepare(
            "UPDATE users
             SET name = :name, email = :email, phone = :phone
             WHERE id = :id",
        );
        $statement->execute([
            'id' => $id,
            'name' => $data['name'],
            'email' => strtolower((string) $data['email']),
            'phone' => $this->nullable($data['phone'] ?? null),
        ]);

        return $this->find($id);
    }

    public function updatePassword(int $id, string $password): void
    {
        $statement = $this->pdo->prepare(
            "UPDATE users
             SET password_hash = :password_hash
             WHERE id = :id",
        );
        $statement->execute([
            'id' => $id,
            'password_hash' => password_hash($password, PASSWORD_DEFAULT),
        ]);
    }

    public function setAvatarUrl(int $id, string $avatarUrl): ?array
    {
        $statement = $this->pdo->prepare(
            "UPDATE users
             SET avatar_url = :avatar_url
             WHERE id = :id",
        );
        $statement->execute([
            'id' => $id,
            'avatar_url' => $avatarUrl,
        ]);

        return $this->find($id);
    }

    public function organizations(): array
    {
        $statement = $this->pdo->query(
            "SELECT id, name, tax_id, status
             FROM organizations
             ORDER BY name",
        );

        return $statement->fetchAll();
    }

    public function createOrganization(array $data): array
    {
        $statement = $this->pdo->prepare(
            "INSERT INTO organizations (name, tax_id, status)
             VALUES (:name, :tax_id, :status)",
        );
        $statement->execute([
            'name' => $data['name'],
            'tax_id' => $this->nullable($data['tax_id'] ?? null),
            'status' => $data['status'] ?? 'active',
        ]);

        return $this->organization((int) $this->pdo->lastInsertId()) ?? [];
    }

    public function updateOrganization(int $id, array $data): ?array
    {
        $statement = $this->pdo->prepare(
            "UPDATE organizations
             SET name = :name, tax_id = :tax_id, status = :status
             WHERE id = :id",
        );
        $statement->execute([
            'id' => $id,
            'name' => $data['name'],
            'tax_id' => $this->nullable($data['tax_id'] ?? null),
            'status' => $data['status'],
        ]);

        return $this->organization($id);
    }

    public function organization(int $id): ?array
    {
        $statement = $this->pdo->prepare(
            "SELECT id, name, tax_id, status
             FROM organizations
             WHERE id = :id
             LIMIT 1",
        );
        $statement->execute(['id' => $id]);
        $organization = $statement->fetch();

        return $organization ?: null;
    }

    public function rolesWithPermissions(): array
    {
        $statement = $this->pdo->query(
            "SELECT
                r.id,
                r.name,
                r.scope,
                r.description,
                GROUP_CONCAT(DISTINCT p.code ORDER BY p.code SEPARATOR ',') AS permission_codes
             FROM roles r
             LEFT JOIN role_permissions rp ON rp.role_id = r.id
             LEFT JOIN permissions p ON p.id = rp.permission_id
             GROUP BY r.id, r.name, r.scope, r.description
             ORDER BY FIELD(r.scope, 'global', 'project'), r.name",
        );

        return array_map(fn (array $role) => [
            ...$role,
            'permission_codes' => $this->csv($role['permission_codes'] ?? null),
        ], $statement->fetchAll());
    }

    public function projectMembers(): array
    {
        $statement = $this->pdo->query(
            "SELECT
                pm.id,
                pm.project_id,
                p.code AS project_code,
                p.name AS project_name,
                pm.user_id,
                u.name AS user_name,
                u.email AS user_email,
                pm.role_id,
                r.name AS role_name,
                r.description AS role_description,
                pm.status,
                pm.created_at,
                au.name AS assigned_by_name
             FROM project_members pm
             INNER JOIN projects p ON p.id = pm.project_id
             INNER JOIN users u ON u.id = pm.user_id
             INNER JOIN roles r ON r.id = pm.role_id
             LEFT JOIN audit_logs al ON al.id = (
                SELECT MAX(al2.id)
                FROM audit_logs al2
                WHERE al2.entity_type = 'project_member'
                  AND al2.entity_id = pm.id
                  AND al2.action = 'Acceso asignado'
             )
             LEFT JOIN users au ON au.id = al.user_id
             WHERE p.is_deleted = FALSE
             ORDER BY p.code, u.name, r.name",
        );

        return $statement->fetchAll();
    }

    public function assignProjectRole(int $projectId, int $userId, int $roleId, ?int $assignedBy = null): array
    {
        $statement = $this->pdo->prepare(
            "INSERT INTO project_members (project_id, user_id, role_id, status)
             VALUES (:project_id, :user_id, :role_id, 'active')
             ON DUPLICATE KEY UPDATE status = 'active'",
        );
        $statement->execute([
            'project_id' => $projectId,
            'user_id' => $userId,
            'role_id' => $roleId,
        ]);

        $find = $this->pdo->prepare(
            "SELECT pm.id
             FROM project_members pm
             WHERE pm.project_id = :project_id
               AND pm.user_id = :user_id
               AND pm.role_id = :role_id
             LIMIT 1",
        );
        $find->execute([
            'project_id' => $projectId,
            'user_id' => $userId,
            'role_id' => $roleId,
        ]);

        $memberId = (int) $find->fetchColumn();
        if ($memberId > 0 && $assignedBy !== null) {
            $this->insertAssignmentAudit($memberId, $projectId, $userId, $roleId, $assignedBy);
        }

        return $this->projectMember($memberId) ?? [];
    }

    public function assignGlobalRole(int $userId, int $roleId, ?int $assignedBy = null): array
    {
        $this->ensureGlobalRolesTable();

        $statement = $this->pdo->prepare(
            "INSERT INTO global_user_roles (user_id, role_id, status, created_by)
             VALUES (:user_id, :role_id, 'active', :created_by)
             ON DUPLICATE KEY UPDATE status = 'active', created_by = VALUES(created_by)",
        );
        $statement->execute([
            'user_id' => $userId,
            'role_id' => $roleId,
            'created_by' => $assignedBy,
        ]);

        $find = $this->pdo->prepare(
            "SELECT gur.id, gur.user_id, u.name AS user_name, u.email AS user_email,
                    gur.role_id, r.name AS role_name, r.description AS role_description,
                    gur.status, gur.created_at, au.name AS assigned_by_name
             FROM global_user_roles gur
             INNER JOIN users u ON u.id = gur.user_id
             INNER JOIN roles r ON r.id = gur.role_id
             LEFT JOIN users au ON au.id = gur.created_by
             WHERE gur.user_id = :user_id AND gur.role_id = :role_id
             LIMIT 1",
        );
        $find->execute([
            'user_id' => $userId,
            'role_id' => $roleId,
        ]);

        return $find->fetch() ?: [];
    }

    public function updateProjectMember(int $id, string $status, ?int $roleId = null): ?array
    {
        $statement = $this->pdo->prepare(
            "UPDATE project_members
             SET status = :status,
                 role_id = COALESCE(:role_id, role_id)
             WHERE id = :id",
        );
        $statement->execute([
            'id' => $id,
            'status' => $status,
            'role_id' => $roleId,
        ]);

        return $this->projectMember($id);
    }

    public function isGlobalAdmin(int $userId): bool
    {
        $this->ensureGlobalRolesTable();

        $global = $this->pdo->prepare(
            "SELECT 1
             FROM global_user_roles gur
             INNER JOIN roles r ON r.id = gur.role_id
             WHERE gur.user_id = :user_id
               AND gur.status = 'active'
               AND r.name = 'admin_global'
             LIMIT 1",
        );
        $global->execute(['user_id' => $userId]);
        if ($global->fetchColumn()) {
            return true;
        }

        $statement = $this->pdo->prepare(
            "SELECT 1
             FROM project_members pm
             INNER JOIN roles r ON r.id = pm.role_id
             WHERE pm.user_id = :user_id
               AND pm.status = 'active'
               AND r.name = 'admin_global'
             LIMIT 1",
        );
        $statement->execute(['user_id' => $userId]);

        return (bool) $statement->fetchColumn();
    }

    public function hasProjectPermission(int $userId, int $projectId, string $permissionCode): bool
    {
        if ($this->isGlobalAdmin($userId)) {
            return true;
        }

        $statement = $this->pdo->prepare(
            "SELECT 1
             FROM project_members pm
             INNER JOIN role_permissions rp ON rp.role_id = pm.role_id
             INNER JOIN permissions p ON p.id = rp.permission_id
             WHERE pm.user_id = :user_id
               AND pm.project_id = :project_id
               AND pm.status = 'active'
               AND p.code = :permission_code
             LIMIT 1",
        );
        $statement->execute([
            'user_id' => $userId,
            'project_id' => $projectId,
            'permission_code' => $permissionCode,
        ]);

        return (bool) $statement->fetchColumn();
    }

    public function userProjectPermissions(int $userId, int $projectId): array
    {
        $statement = $this->pdo->prepare(
            "SELECT DISTINCT p.code
             FROM project_members pm
             INNER JOIN role_permissions rp ON rp.role_id = pm.role_id
             INNER JOIN permissions p ON p.id = rp.permission_id
             WHERE pm.user_id = :user_id
               AND pm.project_id = :project_id
               AND pm.status = 'active'
             ORDER BY p.code",
        );
        $statement->execute([
            'user_id' => $userId,
            'project_id' => $projectId,
        ]);

        $permissions = array_map('strval', $statement->fetchAll(PDO::FETCH_COLUMN));
        if (!$this->isGlobalAdmin($userId)) {
            return $permissions;
        }

        $global = $this->pdo->query("SELECT code FROM permissions ORDER BY code")->fetchAll(PDO::FETCH_COLUMN);
        return array_values(array_unique([...$permissions, ...array_map('strval', $global)]));
    }

    public function userProjectRoles(int $userId, int $projectId): array
    {
        $statement = $this->pdo->prepare(
            "SELECT DISTINCT r.name
             FROM project_members pm
             INNER JOIN roles r ON r.id = pm.role_id
             WHERE pm.user_id = :user_id
               AND pm.project_id = :project_id
               AND pm.status = 'active'
             ORDER BY r.name",
        );
        $statement->execute([
            'user_id' => $userId,
            'project_id' => $projectId,
        ]);

        return array_map('strval', $statement->fetchAll(PDO::FETCH_COLUMN));
    }

    public function hasProjectRole(int $userId, int $projectId, string $roleName): bool
    {
        $statement = $this->pdo->prepare(
            "SELECT 1
             FROM project_members pm
             INNER JOIN roles r ON r.id = pm.role_id
             WHERE pm.user_id = :user_id
               AND pm.project_id = :project_id
               AND pm.status = 'active'
               AND r.name = :role_name
             LIMIT 1",
        );
        $statement->execute([
            'user_id' => $userId,
            'project_id' => $projectId,
            'role_name' => $roleName,
        ]);

        return (bool) $statement->fetchColumn();
    }

    private function projectMember(int $id): ?array
    {
        $statement = $this->pdo->prepare(
            "SELECT
                pm.id,
                pm.project_id,
                p.code AS project_code,
                p.name AS project_name,
                pm.user_id,
                u.name AS user_name,
                u.email AS user_email,
                pm.role_id,
                r.name AS role_name,
                r.description AS role_description,
                pm.status,
                pm.created_at,
                au.name AS assigned_by_name
             FROM project_members pm
             INNER JOIN projects p ON p.id = pm.project_id
             INNER JOIN users u ON u.id = pm.user_id
             INNER JOIN roles r ON r.id = pm.role_id
             LEFT JOIN audit_logs al ON al.id = (
                SELECT MAX(al2.id)
                FROM audit_logs al2
                WHERE al2.entity_type = 'project_member'
                  AND al2.entity_id = pm.id
                  AND al2.action = 'Acceso asignado'
             )
             LEFT JOIN users au ON au.id = al.user_id
             WHERE pm.id = :id
             LIMIT 1",
        );
        $statement->execute(['id' => $id]);
        $member = $statement->fetch();

        return $member ?: null;
    }

    public function role(int $id): ?array
    {
        $statement = $this->pdo->prepare(
            "SELECT id, name, scope, description
             FROM roles
             WHERE id = :id
             LIMIT 1",
        );
        $statement->execute(['id' => $id]);
        $role = $statement->fetch();

        return $role ?: null;
    }

    private function insertAssignmentAudit(int $memberId, int $projectId, int $userId, int $roleId, int $assignedBy): void
    {
        $statement = $this->pdo->prepare(
            "INSERT INTO audit_logs (
                user_id, project_id, entity_type, entity_id, action, new_values
             ) VALUES (
                :user_id, :project_id, 'project_member', :entity_id, 'Acceso asignado', :new_values
             )",
        );
        $statement->execute([
            'user_id' => $assignedBy,
            'project_id' => $projectId,
            'entity_id' => $memberId,
            'new_values' => json_encode([
                'project_id' => $projectId,
                'user_id' => $userId,
                'role_id' => $roleId,
            ], JSON_THROW_ON_ERROR),
        ]);
    }

    private function nullable(mixed $value): mixed
    {
        return $value === '' ? null : $value;
    }

    private function nullableInt(mixed $value): ?int
    {
        if ($value === null || $value === '') {
            return null;
        }

        return (int) $value;
    }

    private function csv(mixed $value): array
    {
        if (!is_string($value) || $value === '') {
            return [];
        }

        return array_values(array_filter(explode(',', $value), fn (string $item) => $item !== ''));
    }

    private function ensureGlobalRolesTable(): void
    {
        $this->pdo->exec(
            "CREATE TABLE IF NOT EXISTS global_user_roles (
                id BIGINT AUTO_INCREMENT PRIMARY KEY,
                user_id BIGINT NOT NULL,
                role_id BIGINT NOT NULL,
                status ENUM('active','inactive') NOT NULL DEFAULT 'active',
                created_by BIGINT NULL,
                created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                UNIQUE KEY uk_global_user_role (user_id, role_id),
                CONSTRAINT fk_gur_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
                CONSTRAINT fk_gur_role FOREIGN KEY (role_id) REFERENCES roles(id) ON DELETE RESTRICT,
                CONSTRAINT fk_gur_created_by FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL
             ) ENGINE=InnoDB",
        );
    }

    private function globalRolesByUser(): array
    {
        $this->ensureGlobalRolesTable();

        $statement = $this->pdo->query(
            "SELECT gur.user_id, r.name
             FROM global_user_roles gur
             INNER JOIN roles r ON r.id = gur.role_id
             WHERE gur.status = 'active'
             ORDER BY r.name",
        );

        $rolesByUser = [];
        foreach ($statement->fetchAll() as $row) {
            $rolesByUser[(int) $row['user_id']][] = $row['name'];
        }

        return $rolesByUser;
    }
}
