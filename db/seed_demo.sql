INSERT INTO organizations (name, tax_id) VALUES
('Demo Cliente Infraestructura', 'DEMO-001');

SET @org_id = LAST_INSERT_ID();

INSERT INTO users (organization_id, name, email, password_hash, status, email_verified_at) VALUES
(@org_id, 'Admin Demo', 'admin@example.com', '$2y$12$xndzwURecHyVuyi3V8ZCkeyB7rSHgdi7yQISiCOsZTGeKMrZ5lega', 'active', CURRENT_TIMESTAMP),
(@org_id, 'Jefa de Proyecto', 'pm@example.com', '$2y$12$xndzwURecHyVuyi3V8ZCkeyB7rSHgdi7yQISiCOsZTGeKMrZ5lega', 'active', CURRENT_TIMESTAMP),
(@org_id, 'Responsable Civil', 'civil@example.com', '$2y$12$xndzwURecHyVuyi3V8ZCkeyB7rSHgdi7yQISiCOsZTGeKMrZ5lega', 'active', CURRENT_TIMESTAMP),
(@org_id, 'Cliente Externo', 'cliente@example.com', '$2y$12$xndzwURecHyVuyi3V8ZCkeyB7rSHgdi7yQISiCOsZTGeKMrZ5lega', 'active', CURRENT_TIMESTAMP);

SET @admin_id = 1;
SET @pm_id = 2;
SET @civil_id = 3;
SET @client_id = 4;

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
) VALUES (
    @org_id, 'PRJ-DEMO-001', 'Implementación documental con Gantt', 'Cliente Demo',
    'Proyecto demo para validar seguimiento, documentación y carga S3 desde entorno local.',
    @pm_id, '2026-05-01', '2026-08-30', '2026-05-01', '2026-08-30',
    38.00, 'in_progress', 'high', 'amber', @admin_id
);

SET @project_id = LAST_INSERT_ID();

INSERT INTO project_members (project_id, user_id, role_id)
SELECT @project_id, @admin_id, id FROM roles WHERE name = 'admin_global';
INSERT INTO project_members (project_id, user_id, role_id)
SELECT @project_id, @pm_id, id FROM roles WHERE name = 'project_manager';
INSERT INTO project_members (project_id, user_id, role_id)
SELECT @project_id, @civil_id, id FROM roles WHERE name = 'activity_owner';
INSERT INTO project_members (project_id, user_id, role_id)
SELECT @project_id, @client_id, id FROM roles WHERE name = 'external_client';

INSERT INTO wbs_items (
    project_id, parent_id, item_type, wbs_code, title, description, owner_user_id,
    start_date, end_date, duration_days, progress_percent, weight, status,
    risk_status, priority, sort_order, acceptance_criteria, created_by
) VALUES
(@project_id, NULL, 'phase', '1', 'Inicio y planificación', 'Alinear alcance, cronograma y estructura documental.', @pm_id, '2026-05-01', '2026-05-24', 24, 100, 1, 'completed', 'green', 'high', 10, 'Plan aprobado por cliente.', @pm_id),
(@project_id, NULL, 'phase', '2', 'Ejecución técnica', 'Desarrollo de entregables técnicos y revisión documental.', @pm_id, '2026-05-25', '2026-07-31', 68, 35, 1, 'in_progress', 'amber', 'critical', 20, 'Entregables aprobados sin observaciones críticas.', @pm_id),
(@project_id, NULL, 'phase', '3', 'Cierre y transferencia', 'Consolidar versiones finales y actas de cierre.', @pm_id, '2026-08-01', '2026-08-30', 30, 0, 1, 'not_started', 'green', 'medium', 30, 'Acta de cierre firmada.', @pm_id);

SET @phase_1 = 1;
SET @phase_2 = 2;
SET @phase_3 = 3;

