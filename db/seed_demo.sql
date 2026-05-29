SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;
TRUNCATE TABLE audit_logs;
TRUNCATE TABLE comment_attachments;
TRUNCATE TABLE comments;
TRUNCATE TABLE document_review_logs;
TRUNCATE TABLE document_links;
TRUNCATE TABLE document_versions;
TRUNCATE TABLE documents;
TRUNCATE TABLE wbs_progress_logs;
TRUNCATE TABLE wbs_dependencies;
TRUNCATE TABLE wbs_items;
TRUNCATE TABLE project_members;
TRUNCATE TABLE global_user_roles;
TRUNCATE TABLE projects;
TRUNCATE TABLE password_reset_tokens;
TRUNCATE TABLE users;
TRUNCATE TABLE storage_accounts;
TRUNCATE TABLE organizations;
SET FOREIGN_KEY_CHECKS = 1;

INSERT INTO organizations (name, tax_id) VALUES
('Demo Cliente Infraestructura', 'DEMO-001'),
('Demo Cliente Energía', 'DEMO-002');

SELECT id INTO @org_infra FROM organizations WHERE tax_id = 'DEMO-001';
SELECT id INTO @org_energy FROM organizations WHERE tax_id = 'DEMO-002';

SET @demo_password = '$2y$12$xndzwURecHyVuyi3V8ZCkeyB7rSHgdi7yQISiCOsZTGeKMrZ5lega';

INSERT INTO users (organization_id, name, email, password_hash, status, email_verified_at) VALUES
(@org_infra, 'Admin Demo', 'admin@example.com', @demo_password, 'active', CURRENT_TIMESTAMP),
(@org_infra, 'Lucía Torres', 'pm.infra@example.com', @demo_password, 'active', CURRENT_TIMESTAMP),
(@org_infra, 'Mateo Vargas', 'civil@example.com', @demo_password, 'active', CURRENT_TIMESTAMP),
(@org_infra, 'Camila Rojas', 'revisor@example.com', @demo_password, 'active', CURRENT_TIMESTAMP),
(@org_energy, 'Diego Mendoza', 'pm.energia@example.com', @demo_password, 'active', CURRENT_TIMESTAMP),
(@org_energy, 'Valeria Castillo', 'electrico@example.com', @demo_password, 'active', CURRENT_TIMESTAMP),
(@org_energy, 'Sofía Herrera', 'cliente@example.com', @demo_password, 'active', CURRENT_TIMESTAMP);

SELECT id INTO @admin_id FROM users WHERE email = 'admin@example.com';
SELECT id INTO @pm_infra_id FROM users WHERE email = 'pm.infra@example.com';
SELECT id INTO @civil_id FROM users WHERE email = 'civil@example.com';
SELECT id INTO @reviewer_id FROM users WHERE email = 'revisor@example.com';
SELECT id INTO @pm_energy_id FROM users WHERE email = 'pm.energia@example.com';
SELECT id INTO @electrical_id FROM users WHERE email = 'electrico@example.com';
SELECT id INTO @client_id FROM users WHERE email = 'cliente@example.com';

INSERT INTO global_user_roles (user_id, role_id, created_by)
SELECT @admin_id, id, @admin_id FROM roles WHERE name = 'admin_global';

INSERT INTO storage_accounts (
    provider, name, bucket_name, region, endpoint_url, public_endpoint_url,
    base_prefix, use_path_style_endpoint, credential_reference, is_default
) VALUES
('s3', 'MinIO local S3', 'project-documents', 'us-east-1', 'http://minio:9000', 'http://localhost:9000', 'local', TRUE, 'env:S3_ACCESS_KEY_ID/S3_SECRET_ACCESS_KEY', TRUE),
('local', 'Storage local desarrollo', NULL, NULL, NULL, 'http://localhost:8090/storage/uploads', 'uploads', FALSE, NULL, FALSE);

