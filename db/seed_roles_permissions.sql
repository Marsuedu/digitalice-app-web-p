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