INSERT INTO wbs_items (
    project_id, parent_id, item_type, wbs_code, title, description, owner_user_id,
    start_date, end_date, duration_days, progress_percent, weight, status,
    risk_status, priority, sort_order, acceptance_criteria, created_by
) VALUES
(@project_id, @phase_1, 'milestone', '1.1', 'Kickoff aprobado', 'Reunión inicial, acta y responsabilidades.', @pm_id, '2026-05-03', '2026-05-03', 1, 100, 0.25, 'completed', 'green', 'high', 11, 'Acta kickoff cargada y aceptada.', @pm_id),
(@project_id, @phase_1, 'activity', '1.2', 'Matriz documental inicial', 'Definir códigos, tipos, responsables y fechas compromiso.', @pm_id, '2026-05-04', '2026-05-20', 17, 100, 0.75, 'completed', 'green', 'high', 12, NULL, @pm_id),
(@project_id, @phase_2, 'activity', '2.1', 'Diseño de estructura WBS', 'Ajustar fases, hitos y dependencias del Gantt.', @pm_id, '2026-05-25', '2026-06-15', 22, 65, 1, 'in_progress', 'amber', 'critical', 21, NULL, @pm_id),
(@project_id, @phase_2, 'task', '2.1.1', 'Carga de entregables técnicos', 'Carga inicial de documentos en S3 y relación con actividades.', @civil_id, '2026-06-01', '2026-06-25', 25, 30, 1, 'in_review', 'amber', 'high', 22, NULL, @pm_id),
(@project_id, @phase_2, 'milestone', '2.2', 'Revisión documental 01', 'Primer paquete documental revisado.', @pm_id, '2026-06-28', '2026-06-28', 1, 0, 1, 'not_started', 'amber', 'high', 23, 'Todos los documentos críticos aprobados u observados.', @pm_id),
(@project_id, @phase_3, 'task', '3.1', 'Acta de cierre', 'Preparar acta final y paquete de transferencia.', @pm_id, '2026-08-01', '2026-08-20', 20, 0, 1, 'not_started', 'green', 'medium', 31, NULL, @pm_id);

SET @activity_design = 6;
SET @task_upload = 7;
SET @milestone_review = 8;

INSERT INTO wbs_dependencies (project_id, predecessor_item_id, successor_item_id, dependency_type, lag_days, created_by) VALUES
(@project_id, 5, @activity_design, 'FS', 0, @pm_id),
(@project_id, @activity_design, @task_upload, 'SS', 3, @pm_id),
(@project_id, @task_upload, @milestone_review, 'FS', 2, @pm_id);

INSERT INTO documents (
    project_id, title, document_code, document_type, description, status,
    storage_provider, storage_container, storage_path, external_file_id, web_url,
    mime_type, file_size_bytes, checksum_sha256, current_version_number,
    owner_user_id, due_date, visibility, created_by
) VALUES
(@project_id, 'Matriz documental inicial', 'DOC-PLAN-001', 'planificacion', 'Documento demo ya aprobado.', 'approved',
's3', 'project-documents', 'local/projects/1/2026/05/matriz-documental.pdf', 'demo-etag-001', 'http://localhost:9000/project-documents/local/projects/1/2026/05/matriz-documental.pdf',
'application/pdf', 245760, REPEAT('a', 64), 1, @pm_id, '2026-05-20', 'project', @pm_id),
(@project_id, 'Entregable técnico civil', 'DOC-CIV-014', 'entregable', 'Documento demo en revisión.', 'in_review',
's3', 'project-documents', 'local/projects/1/2026/06/entregable-civil.pdf', 'demo-etag-002', 'http://localhost:9000/project-documents/local/projects/1/2026/06/entregable-civil.pdf',
'application/pdf', 386120, REPEAT('b', 64), 1, @civil_id, '2026-06-25', 'project', @civil_id);

SET @doc_plan = 1;
SET @doc_civil = 2;

INSERT INTO document_versions (
    document_id, version_number, version_label, storage_provider, storage_container,
    storage_path, external_file_id, web_url, mime_type, file_size_bytes,
    checksum_sha256, etag, change_comment, uploaded_by
) VALUES
(@doc_plan, 1, 'v1', 's3', 'project-documents', 'local/projects/1/2026/05/matriz-documental.pdf', 'demo-etag-001', 'http://localhost:9000/project-documents/local/projects/1/2026/05/matriz-documental.pdf', 'application/pdf', 245760, REPEAT('a', 64), 'demo-etag-001', 'Carga inicial aprobada.', @pm_id),
(@doc_civil, 1, 'v1', 's3', 'project-documents', 'local/projects/1/2026/06/entregable-civil.pdf', 'demo-etag-002', 'http://localhost:9000/project-documents/local/projects/1/2026/06/entregable-civil.pdf', 'application/pdf', 386120, REPEAT('b', 64), 'demo-etag-002', 'Primer envío para revisión.', @civil_id);

INSERT INTO document_links (project_id, document_id, wbs_item_id, link_type, is_required, requirement_status, created_by) VALUES
(@project_id, @doc_plan, 5, 'activity', TRUE, 'deliverable', @pm_id),
(@project_id, @doc_civil, @task_upload, 'task', TRUE, 'deliverable', @civil_id);

INSERT INTO comments (project_id, entity_type, entity_id, comment_text, status, created_by) VALUES
(@project_id, 'document', @doc_civil, 'Validar que la versión cargada incluya anexos de cálculo.', 'open', @pm_id),
(@project_id, 'wbs_item', @task_upload, 'Priorizar carga S3 de entregables críticos antes del hito de revisión.', 'open', @pm_id);
