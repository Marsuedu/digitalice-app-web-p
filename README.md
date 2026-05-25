# Paquete para Codex - Plataforma PHP de Proyectos + Gantt + Documentos

Este paquete reemplaza la arquitectura Node/Python por una arquitectura compatible con Hostinger:

- Backend PHP
- Base de datos MySQL
- Frontend React/Vite/TypeScript
- Gantt construido en frontend
- Storage modular para local, SharePoint/OneDrive y S3

## Archivos principales

- `DRIVE_SPEC_CODEX_PHP_HOSTINGER.md`: especificación principal para pegar en Codex o Google Drive.
- `prompts/CODEX_MASTER_PROMPT_PHP_HOSTINGER.md`: prompt maestro directo para Codex.
- `db/mysql_schema_php_hostinger.sql`: esquema de base de datos MySQL.
- `db/seed_roles_permissions.sql`: roles y permisos base.
- `api/API_CONTRACT_PHP_REST.md`: contrato API REST.
- `diagrams/`: arquitectura y entidad-relación.
- `ux/`: mockups de Gantt y detalle documental.

## Deploy objetivo

1. Compilar frontend con Vite.
2. Subir archivos estáticos al directorio público.
3. Subir backend PHP al servidor.
4. Configurar `.htaccess` para enrutar API.
5. Crear base de datos MySQL en Hostinger.
6. Importar SQL.
7. Configurar credenciales en archivo seguro.
8. Probar login, proyectos, Gantt y carga documental local.