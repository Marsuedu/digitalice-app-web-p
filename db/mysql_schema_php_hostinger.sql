CREATE DATABASE IF NOT EXISTS project_docs_platform CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE project_docs_platform;

CREATE TABLE organizations (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(180) NOT NULL,
    tax_id VARCHAR(50) NULL,
    status ENUM('active','inactive') NOT NULL DEFAULT 'active',
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NULL DEFAULT NULL ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE users (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    organization_id BIGINT NULL,
    name VARCHAR(160) NOT NULL,
    email VARCHAR(190) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    phone VARCHAR(50) NULL,
    avatar_url VARCHAR(255) NULL,
    status ENUM('active','inactive','blocked') NOT NULL DEFAULT 'active',
    email_verified_at TIMESTAMP NULL,
    last_login_at TIMESTAMP NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NULL DEFAULT NULL ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_users_org FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE password_reset_tokens (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    user_id BIGINT NOT NULL,
    token_hash VARCHAR(255) NOT NULL,
    expires_at TIMESTAMP NOT NULL,
    used_at TIMESTAMP NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_password_reset_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    INDEX idx_password_reset_token (token_hash),
    INDEX idx_password_reset_expires (expires_at)
) ENGINE=InnoDB;

CREATE TABLE roles (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) NOT NULL UNIQUE,
    scope ENUM('global','project') NOT NULL DEFAULT 'project',
    description VARCHAR(255) NULL
) ENGINE=InnoDB;

CREATE TABLE permissions (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    code VARCHAR(120) NOT NULL UNIQUE,
    description VARCHAR(255) NULL
) ENGINE=InnoDB;

CREATE TABLE role_permissions (
    role_id BIGINT NOT NULL,
    permission_id BIGINT NOT NULL,
    PRIMARY KEY (role_id, permission_id),
    CONSTRAINT fk_rp_role FOREIGN KEY (role_id) REFERENCES roles(id) ON DELETE CASCADE,
    CONSTRAINT fk_rp_permission FOREIGN KEY (permission_id) REFERENCES permissions(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE global_user_roles (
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
) ENGINE=InnoDB;

CREATE TABLE projects (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    organization_id BIGINT NULL,
    code VARCHAR(80) NOT NULL,
    name VARCHAR(255) NOT NULL,
    client_name VARCHAR(180) NULL,
    description TEXT NULL,
    project_manager_id BIGINT NULL,
    start_date DATE NULL,
    end_date DATE NULL,
    baseline_start_date DATE NULL,
    baseline_end_date DATE NULL,
    progress_percent DECIMAL(5,2) NOT NULL DEFAULT 0.00,
    status ENUM('draft','not_started','in_progress','in_review','observed','completed','delayed','cancelled','archived') NOT NULL DEFAULT 'draft',
    priority ENUM('low','medium','high','critical') NOT NULL DEFAULT 'medium',
    risk_status ENUM('green','amber','red') NOT NULL DEFAULT 'green',
    is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
    created_by BIGINT NULL,
    updated_by BIGINT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NULL DEFAULT NULL ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uk_project_code (code),
    INDEX idx_projects_status (status),
    INDEX idx_projects_dates (start_date, end_date),
    CONSTRAINT fk_projects_org FOREIGN KEY (organization_id) REFERENCES organizations(id) ON DELETE SET NULL,
    CONSTRAINT fk_projects_pm FOREIGN KEY (project_manager_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE project_members (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    project_id BIGINT NOT NULL,
    user_id BIGINT NOT NULL,
    role_id BIGINT NOT NULL,
    status ENUM('active','inactive') NOT NULL DEFAULT 'active',
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uk_project_member (project_id, user_id, role_id),
    CONSTRAINT fk_pm_project FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
    CONSTRAINT fk_pm_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    CONSTRAINT fk_pm_role FOREIGN KEY (role_id) REFERENCES roles(id) ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE wbs_items (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    project_id BIGINT NOT NULL,
    parent_id BIGINT NULL,
    item_type ENUM('phase','milestone','activity','task','subtask') NOT NULL,
    wbs_code VARCHAR(80) NULL,
    title VARCHAR(255) NOT NULL,
    description TEXT NULL,
    owner_user_id BIGINT NULL,
    start_date DATE NULL,
    end_date DATE NULL,
    baseline_start_date DATE NULL,
    baseline_end_date DATE NULL,
    duration_days INT NULL,
    progress_percent DECIMAL(5,2) NOT NULL DEFAULT 0.00,
    weight DECIMAL(10,4) NOT NULL DEFAULT 1.0000,
    status ENUM('not_started','in_progress','in_review','observed','completed','delayed','reprogrammed','cancelled') NOT NULL DEFAULT 'not_started',
    risk_status ENUM('green','amber','red') NOT NULL DEFAULT 'green',
    priority ENUM('low','medium','high','critical') NOT NULL DEFAULT 'medium',
    sort_order INT NOT NULL DEFAULT 0,
    acceptance_criteria TEXT NULL,
    is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
    created_by BIGINT NULL,
    updated_by BIGINT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NULL DEFAULT NULL ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_wbs_project FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
    CONSTRAINT fk_wbs_parent FOREIGN KEY (parent_id) REFERENCES wbs_items(id) ON DELETE SET NULL,
    CONSTRAINT fk_wbs_owner FOREIGN KEY (owner_user_id) REFERENCES users(id) ON DELETE SET NULL,
    INDEX idx_wbs_project (project_id),
    INDEX idx_wbs_parent (parent_id),
    INDEX idx_wbs_type (item_type),
    INDEX idx_wbs_dates (start_date, end_date),
    INDEX idx_wbs_status (status)
) ENGINE=InnoDB;

CREATE TABLE wbs_dependencies (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    project_id BIGINT NOT NULL,
    predecessor_item_id BIGINT NOT NULL,
    successor_item_id BIGINT NOT NULL,
    dependency_type ENUM('FS','SS','FF','SF') NOT NULL DEFAULT 'FS',
    lag_days INT NOT NULL DEFAULT 0,
    created_by BIGINT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_dep_project FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
    CONSTRAINT fk_dep_predecessor FOREIGN KEY (predecessor_item_id) REFERENCES wbs_items(id) ON DELETE CASCADE,
    CONSTRAINT fk_dep_successor FOREIGN KEY (successor_item_id) REFERENCES wbs_items(id) ON DELETE CASCADE,
    UNIQUE KEY uk_wbs_dependency (predecessor_item_id, successor_item_id, dependency_type),
    INDEX idx_dep_project (project_id)
) ENGINE=InnoDB;

CREATE TABLE storage_accounts (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    provider ENUM('local','sharepoint','onedrive','s3') NOT NULL,
    name VARCHAR(160) NOT NULL,
    bucket_name VARCHAR(255) NULL,
    region VARCHAR(80) NULL,
    endpoint_url VARCHAR(500) NULL,
    public_endpoint_url VARCHAR(500) NULL,
    base_prefix VARCHAR(255) NULL,
    use_path_style_endpoint BOOLEAN NOT NULL DEFAULT FALSE,
    credential_reference VARCHAR(255) NULL,
    encryption_mode ENUM('none','sse_s3','sse_kms') NOT NULL DEFAULT 'none',
    kms_key_id VARCHAR(255) NULL,
    config_json JSON NULL,
    is_default BOOLEAN NOT NULL DEFAULT FALSE,
    status ENUM('active','inactive') NOT NULL DEFAULT 'active',
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NULL DEFAULT NULL ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_storage_provider_status (provider, status)
) ENGINE=InnoDB;

CREATE TABLE documents (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    project_id BIGINT NOT NULL,
    title VARCHAR(255) NOT NULL,
    document_code VARCHAR(100) NULL,
    document_type VARCHAR(100) NULL,
    description TEXT NULL,
    status ENUM('pending_upload','uploaded','in_review','observed','approved','rejected','expired') NOT NULL DEFAULT 'uploaded',
    storage_account_id BIGINT NULL,
    storage_provider ENUM('local','sharepoint','onedrive','s3') NOT NULL DEFAULT 'local',
    storage_container VARCHAR(255) NULL,
    storage_path VARCHAR(1000) NULL,
    external_file_id VARCHAR(500) NULL,
    web_url VARCHAR(1000) NULL,
    mime_type VARCHAR(150) NULL,
    file_size_bytes BIGINT NULL,
    checksum_sha256 VARCHAR(128) NULL,
    current_version_number INT NOT NULL DEFAULT 1,
    approved_version_id BIGINT NULL,
    owner_user_id BIGINT NULL,
    due_date DATE NULL,
    visibility ENUM('private','project','organization','public_link') NOT NULL DEFAULT 'project',
    tags JSON NULL,
    is_deleted BOOLEAN NOT NULL DEFAULT FALSE,
    created_by BIGINT NULL,
    updated_by BIGINT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NULL DEFAULT NULL ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_docs_project FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
    CONSTRAINT fk_docs_storage FOREIGN KEY (storage_account_id) REFERENCES storage_accounts(id) ON DELETE SET NULL,
    CONSTRAINT fk_docs_owner FOREIGN KEY (owner_user_id) REFERENCES users(id) ON DELETE SET NULL,
    INDEX idx_doc_project (project_id),
    INDEX idx_doc_code (document_code),
    INDEX idx_doc_status (status),
    INDEX idx_doc_provider (storage_provider),
    INDEX idx_doc_due_date (due_date)
) ENGINE=InnoDB;

CREATE TABLE document_versions (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    document_id BIGINT NOT NULL,
    version_number INT NOT NULL,
    version_label VARCHAR(50) NULL,
    storage_provider ENUM('local','sharepoint','onedrive','s3') NOT NULL,
    storage_container VARCHAR(255) NULL,
    storage_path VARCHAR(1000) NULL,
    external_file_id VARCHAR(500) NULL,
    web_url VARCHAR(1000) NULL,
    mime_type VARCHAR(150) NULL,
    file_size_bytes BIGINT NULL,
    checksum_sha256 VARCHAR(128) NULL,
    etag VARCHAR(255) NULL,
    change_comment TEXT NULL,
    uploaded_by BIGINT NULL,
    uploaded_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_docver_document FOREIGN KEY (document_id) REFERENCES documents(id) ON DELETE CASCADE,
    UNIQUE KEY uk_doc_version (document_id, version_number),
    INDEX idx_docver_document (document_id)
) ENGINE=InnoDB;

ALTER TABLE documents
    ADD CONSTRAINT fk_docs_approved_version FOREIGN KEY (approved_version_id) REFERENCES document_versions(id) ON DELETE SET NULL;

CREATE TABLE document_links (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    project_id BIGINT NOT NULL,
    document_id BIGINT NOT NULL,
    wbs_item_id BIGINT NULL,
    link_type ENUM('project','phase','milestone','activity','task','subtask') NOT NULL,
    is_required BOOLEAN NOT NULL DEFAULT FALSE,
    requirement_status ENUM('required','optional','evidence','deliverable') NOT NULL DEFAULT 'optional',
    created_by BIGINT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_doclink_project FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
    CONSTRAINT fk_doclink_document FOREIGN KEY (document_id) REFERENCES documents(id) ON DELETE CASCADE,
    CONSTRAINT fk_doclink_wbs FOREIGN KEY (wbs_item_id) REFERENCES wbs_items(id) ON DELETE CASCADE,
    UNIQUE KEY uk_doclink_scope (document_id, wbs_item_id, link_type),
    INDEX idx_doclink_project (project_id),
    INDEX idx_doclink_document (document_id),
    INDEX idx_doclink_wbs (wbs_item_id)
) ENGINE=InnoDB;

CREATE TABLE document_review_logs (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    document_id BIGINT NOT NULL,
    document_version_id BIGINT NULL,
    reviewer_user_id BIGINT NULL,
    previous_status VARCHAR(50) NULL,
    new_status ENUM('in_review','observed','approved','rejected') NOT NULL,
    review_comment TEXT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_docreview_document FOREIGN KEY (document_id) REFERENCES documents(id) ON DELETE CASCADE,
    CONSTRAINT fk_docreview_version FOREIGN KEY (document_version_id) REFERENCES document_versions(id) ON DELETE SET NULL,
    CONSTRAINT fk_docreview_user FOREIGN KEY (reviewer_user_id) REFERENCES users(id) ON DELETE SET NULL,
    INDEX idx_docreview_document (document_id),
    INDEX idx_docreview_status (new_status)
) ENGINE=InnoDB;

CREATE TABLE comments (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    project_id BIGINT NOT NULL,
    entity_type ENUM('project','wbs_item','document','document_version') NOT NULL,
    entity_id BIGINT NOT NULL,
    parent_comment_id BIGINT NULL,
    comment_text TEXT NOT NULL,
    status ENUM('open','resolved','cancelled') NOT NULL DEFAULT 'open',
    created_by BIGINT NULL,
    resolved_by BIGINT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    resolved_at TIMESTAMP NULL,
    CONSTRAINT fk_comment_project FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
    CONSTRAINT fk_comment_parent FOREIGN KEY (parent_comment_id) REFERENCES comments(id) ON DELETE CASCADE,
    INDEX idx_comment_project (project_id),
    INDEX idx_comment_entity (entity_type, entity_id),
    INDEX idx_comment_status (status)
) ENGINE=InnoDB;

CREATE TABLE comment_attachments (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    comment_id BIGINT NOT NULL,
    storage_provider ENUM('local','sharepoint','onedrive','s3') NOT NULL DEFAULT 'local',
    storage_container VARCHAR(255) NULL,
    storage_path VARCHAR(1000) NULL,
    external_file_id VARCHAR(500) NULL,
    web_url VARCHAR(1000) NULL,
    mime_type VARCHAR(150) NULL,
    file_size_bytes BIGINT NULL,
    checksum_sha256 VARCHAR(128) NULL,
    uploaded_by BIGINT NULL,
    uploaded_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_comment_attachment_comment FOREIGN KEY (comment_id) REFERENCES comments(id) ON DELETE CASCADE,
    CONSTRAINT fk_comment_attachment_user FOREIGN KEY (uploaded_by) REFERENCES users(id) ON DELETE SET NULL,
    INDEX idx_comment_attachment_comment (comment_id)
) ENGINE=InnoDB;

CREATE TABLE wbs_progress_logs (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    project_id BIGINT NOT NULL,
    wbs_item_id BIGINT NOT NULL,
    previous_progress_percent DECIMAL(5,2) NULL,
    new_progress_percent DECIMAL(5,2) NOT NULL,
    previous_status VARCHAR(50) NULL,
    new_status VARCHAR(50) NULL,
    comment TEXT NULL,
    created_by BIGINT NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_progress_project FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE CASCADE,
    CONSTRAINT fk_progress_wbs FOREIGN KEY (wbs_item_id) REFERENCES wbs_items(id) ON DELETE CASCADE,
    INDEX idx_progress_project (project_id),
    INDEX idx_progress_wbs (wbs_item_id)
) ENGINE=InnoDB;

CREATE TABLE audit_logs (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    user_id BIGINT NULL,
    project_id BIGINT NULL,
    entity_type VARCHAR(80) NOT NULL,
    entity_id BIGINT NULL,
    action VARCHAR(120) NOT NULL,
    old_values JSON NULL,
    new_values JSON NULL,
    ip_address VARCHAR(80) NULL,
    user_agent VARCHAR(500) NULL,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_audit_project (project_id),
    INDEX idx_audit_entity (entity_type, entity_id),
    INDEX idx_audit_action (action),
    CONSTRAINT fk_audit_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;
