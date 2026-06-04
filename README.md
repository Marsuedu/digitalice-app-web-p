# ProjectDocsApp

Plataforma web para gestion de proyectos, cronograma WBS/Gantt y control documental. El proyecto esta preparado para desarrollo local con Docker y despliegue en hosting compartido tipo Hostinger bajo el dominio:

```text
https://impactopositivo.atokongo.com/
```

## Arquitectura

- Frontend: React + Vite + TypeScript.
- Backend: PHP REST API compatible con Apache/Hostinger.
- Base de datos: MySQL.
- Storage documental: local, MinIO/S3 compatible o AWS S3.
- Seguridad: RBAC por roles, JWT simple en bearer token y reCAPTCHA v3 en login.

## Estructura

```text
frontend/              Aplicacion React/Vite
backend/               API PHP
db/                    Esquema, seeders y scripts SQL
docker/                Entorno local Docker
deploy_hostinger/      Paquete generado para subir por FTP/File Manager
package-hostinger.ps1  Script de empaquetado para produccion
```

## Entorno Local Con Docker

Levantar el proyecto:

```powershell
docker compose up --build
```

Servicios:

```text
Frontend: http://localhost:5174
Backend:  http://localhost:8090/api/health
MySQL:    localhost:3307
MinIO:    http://localhost:9001
```

Credenciales demo locales:

```text
Usuario:  admin@example.com
Password: Admin123!
```

MinIO:

```text
Usuario:  projectdocs
Password: projectdocs_secret
```

Para recargar datos demo en una base local ya inicializada:

```powershell
docker compose exec -T mysql sh -lc 'mysql --default-character-set=utf8mb4 -u"$MYSQL_USER" -p"$MYSQL_PASSWORD" "$MYSQL_DATABASE"' < db/seed_demo.sql
```

## reCAPTCHA

El login usa Google reCAPTCHA v3 invisible. En pantalla debe verse solo el aviso:

```text
Protegido por reCAPTCHA.
```

No debe aparecer la casilla "No soy un robot", porque esa corresponde a reCAPTCHA v2.

Variables necesarias:

Frontend:

```env
VITE_RECAPTCHA_SITE_KEY=TU_SITE_KEY
```

Backend:

```env
RECAPTCHA_SECRET_KEY=TU_SECRET_KEY
RECAPTCHA_MIN_SCORE=0.5
```

Importante para desarrollo local: si usas claves reales, el dominio `localhost` debe estar permitido en la consola de Google reCAPTCHA. Si no, Google mostrara errores de dominio no permitido.

## Carga Documental

Formatos permitidos:

```text
PDF, DOC, DOCX, XLS, XLSX, PPT, PPTX, ZIP
```

Limite por archivo:

```text
100 MB
```

Variables relacionadas:

```env
DOCUMENT_ALLOWED_EXTENSIONS=pdf,doc,docx,xls,xlsx,ppt,pptx,zip
DOCUMENT_MAX_UPLOAD_BYTES=104857600
```

El servidor PHP tambien debe permitir cargas del mismo tamano o mayores mediante `upload_max_filesize` y `post_max_size`.

## Build De Frontend

Comando normal:

```powershell
cd frontend
npm run build
```

Si `npm` no esta disponible en Windows pero Docker esta levantado:

```powershell
docker compose exec frontend npm run build
```

El build se genera en:

```text
frontend/dist/
```

## Empaquetado Para Hostinger

Generar paquete limpio:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\package-hostinger.ps1
```

Generar paquete y compilar frontend en el mismo paso, si `npm` esta disponible:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\package-hostinger.ps1 -BuildFrontend
```

La carpeta generada es:

```text
deploy_hostinger/
```

Contenido esperado:

```text
deploy_hostinger/
  index.html
  assets/
  brand/
  .htaccess
  api/
    public/
    src/
    storage/
    .env
    .env.production.example
    .htaccess
```

Subir el contenido completo de `deploy_hostinger/` al `public_html` del dominio en Hostinger.