INSERT INTO projects (
    organization_id, code, name, client_name, description, project_manager_id,
    start_date, end_date, baseline_start_date, baseline_end_date, progress_percent,
    status, priority, risk_status, created_by
) VALUES
(@org_infra, 'PRJ-INF-001', 'Construcción Centro Logístico Norte', 'Andes Logistics',
'Proyecto integral para validar fases de ingeniería, construcción, control documental y cierre contractual.',
@pm_infra_id, '2026-05-01', '2026-11-30', '2026-05-01', '2026-11-30', 42.00,
'in_progress', 'critical', 'amber', @admin_id),
(@org_energy, 'PRJ-ENE-002', 'Subestación Solar Pampa 60kV', 'Sol Andino',
'Proyecto demo de energía con ingeniería, procura, montaje, pruebas, revisión documental y entrega.',
@pm_energy_id, '2026-06-03', '2026-12-18', '2026-06-03', '2026-12-18', 27.00,
'in_progress', 'high', 'red', @admin_id);

SELECT id INTO @project_infra FROM projects WHERE code = 'PRJ-INF-001';
SELECT id INTO @project_energy FROM projects WHERE code = 'PRJ-ENE-002';

INSERT INTO project_members (project_id, user_id, role_id)
SELECT @project_infra, @admin_id, id FROM roles WHERE name = 'admin_global';
INSERT INTO project_members (project_id, user_id, role_id)
SELECT @project_infra, @pm_infra_id, id FROM roles WHERE name = 'project_manager';
INSERT INTO project_members (project_id, user_id, role_id)
SELECT @project_infra, @civil_id, id FROM roles WHERE name = 'activity_owner';
INSERT INTO project_members (project_id, user_id, role_id)
SELECT @project_infra, @reviewer_id, id FROM roles WHERE name = 'document_reviewer';
INSERT INTO project_members (project_id, user_id, role_id)
SELECT @project_infra, @client_id, id FROM roles WHERE name = 'external_client';

INSERT INTO project_members (project_id, user_id, role_id)
SELECT @project_energy, @admin_id, id FROM roles WHERE name = 'admin_global';
INSERT INTO project_members (project_id, user_id, role_id)
SELECT @project_energy, @pm_energy_id, id FROM roles WHERE name = 'project_manager';
INSERT INTO project_members (project_id, user_id, role_id)
SELECT @project_energy, @electrical_id, id FROM roles WHERE name = 'activity_owner';
INSERT INTO project_members (project_id, user_id, role_id)
SELECT @project_energy, @reviewer_id, id FROM roles WHERE name = 'document_reviewer';
INSERT INTO project_members (project_id, user_id, role_id)
SELECT @project_energy, @client_id, id FROM roles WHERE name = 'external_client';

