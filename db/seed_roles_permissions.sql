INSERT INTO roles (name, scope, description) VALUES
('admin_global','global','Administrador global de la plataforma'),
('admin_project','project','Administrador de proyectos asignados'),
('project_manager','project','Jefe de proyecto'),
('activity_owner','project','Responsable de actividad'),
('document_reviewer','project','Revisor documental'),
('viewer','project','Visualizador'),
('external_client','project','Cliente externo con acceso restringido');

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
('admin.settings','Administrar configuración');

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r
JOIN permissions p
WHERE r.name = 'admin_global';

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r
JOIN permissions p ON p.code IN (
    'projects.read','projects.write','wbs.read','wbs.write','wbs.progress',
    'documents.read','documents.upload','documents.review','comments.read','comments.write'
)
WHERE r.name IN ('admin_project','project_manager');

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r
JOIN permissions p ON p.code IN ('projects.read','wbs.read','wbs.progress','documents.read','documents.upload','comments.read','comments.write')
WHERE r.name = 'activity_owner';

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r
JOIN permissions p ON p.code IN ('projects.read','wbs.read','documents.read','documents.review','comments.read','comments.write')
WHERE r.name = 'document_reviewer';

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM roles r
JOIN permissions p ON p.code IN ('projects.read','wbs.read','documents.read','comments.read')
WHERE r.name IN ('viewer','external_client');