## .htaccess

El archivo raiz:

```text
deploy_hostinger/.htaccess
```

Incluye:

- HTTPS obligatorio.
- Soporte para React Router.
- Exclusiones para que `/api` sea atendido por PHP.

El archivo del API:

```text
deploy_hostinger/api/.htaccess
```

Incluye:

- HTTPS obligatorio.
- Bloqueo de acceso directo a `src`, `storage`, `.env`, SQL, logs y otros archivos sensibles.
- Enrutamiento al front controller `public/index.php`.
- CORS limitado a `https://impactopositivo.atokongo.com`.

## Variables De Produccion

Antes de subir o inmediatamente despues de subir, editar:

```text
deploy_hostinger/api/.env
```

Campos obligatorios:

```env
APP_ENV=production
APP_DEBUG=false
APP_URL=https://impactopositivo.atokongo.com/api
FRONTEND_URL=https://impactopositivo.atokongo.com
APP_TIMEZONE=America/Bogota

DB_HOST=localhost
DB_PORT=3306
DB_DATABASE=REEMPLAZAR_DB_NAME
DB_USERNAME=REEMPLAZAR_DB_USER
DB_PASSWORD=REEMPLAZAR_DB_PASSWORD

RECAPTCHA_SECRET_KEY=REEMPLAZAR_RECAPTCHA_SECRET_KEY
RECAPTCHA_MIN_SCORE=0.5

STORAGE_PROVIDER=s3
DOCUMENT_ALLOWED_EXTENSIONS=pdf,doc,docx,xls,xlsx,ppt,pptx,zip
DOCUMENT_MAX_UPLOAD_BYTES=104857600

S3_BUCKET=bucket-impactopositivo-prd
S3_REGION=us-east-1
S3_ENDPOINT=https://s3.amazonaws.com
S3_PUBLIC_ENDPOINT=https://s3.amazonaws.com
S3_ACCESS_KEY_ID=REEMPLAZAR_ACCESS_KEY
S3_SECRET_ACCESS_KEY=REEMPLAZAR_SECRET_KEY
S3_USE_PATH_STYLE=false
S3_PREFIX=production
```

Si se usa storage local en Hostinger en vez de S3:

```env
STORAGE_PROVIDER=local
LOCAL_STORAGE_PATH=/home/USUARIO/domains/impactopositivo.atokongo.com/public_html/api/storage/uploads
```

## Base De Datos

Scripts principales:

```text
db/mysql_schema_php_hostinger.sql
db/seed_roles_permissions.sql
db/seed_demo.sql
db/alter_wbs_status_reprogrammed.sql
```

Para produccion, importar primero el esquema y luego los seeders necesarios. El archivo `produccion_completo.sql` puede usarse como referencia si contiene el estado consolidado requerido para el despliegue.

## Roles Principales

Roles consolidados:

```text
Admin global
Jefe de proyecto
Visualizador
Cliente externo
```

`Visualizador` y `Cliente externo` son roles de lectura. El cliente externo solo debe ver documentos en estados permitidos por la API.

## Verificacion Post-Deploy

1. Abrir `https://impactopositivo.atokongo.com/`.
2. Confirmar que el login muestra "Protegido por reCAPTCHA.".
3. Iniciar sesion con un usuario real de produccion.
4. Validar dashboard, proyectos, WBS y Gantt.
5. Subir un documento PDF y un ZIP.
6. Abrir un documento desde el visor integrado.
7. Cambiar estado de un documento.
8. Eliminar un documento y confirmar que aparece el modal propio de confirmacion.
9. Validar que `/api/health` responda por HTTPS.

## Notas De Seguridad

- No subir `.env` reales al repositorio.
- No subir `node_modules`, Docker ni carpetas de desarrollo a Hostinger.
- Mantener `APP_DEBUG=false` en produccion.
- Rotar credenciales S3/SMTP si fueron compartidas durante pruebas.
- Revisar permisos del bucket S3 y evitar objetos publicos si se requiere control estricto.