INSERT INTO wbs_items (project_id, parent_id, item_type, wbs_code, title, description, owner_user_id, start_date, end_date, duration_days, progress_percent, weight, status, risk_status, priority, sort_order, acceptance_criteria, created_by) VALUES
(@project_infra, NULL, 'phase', '1', 'Inicio', 'Arranque contractual, kickoff y constitución del proyecto.', @pm_infra_id, '2026-05-01', '2026-05-14', 14, 100, 1, 'completed', 'green', 'high', 10, 'Kickoff firmado y equipo asignado.', @pm_infra_id);
SET @infra_inicio = LAST_INSERT_ID();
INSERT INTO wbs_items (project_id, parent_id, item_type, wbs_code, title, description, owner_user_id, start_date, end_date, duration_days, progress_percent, weight, status, risk_status, priority, sort_order, acceptance_criteria, created_by) VALUES
(@project_infra, NULL, 'phase', '2', 'Planificación', 'Plan de gestión, cronograma base, matriz documental y riesgos.', @pm_infra_id, '2026-05-15', '2026-06-10', 27, 90, 1, 'in_review', 'green', 'high', 20, 'Plan base aprobado por cliente.', @pm_infra_id);
SET @infra_plan = LAST_INSERT_ID();
INSERT INTO wbs_items (project_id, parent_id, item_type, wbs_code, title, description, owner_user_id, start_date, end_date, duration_days, progress_percent, weight, status, risk_status, priority, sort_order, acceptance_criteria, created_by) VALUES
(@project_infra, NULL, 'phase', '3', 'Diseño e ingeniería', 'Arquitectura, ingeniería civil, compatibilización y permisos.', @civil_id, '2026-06-11', '2026-07-31', 51, 55, 1, 'in_progress', 'amber', 'critical', 30, 'Planos IFC liberados.', @pm_infra_id);
SET @infra_design = LAST_INSERT_ID();
INSERT INTO wbs_items (project_id, parent_id, item_type, wbs_code, title, description, owner_user_id, start_date, end_date, duration_days, progress_percent, weight, status, risk_status, priority, sort_order, acceptance_criteria, created_by) VALUES
(@project_infra, NULL, 'phase', '4', 'Ejecución de obra', 'Movimiento de tierras, cimentación, estructura y acabados.', @civil_id, '2026-08-01', '2026-10-15', 76, 18, 1, 'in_progress', 'amber', 'critical', 40, 'Avance físico validado semanalmente.', @pm_infra_id);
SET @infra_exec = LAST_INSERT_ID();
INSERT INTO wbs_items (project_id, parent_id, item_type, wbs_code, title, description, owner_user_id, start_date, end_date, duration_days, progress_percent, weight, status, risk_status, priority, sort_order, acceptance_criteria, created_by) VALUES
(@project_infra, NULL, 'phase', '5', 'Revisión documental', 'Revisión, observaciones y aprobación de dossier técnico.', @reviewer_id, '2026-09-15', '2026-11-05', 52, 22, 1, 'in_review', 'red', 'critical', 50, 'Dossier aprobado sin observaciones abiertas.', @pm_infra_id);
SET @infra_review = LAST_INSERT_ID();
INSERT INTO wbs_items (project_id, parent_id, item_type, wbs_code, title, description, owner_user_id, start_date, end_date, duration_days, progress_percent, weight, status, risk_status, priority, sort_order, acceptance_criteria, created_by) VALUES
(@project_infra, NULL, 'phase', '6', 'Cierre y transferencia', 'Actas, garantías, manuales y transferencia operativa.', @pm_infra_id, '2026-11-06', '2026-11-30', 25, 0, 1, 'not_started', 'green', 'high', 60, 'Acta de entrega firmada.', @pm_infra_id);
SET @infra_close = LAST_INSERT_ID();

