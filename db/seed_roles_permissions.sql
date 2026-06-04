INSERT INTO roles (name, scope, description) VALUES
('admin_global','global','Admin global de la plataforma'),
('project_manager','project','Jefe de proyecto'),
('viewer','project','Visualizador interno de solo lectura'),
('external_client','project','Cliente externo con acceso documental restringido')
ON DUPLICATE KEY UPDATE
scope = VALUES(scope),
description = VALUES(description);

INSERT INTO permissions (code, description) VALUES
('projects.read','Ver proyectos'),
('projects.write','Crear o editar proyectos'),
('wbs.read','Ver Gantt/WBS'),
('wbs.write','Crear o editar WBS'),
('wbs.progress','Actualizar avances'),
('documents.read','Ver documentos'),
('documents.upload','Cargar documentos'),
('documents.review','Observar/aprobar documentos'),
('comments.read','Ver comentarios'),
('comments.write','Crear comentarios'),
('admin.users','Administrar usuarios'),
('admin.settings','Administrar configuracion')
ON DUPLICATE KEY UPDATE description = VALUES(description);

INSERT INTO project_members (project_id, user_id, role_id, status)
SELECT pm.project_id, pm.user_id, target.id, 'active'
FROM project_members pm
INNER JOIN roles source ON source.id = pm.role_id
INNER JOIN roles target ON target.name = 'project_manager'
WHERE source.name IN ('admin_project','activity_owner','document_reviewer')
ON DUPLICATE KEY UPDATE status = 'active';

DELETE pm
FROM project_members pm
INNER JOIN roles r ON r.id = pm.role_id
WHERE r.name IN ('admin_project','activity_owner','document_reviewer');

DELETE gur
FROM global_user_roles gur
INNER JOIN roles r ON r.id = gur.role_id
WHERE r.name IN ('admin_project','activity_owner','document_reviewer','viewer','external_client','project_manager');

DELETE rp
FROM role_permissions rp
INNER JOIN roles r ON r.id = rp.role_id
WHERE r.name IN ('admin_global','project_manager','viewer','external_client','admin_project','activity_owner','document_reviewer');

DELETE FROM roles
WHERE name IN ('admin_project','activity_owner','document_reviewer');

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r
JOIN permissions p
WHERE r.name = 'admin_global'
ON DUPLICATE KEY UPDATE permission_id = VALUES(permission_id);

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r
JOIN permissions p ON p.code IN (
    'projects.read','projects.write','wbs.read','wbs.write','wbs.progress',
    'documents.read','documents.upload','documents.review','comments.read','comments.write'
)
WHERE r.name = 'project_manager'
ON DUPLICATE KEY UPDATE permission_id = VALUES(permission_id);

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r
JOIN permissions p ON p.code IN ('projects.read','wbs.read','documents.read','comments.read')
WHERE r.name IN ('viewer','external_client')
ON DUPLICATE KEY UPDATE permission_id = VALUES(permission_id);
