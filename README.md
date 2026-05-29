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

## Entorno local con Docker

El repositorio incluye un entorno local completo para que el cliente pueda visualizar la plataforma:

- Frontend React/Vite: `http://localhost:5174`
- Backend PHP/Apache: `http://localhost:8090/api/health`
- MySQL: `localhost:3307`
- MinIO compatible con S3: `http://localhost:9001`

Comandos:

```bash
docker compose up --build
```

Credenciales demo:

- Usuario web demo: `admin@example.com`
- Password demo: `Admin123!`
- MinIO console: `projectdocs` / `projectdocs_secret`

Datos demo incluidos:

- `PRJ-INF-001` Construcción Centro Logístico Norte.
- `PRJ-ENE-002` Subestación Solar Pampa 60kV.

Ambos proyectos tienen fases de inicio, planificación, diseño/ingeniería, ejecución, revisión documental y cierre/transferencia, además de tareas, subtareas, hitos, dependencias, documentos, versiones y comentarios.

Para recargar los datos demo en una base local ya inicializada:

```bash
docker compose exec -T mysql sh -lc 'mysql --default-character-set=utf8mb4 -u"$MYSQL_USER" -p"$MYSQL_PASSWORD" "$MYSQL_DATABASE"' < db/seed_demo.sql
```

El archivo `docker-compose.yml` usa `.env.example` para funcionar sin pasos manuales. Para un entorno real, crear `.env` a partir de `.env.example` y reemplazar secretos.

## Foco S3

El storage activo por defecto en local es `STORAGE_PROVIDER=s3`, usando MinIO como S3 local. Para Amazon S3 real se necesita:

- `S3_BUCKET`: bucket donde se almacenarán los documentos.
- `S3_REGION`: región AWS, por ejemplo `us-east-1` o `us-west-2`.
- `S3_ACCESS_KEY_ID` y `S3_SECRET_ACCESS_KEY`: credenciales de un usuario o rol IAM.
- Permisos IAM mínimos: `s3:PutObject`, `s3:GetObject`, `s3:DeleteObject`, `s3:ListBucket` sobre el bucket/prefijo.
- `S3_PREFIX`: prefijo por ambiente o cliente, por ejemplo `prod/cliente-a`.
- `S3_ENDPOINT`: solo si se usa S3 compatible o endpoint privado; para AWS estándar puede quedar `https://s3.amazonaws.com`.
- `S3_USE_PATH_STYLE`: `false` para AWS S3 estándar, `true` para MinIO.
- Definir si los objetos serán privados o visibles por URL pública. Para producción se recomienda bucket privado y URLs firmadas.
- Si el cliente exige cifrado KMS: modo de cifrado y `kms_key_id`.

La API ya guarda metadata, ruta del objeto, provider, bucket, checksum SHA-256 y ETag/version metadata en MySQL; el binario no se guarda en base de datos.

## Carga documental

La carga documental acepta por defecto `PDF, DOC, DOCX, XLS, XLSX, PPT, PPTX` y limita cada archivo a `100 MB`.
Estos valores se pueden ajustar con `DOCUMENT_ALLOWED_EXTENSIONS` y `DOCUMENT_MAX_UPLOAD_BYTES`, pero el servidor PHP también debe permitirlo con `upload_max_filesize` y `post_max_size` por encima del límite.

## Estructura implementada

- `backend/`: API REST PHP compatible con hosting PHP/Apache.
- `frontend/`: aplicación React/Vite/TypeScript con dashboard, Gantt y carga documental.
- `db/`: esquema MySQL reforzado, roles/permisos y datos demo.
- `docker/`: configuración PHP/Apache para entorno local.