INSERT INTO wbs_items (project_id, parent_id, item_type, wbs_code, title, description, owner_user_id, start_date, end_date, duration_days, progress_percent, weight, status, risk_status, priority, sort_order, acceptance_criteria, created_by) VALUES
(@project_infra, @infra_inicio, 'milestone', '1.1', 'Kickoff contractual', 'Reunión inicial con stakeholders.', @pm_infra_id, '2026-05-03', '2026-05-03', 1, 100, 1, 'completed', 'green', 'high', 11, 'Acta kickoff cargada.', @pm_infra_id),
(@project_infra, @infra_inicio, 'activity', '1.2', 'Alta de equipo y permisos', 'Usuarios, roles, clientes externos y accesos documentales.', @admin_id, '2026-05-04', '2026-05-14', 11, 100, 1, 'completed', 'green', 'high', 12, NULL, @pm_infra_id),
(@project_infra, @infra_plan, 'activity', '2.1', 'Cronograma base y WBS', 'WBS detallado, dependencias FS/SS y línea base.', @pm_infra_id, '2026-05-15', '2026-05-28', 14, 100, 1, 'completed', 'green', 'critical', 21, NULL, @pm_infra_id),
(@project_infra, @infra_plan, 'task', '2.2', 'Matriz documental contractual', 'Códigos, tipos, responsables y fechas compromiso.', @reviewer_id, '2026-05-29', '2026-06-10', 13, 80, 1, 'in_review', 'amber', 'high', 22, NULL, @pm_infra_id),
(@project_infra, @infra_design, 'activity', '3.1', 'Ingeniería civil 60%', 'Planos, memorias y metrados preliminares.', @civil_id, '2026-06-11', '2026-07-05', 25, 70, 1, 'in_progress', 'amber', 'critical', 31, NULL, @pm_infra_id),
(@project_infra, @infra_design, 'task', '3.1.1', 'Compatibilización BIM', 'Revisión de interferencias y levantamiento de observaciones.', @civil_id, '2026-06-20', '2026-07-20', 31, 45, 1, 'observed', 'red', 'critical', 32, NULL, @pm_infra_id),
(@project_infra, @infra_exec, 'activity', '4.1', 'Movimiento de tierras', 'Nivelación, excavación y compactación.', @civil_id, '2026-08-01', '2026-08-28', 28, 25, 1, 'in_progress', 'amber', 'high', 41, NULL, @pm_infra_id),
(@project_infra, @infra_exec, 'subtask', '4.1.1', 'Control topográfico semanal', 'Evidencias de avance y QA/QC.', @civil_id, '2026-08-05', '2026-09-02', 29, 15, 1, 'in_progress', 'amber', 'medium', 42, NULL, @pm_infra_id),
(@project_infra, @infra_review, 'milestone', '5.1', 'Dossier técnico 01', 'Primer paquete para revisión documental.', @reviewer_id, '2026-09-25', '2026-09-25', 1, 0, 1, 'not_started', 'red', 'critical', 51, 'Todos los documentos críticos en revisión.', @pm_infra_id),
(@project_infra, @infra_review, 'task', '5.2', 'Cierre de observaciones', 'Responder observaciones de planos y memorias.', @civil_id, '2026-09-26', '2026-10-25', 30, 10, 1, 'observed', 'red', 'critical', 52, NULL, @pm_infra_id),
(@project_infra, @infra_close, 'milestone', '6.1', 'Entrega operativa', 'Transferencia formal al cliente.', @pm_infra_id, '2026-11-30', '2026-11-30', 1, 0, 1, 'not_started', 'green', 'high', 61, 'Acta firmada por ambas partes.', @pm_infra_id);

INSERT INTO wbs_dependencies (project_id, predecessor_item_id, successor_item_id, dependency_type, lag_days, created_by)
SELECT @project_infra, a.id, b.id, 'FS', 0, @pm_infra_id FROM wbs_items a JOIN wbs_items b
WHERE a.project_id = @project_infra AND b.project_id = @project_infra AND a.wbs_code = '2.1' AND b.wbs_code = '3.1';
INSERT INTO wbs_dependencies (project_id, predecessor_item_id, successor_item_id, dependency_type, lag_days, created_by)
SELECT @project_infra, a.id, b.id, 'SS', 5, @pm_infra_id FROM wbs_items a JOIN wbs_items b
WHERE a.project_id = @project_infra AND b.project_id = @project_infra AND a.wbs_code = '3.1' AND b.wbs_code = '3.1.1';
INSERT INTO wbs_dependencies (project_id, predecessor_item_id, successor_item_id, dependency_type, lag_days, created_by)
SELECT @project_infra, a.id, b.id, 'FS', 3, @pm_infra_id FROM wbs_items a JOIN wbs_items b
WHERE a.project_id = @project_infra AND b.project_id = @project_infra AND a.wbs_code = '5.1' AND b.wbs_code = '5.2';

INSERT INTO wbs_items (project_id, parent_id, item_type, wbs_code, title, description, owner_user_id, start_date, end_date, duration_days, progress_percent, weight, status, risk_status, priority, sort_order, acceptance_criteria, created_by) VALUES
(@project_energy, NULL, 'phase', '1', 'Inicio', 'Acta de constitución, alcance y kickoff.', @pm_energy_id, '2026-06-03', '2026-06-17', 15, 100, 1, 'completed', 'green', 'high', 10, 'Kickoff aprobado.', @pm_energy_id);
SET @energy_inicio = LAST_INSERT_ID();
INSERT INTO wbs_items (project_id, parent_id, item_type, wbs_code, title, description, owner_user_id, start_date, end_date, duration_days, progress_percent, weight, status, risk_status, priority, sort_order, acceptance_criteria, created_by) VALUES
(@project_energy, NULL, 'phase', '2', 'Planificación', 'Cronograma, plan de procura, riesgos y matriz documental.', @pm_energy_id, '2026-06-18', '2026-07-12', 25, 70, 1, 'in_progress', 'amber', 'high', 20, 'Plan aprobado.', @pm_energy_id);
SET @energy_plan = LAST_INSERT_ID();
INSERT INTO wbs_items (project_id, parent_id, item_type, wbs_code, title, description, owner_user_id, start_date, end_date, duration_days, progress_percent, weight, status, risk_status, priority, sort_order, acceptance_criteria, created_by) VALUES
(@project_energy, NULL, 'phase', '3', 'Ingeniería eléctrica', 'Unifilares, protecciones, SCADA y estudios de coordinación.', @electrical_id, '2026-07-13', '2026-08-28', 47, 35, 1, 'in_progress', 'red', 'critical', 30, 'Ingeniería IFC aprobada.', @pm_energy_id);
SET @energy_design = LAST_INSERT_ID();
INSERT INTO wbs_items (project_id, parent_id, item_type, wbs_code, title, description, owner_user_id, start_date, end_date, duration_days, progress_percent, weight, status, risk_status, priority, sort_order, acceptance_criteria, created_by) VALUES
(@project_energy, NULL, 'phase', '4', 'Procura y montaje', 'Compra de equipos, montaje electromecánico y cableado.', @electrical_id, '2026-08-29', '2026-11-05', 69, 8, 1, 'not_started', 'amber', 'critical', 40, 'Equipos instalados y trazables.', @pm_energy_id);
SET @energy_exec = LAST_INSERT_ID();
INSERT INTO wbs_items (project_id, parent_id, item_type, wbs_code, title, description, owner_user_id, start_date, end_date, duration_days, progress_percent, weight, status, risk_status, priority, sort_order, acceptance_criteria, created_by) VALUES
(@project_energy, NULL, 'phase', '5', 'Pruebas y revisión documental', 'Comisionamiento, protocolos y dossier final.', @reviewer_id, '2026-10-20', '2026-12-05', 47, 5, 1, 'not_started', 'red', 'critical', 50, 'Protocolos aprobados.', @pm_energy_id);
SET @energy_review = LAST_INSERT_ID();
INSERT INTO wbs_items (project_id, parent_id, item_type, wbs_code, title, description, owner_user_id, start_date, end_date, duration_days, progress_percent, weight, status, risk_status, priority, sort_order, acceptance_criteria, created_by) VALUES
(@project_energy, NULL, 'phase', '6', 'Cierre y transferencia', 'Energización, actas, garantías y capacitación.', @pm_energy_id, '2026-12-06', '2026-12-18', 13, 0, 1, 'not_started', 'green', 'high', 60, 'Subestación transferida.', @pm_energy_id);
SET @energy_close = LAST_INSERT_ID();

INSERT INTO wbs_items (project_id, parent_id, item_type, wbs_code, title, description, owner_user_id, start_date, end_date, duration_days, progress_percent, weight, status, risk_status, priority, sort_order, acceptance_criteria, created_by) VALUES
(@project_energy, @energy_inicio, 'milestone', '1.1', 'Kickoff EPC', 'Aprobación de alcance EPC.', @pm_energy_id, '2026-06-05', '2026-06-05', 1, 100, 1, 'completed', 'green', 'high', 11, 'Acta firmada.', @pm_energy_id),
(@project_energy, @energy_plan, 'activity', '2.1', 'Plan de procura crítica', 'Transformador, celdas, relés y tableros.', @pm_energy_id, '2026-06-18', '2026-07-05', 18, 85, 1, 'in_review', 'amber', 'critical', 21, NULL, @pm_energy_id),
(@project_energy, @energy_plan, 'task', '2.2', 'Matriz documental de ingeniería', 'Entregables eléctricos y protocolos de prueba.', @reviewer_id, '2026-07-01', '2026-07-12', 12, 60, 1, 'in_progress', 'amber', 'high', 22, NULL, @pm_energy_id),
(@project_energy, @energy_design, 'activity', '3.1', 'Unifilar y protecciones', 'Diagrama unifilar, coordinación y ajustes de relés.', @electrical_id, '2026-07-13', '2026-08-03', 22, 40, 1, 'observed', 'red', 'critical', 31, NULL, @pm_energy_id),
(@project_energy, @energy_design, 'subtask', '3.1.1', 'Estudio de cortocircuito', 'Cálculos y validación de protecciones.', @electrical_id, '2026-07-18', '2026-08-12', 26, 30, 1, 'in_progress', 'red', 'critical', 32, NULL, @pm_energy_id),
(@project_energy, @energy_exec, 'activity', '4.1', 'Montaje electromecánico', 'Instalación de transformador, celdas y canalizaciones.', @electrical_id, '2026-08-29', '2026-10-05', 38, 5, 1, 'not_started', 'amber', 'critical', 41, NULL, @pm_energy_id),
(@project_energy, @energy_exec, 'task', '4.2', 'Cableado de control y fuerza', 'Tendido, terminación y pruebas de continuidad.', @electrical_id, '2026-09-20', '2026-11-05', 47, 0, 1, 'not_started', 'amber', 'high', 42, NULL, @pm_energy_id),
(@project_energy, @energy_review, 'milestone', '5.1', 'Pruebas SAT', 'Pruebas funcionales y protocolos SAT.', @electrical_id, '2026-11-12', '2026-11-12', 1, 0, 1, 'not_started', 'red', 'critical', 51, 'Protocolos firmados.', @pm_energy_id),
(@project_energy, @energy_review, 'task', '5.2', 'Dossier de energización', 'Protocolos, certificados, planos as built y garantías.', @reviewer_id, '2026-11-13', '2026-12-05', 23, 0, 1, 'not_started', 'red', 'critical', 52, NULL, @pm_energy_id),
(@project_energy, @energy_close, 'milestone', '6.1', 'Energización y entrega', 'Energización aprobada y transferencia al cliente.', @pm_energy_id, '2026-12-18', '2026-12-18', 1, 0, 1, 'not_started', 'green', 'high', 61, 'Acta de puesta en servicio aprobada.', @pm_energy_id);

INSERT INTO wbs_dependencies (project_id, predecessor_item_id, successor_item_id, dependency_type, lag_days, created_by)
SELECT @project_energy, a.id, b.id, 'FS', 0, @pm_energy_id FROM wbs_items a JOIN wbs_items b
WHERE a.project_id = @project_energy AND b.project_id = @project_energy AND a.wbs_code = '2.1' AND b.wbs_code = '3.1';
INSERT INTO wbs_dependencies (project_id, predecessor_item_id, successor_item_id, dependency_type, lag_days, created_by)
SELECT @project_energy, a.id, b.id, 'SS', 5, @pm_energy_id FROM wbs_items a JOIN wbs_items b
WHERE a.project_id = @project_energy AND b.project_id = @project_energy AND a.wbs_code = '3.1' AND b.wbs_code = '3.1.1';
INSERT INTO wbs_dependencies (project_id, predecessor_item_id, successor_item_id, dependency_type, lag_days, created_by)
SELECT @project_energy, a.id, b.id, 'FS', 0, @pm_energy_id FROM wbs_items a JOIN wbs_items b
WHERE a.project_id = @project_energy AND b.project_id = @project_energy AND a.wbs_code = '5.1' AND b.wbs_code = '5.2';

INSERT INTO documents (project_id, title, document_code, document_type, description, status, storage_provider, storage_container, storage_path, external_file_id, web_url, mime_type, file_size_bytes, checksum_sha256, current_version_number, owner_user_id, due_date, visibility, created_by) VALUES
(@project_infra, 'Acta de kickoff', 'INF-ACT-001', 'acta', 'Acta contractual de inicio aprobada.', 'approved', 's3', 'project-documents', CONCAT('local/projects/', @project_infra, '/kickoff.pdf'), 'etag-inf-001', CONCAT('http://localhost:9000/project-documents/local/projects/', @project_infra, '/kickoff.pdf'), 'application/pdf', 182000, REPEAT('a', 64), 1, @pm_infra_id, '2026-05-03', 'project', @pm_infra_id),
(@project_infra, 'Cronograma base WBS', 'INF-PLA-010', 'planificacion', 'Cronograma base y dependencias.', 'approved', 's3', 'project-documents', CONCAT('local/projects/', @project_infra, '/cronograma-base.xlsx'), 'etag-inf-010', CONCAT('http://localhost:9000/project-documents/local/projects/', @project_infra, '/cronograma-base.xlsx'), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 260000, REPEAT('b', 64), 1, @pm_infra_id, '2026-05-28', 'project', @pm_infra_id),
(@project_infra, 'Plano civil IFC 60%', 'INF-CIV-120', 'plano', 'Plano civil observado por interferencias.', 'observed', 's3', 'project-documents', CONCAT('local/projects/', @project_infra, '/plano-civil-ifc.pdf'), 'etag-inf-120', CONCAT('http://localhost:9000/project-documents/local/projects/', @project_infra, '/plano-civil-ifc.pdf'), 'application/pdf', 520000, REPEAT('c', 64), 2, @civil_id, '2026-07-05', 'project', @civil_id),
(@project_infra, 'Dossier técnico 01', 'INF-DOS-001', 'dossier', 'Paquete documental para revisión.', 'in_review', 's3', 'project-documents', CONCAT('local/projects/', @project_infra, '/dossier-01.zip'), 'etag-inf-dos', CONCAT('http://localhost:9000/project-documents/local/projects/', @project_infra, '/dossier-01.zip'), 'application/zip', 1840000, REPEAT('d', 64), 1, @reviewer_id, '2026-09-25', 'project', @reviewer_id),
(@project_energy, 'Acta Kickoff EPC', 'ENE-ACT-001', 'acta', 'Acta de kickoff del proyecto EPC.', 'approved', 's3', 'project-documents', CONCAT('local/projects/', @project_energy, '/kickoff-epc.pdf'), 'etag-ene-001', CONCAT('http://localhost:9000/project-documents/local/projects/', @project_energy, '/kickoff-epc.pdf'), 'application/pdf', 178000, REPEAT('e', 64), 1, @pm_energy_id, '2026-06-05', 'project', @pm_energy_id),
(@project_energy, 'Plan de procura crítica', 'ENE-PRO-020', 'procura', 'Plan de compra de equipos críticos.', 'in_review', 's3', 'project-documents', CONCAT('local/projects/', @project_energy, '/plan-procura.xlsx'), 'etag-ene-020', CONCAT('http://localhost:9000/project-documents/local/projects/', @project_energy, '/plan-procura.xlsx'), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 310000, REPEAT('f', 64), 1, @pm_energy_id, '2026-07-05', 'project', @pm_energy_id),
(@project_energy, 'Diagrama unifilar', 'ENE-ELE-110', 'plano', 'Unifilar observado por ajuste de protecciones.', 'observed', 's3', 'project-documents', CONCAT('local/projects/', @project_energy, '/unifilar.pdf'), 'etag-ene-110', CONCAT('http://localhost:9000/project-documents/local/projects/', @project_energy, '/unifilar.pdf'), 'application/pdf', 480000, REPEAT('1', 64), 2, @electrical_id, '2026-08-03', 'project', @electrical_id),
(@project_energy, 'Protocolos SAT', 'ENE-SAT-300', 'protocolo', 'Protocolos preparados para pruebas SAT.', 'pending_upload', 's3', 'project-documents', CONCAT('local/projects/', @project_energy, '/protocolos-sat.pdf'), 'etag-ene-300', CONCAT('http://localhost:9000/project-documents/local/projects/', @project_energy, '/protocolos-sat.pdf'), 'application/pdf', 0, REPEAT('2', 64), 1, @reviewer_id, '2026-11-12', 'project', @reviewer_id);

INSERT INTO document_versions (document_id, version_number, version_label, storage_provider, storage_container, storage_path, external_file_id, web_url, mime_type, file_size_bytes, checksum_sha256, etag, change_comment, uploaded_by)
SELECT id, 1, 'v1', storage_provider, storage_container, storage_path, external_file_id, web_url, mime_type, file_size_bytes, checksum_sha256, external_file_id, 'Versión demo inicial.', created_by
FROM documents;

INSERT INTO document_versions (document_id, version_number, version_label, storage_provider, storage_container, storage_path, external_file_id, web_url, mime_type, file_size_bytes, checksum_sha256, etag, change_comment, uploaded_by)
SELECT id, 2, 'v2', storage_provider, storage_container, CONCAT(storage_path, '.v2'), CONCAT(external_file_id, '-v2'), web_url, mime_type, file_size_bytes + 12000, REPEAT('9', 64), CONCAT(external_file_id, '-v2'), 'Versión observada para validación de trazabilidad.', owner_user_id
FROM documents
WHERE document_code IN ('INF-CIV-120', 'ENE-ELE-110');

INSERT INTO document_links (project_id, document_id, wbs_item_id, link_type, is_required, requirement_status, created_by)
SELECT d.project_id, d.id, w.id, w.item_type, TRUE, 'deliverable', d.created_by
FROM documents d
JOIN wbs_items w ON w.project_id = d.project_id
WHERE (d.document_code = 'INF-ACT-001' AND w.wbs_code = '1.1')
   OR (d.document_code = 'INF-PLA-010' AND w.wbs_code = '2.1')
   OR (d.document_code = 'INF-CIV-120' AND w.wbs_code = '3.1')
   OR (d.document_code = 'INF-DOS-001' AND w.wbs_code = '5.1')
   OR (d.document_code = 'ENE-ACT-001' AND w.wbs_code = '1.1')
   OR (d.document_code = 'ENE-PRO-020' AND w.wbs_code = '2.1')
   OR (d.document_code = 'ENE-ELE-110' AND w.wbs_code = '3.1')
   OR (d.document_code = 'ENE-SAT-300' AND w.wbs_code = '5.1');

INSERT INTO document_review_logs (document_id, document_version_id, reviewer_user_id, previous_status, new_status, review_comment)
SELECT d.id, v.id, @reviewer_id, 'in_review', 'observed', 'Se requiere levantar observaciones antes de aprobación.'
FROM documents d
JOIN document_versions v ON v.document_id = d.id AND v.version_number = d.current_version_number
WHERE d.status = 'observed';

INSERT INTO comments (project_id, entity_type, entity_id, comment_text, status, created_by)
SELECT project_id, 'document', id, 'Revisar consistencia de versión, anexos y codificación documental.', 'open', @reviewer_id
FROM documents
WHERE status IN ('observed', 'in_review');

INSERT INTO comments (project_id, entity_type, entity_id, comment_text, status, created_by)
SELECT project_id, 'wbs_item', id, 'Validar avance semanal y actualizar evidencia documental relacionada.', 'open', owner_user_id
FROM wbs_items
WHERE item_type IN ('activity', 'task') AND status IN ('in_progress', 'observed')
LIMIT 8;

INSERT INTO wbs_progress_logs (project_id, wbs_item_id, previous_progress_percent, new_progress_percent, previous_status, new_status, comment, created_by)
SELECT project_id, id, GREATEST(progress_percent - 15, 0), progress_percent, 'in_progress', status, 'Carga demo de avance histórico.', owner_user_id
FROM wbs_items
WHERE progress_percent > 0;

UPDATE wbs_items
SET baseline_start_date = COALESCE(baseline_start_date, start_date),
    baseline_end_date = COALESCE(baseline_end_date, end_date);

UPDATE wbs_items
SET baseline_end_date = DATE_SUB(end_date, INTERVAL 8 DAY)
WHERE wbs_code IN ('3.1.1', '5.2') AND project_id = @project_infra;

UPDATE wbs_items
SET baseline_end_date = DATE_SUB(end_date, INTERVAL 10 DAY)
WHERE wbs_code IN ('3.1', '3.1.1') AND project_id = @project_energy;
