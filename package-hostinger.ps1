param(
    [switch]$BuildFrontend
)

$ErrorActionPreference = 'Stop'
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$FrontendDir = Join-Path $Root 'frontend'
$FrontendDist = Join-Path $FrontendDir 'dist'
$BackendDir = Join-Path $Root 'backend'
$DeployDir = Join-Path $Root 'deploy_hostinger'
$ApiDeployDir = Join-Path $DeployDir 'api'

function Assert-InWorkspace {
    param(
        [Parameter(Mandatory = $true)] [string]$Path,
        [Parameter(Mandatory = $true)] [string]$Workspace
    )

    $workspaceFull = [System.IO.Path]::GetFullPath($Workspace).TrimEnd([System.IO.Path]::DirectorySeparatorChar, [System.IO.Path]::AltDirectorySeparatorChar)
    $targetFull = [System.IO.Path]::GetFullPath($Path).TrimEnd([System.IO.Path]::DirectorySeparatorChar, [System.IO.Path]::AltDirectorySeparatorChar)
    if (-not ($targetFull.Equals($workspaceFull, [System.StringComparison]::OrdinalIgnoreCase) -or $targetFull.StartsWith($workspaceFull + [System.IO.Path]::DirectorySeparatorChar, [System.StringComparison]::OrdinalIgnoreCase))) {
        throw "Ruta fuera del workspace: $targetFull"
    }
}

if ($BuildFrontend) {
    Push-Location $FrontendDir
    try {
        npm run build
    } finally {
        Pop-Location
    }
}

if (-not (Test-Path -LiteralPath $FrontendDist)) {
    throw "No existe frontend/dist. Ejecuta primero: cd frontend; npm run build"
}

if (-not (Test-Path -LiteralPath $BackendDir)) {
    throw "No existe la carpeta backend."
}

Assert-InWorkspace -Path $DeployDir -Workspace $Root
if (Test-Path -LiteralPath $DeployDir) {
    $deployResolved = (Resolve-Path -LiteralPath $DeployDir).Path
    Assert-InWorkspace -Path $deployResolved -Workspace $Root
    Remove-Item -LiteralPath $deployResolved -Recurse -Force
}

New-Item -ItemType Directory -Path $DeployDir | Out-Null
New-Item -ItemType Directory -Path $ApiDeployDir | Out-Null

Copy-Item -Path (Join-Path $FrontendDist '*') -Destination $DeployDir -Recurse -Force

foreach ($folder in @('public', 'src')) {
    Copy-Item -Path (Join-Path $BackendDir $folder) -Destination $ApiDeployDir -Recurse -Force
}

New-Item -ItemType Directory -Path (Join-Path $ApiDeployDir 'storage') -Force | Out-Null
New-Item -ItemType Directory -Path (Join-Path $ApiDeployDir 'storage/uploads') -Force | Out-Null
Set-Content -Path (Join-Path $ApiDeployDir 'storage/uploads/.gitkeep') -Value '' -Encoding UTF8

$rootHtaccess = @'
Options -Indexes

<IfModule mod_rewrite.c>
    RewriteEngine On

    RewriteCond %{HTTPS} !=on
    RewriteRule ^ https://%{HTTP_HOST}%{REQUEST_URI} [R=301,L]

    RewriteRule ^api(?:/|$) - [L]

    RewriteCond %{REQUEST_FILENAME} -f [OR]
    RewriteCond %{REQUEST_FILENAME} -d
    RewriteRule ^ - [L]

    RewriteRule ^ index.html [L]
</IfModule>

<IfModule mod_headers.c>
    Header always set X-Content-Type-Options "nosniff"
    Header always set Referrer-Policy "strict-origin-when-cross-origin"
</IfModule>
'@
Set-Content -Path (Join-Path $DeployDir '.htaccess') -Value $rootHtaccess -Encoding ASCII

$apiHtaccess = @'
Options -Indexes

<IfModule mod_rewrite.c>
    RewriteEngine On

    RewriteCond %{HTTPS} !=on
    RewriteRule ^ https://%{HTTP_HOST}%{REQUEST_URI} [R=301,L]

    RewriteRule ^(?:src|storage|tests|vendor)(?:/|$) - [F,L,NC]
    RewriteRule (^|/)\.env(?:\..*)?$ - [F,L,NC]
    RewriteRule \.(?:md|sql|log|bak|dist|json|lock)$ - [F,L,NC]

    RewriteRule ^public/index\.php$ - [L]

    RewriteCond %{REQUEST_FILENAME} -f [OR]
    RewriteCond %{REQUEST_FILENAME} -d
    RewriteRule ^ - [F,L]

    RewriteRule ^ public/index.php [QSA,L]
</IfModule>

<IfModule mod_headers.c>
    Header always set Access-Control-Allow-Origin "https://impactopositivo.atokongo.com"
    Header always set Access-Control-Allow-Headers "Authorization, Content-Type, X-Requested-With"
    Header always set Access-Control-Allow-Methods "GET, POST, PUT, PATCH, DELETE, OPTIONS"
    Header always set X-Content-Type-Options "nosniff"
</IfModule>
'@
Set-Content -Path (Join-Path $ApiDeployDir '.htaccess') -Value $apiHtaccess -Encoding ASCII

$apiPublicHtaccess = @'
Options -Indexes

<IfModule mod_rewrite.c>
    RewriteEngine On
    RewriteRule ^index\.php$ - [L]
    RewriteRule ^ - [F,L]
</IfModule>
'@
Set-Content -Path (Join-Path $ApiDeployDir 'public/.htaccess') -Value $apiPublicHtaccess -Encoding ASCII

$envExample = @'
# Production application
APP_ENV=production
APP_DEBUG=false
APP_URL=https://impactopositivo.atokongo.com/api
FRONTEND_URL=https://impactopositivo.atokongo.com
APP_TIMEZONE=America/Bogota
RECAPTCHA_SECRET_KEY=REEMPLAZAR_RECAPTCHA_SECRET_KEY
RECAPTCHA_MIN_SCORE=0.5

# MySQL - Hostinger
DB_HOST=localhost
DB_PORT=3306
DB_DATABASE=REEMPLAZAR_DB_NAME
DB_USERNAME=REEMPLAZAR_DB_USER
DB_PASSWORD=REEMPLAZAR_DB_PASSWORD

# Storage: use s3 for AWS S3, or local for Hostinger disk uploads
STORAGE_PROVIDER=s3
LOCAL_STORAGE_PATH=/home/REEMPLAZAR_USUARIO/domains/impactopositivo.atokongo.com/public_html/api/storage/uploads
DOCUMENT_ALLOWED_EXTENSIONS=pdf,doc,docx,xls,xlsx,ppt,pptx,zip
DOCUMENT_MAX_UPLOAD_BYTES=104857600

# AWS S3 production
S3_BUCKET=REEMPLAZAR_BUCKET
S3_REGION=us-east-1
S3_ENDPOINT=https://s3.amazonaws.com
S3_PUBLIC_ENDPOINT=https://s3.amazonaws.com
S3_ACCESS_KEY_ID=REEMPLAZAR_ACCESS_KEY
S3_SECRET_ACCESS_KEY=REEMPLAZAR_SECRET_KEY
S3_USE_PATH_STYLE=false
S3_PREFIX=production

# Mail notifications
MAIL_ENABLED=false
MAIL_FROM_ADDRESS=no-reply@impactopositivo.atokongo.com
MAIL_FROM_NAME="Impacto Positivo"
SMTP_HOST=REEMPLAZAR_SMTP_HOST
SMTP_PORT=587
SMTP_USERNAME=REEMPLAZAR_SMTP_USER
SMTP_PASSWORD=REEMPLAZAR_SMTP_PASSWORD
SMTP_ENCRYPTION=tls
'@
Set-Content -Path (Join-Path $ApiDeployDir '.env.production.example') -Value $envExample -Encoding ASCII

$apiEnv = @'
# Production application
APP_ENV=production
APP_DEBUG=false
APP_URL=https://impactopositivo.atokongo.com/api
FRONTEND_URL=https://impactopositivo.atokongo.com
APP_TIMEZONE=America/Bogota
RECAPTCHA_SECRET_KEY=REEMPLAZAR_RECAPTCHA_SECRET_KEY
RECAPTCHA_MIN_SCORE=0.5

# MySQL - Hostinger
DB_HOST=localhost
DB_PORT=3306
DB_DATABASE=REEMPLAZAR_DB_NAME
DB_USERNAME=REEMPLAZAR_DB_USER
DB_PASSWORD=REEMPLAZAR_DB_PASSWORD

# Storage: use s3 for AWS S3, or local for Hostinger disk uploads
STORAGE_PROVIDER=s3
LOCAL_STORAGE_PATH=/home/REEMPLAZAR_USUARIO/domains/impactopositivo.atokongo.com/public_html/api/storage/uploads
DOCUMENT_ALLOWED_EXTENSIONS=pdf,doc,docx,xls,xlsx,ppt,pptx,zip
DOCUMENT_MAX_UPLOAD_BYTES=104857600

# AWS S3 production
S3_BUCKET=REEMPLAZAR_BUCKET
S3_REGION=us-east-1
S3_ENDPOINT=https://s3.amazonaws.com
S3_PUBLIC_ENDPOINT=https://s3.amazonaws.com
S3_ACCESS_KEY_ID=REEMPLAZAR_ACCESS_KEY
S3_SECRET_ACCESS_KEY=REEMPLAZAR_SECRET_KEY
S3_USE_PATH_STYLE=false
S3_PREFIX=production

# Mail notifications
MAIL_ENABLED=false
MAIL_FROM_ADDRESS=no-reply@impactopositivo.atokongo.com
MAIL_FROM_NAME="Impacto Positivo"
SMTP_HOST=REEMPLAZAR_SMTP_HOST
SMTP_PORT=587
SMTP_USERNAME=REEMPLAZAR_SMTP_USER
SMTP_PASSWORD=REEMPLAZAR_SMTP_PASSWORD
SMTP_ENCRYPTION=tls
'@
Set-Content -Path (Join-Path $ApiDeployDir '.env') -Value $apiEnv -Encoding ASCII

Write-Host "Paquete creado en: $DeployDir"
Write-Host "Sube el contenido de deploy_hostinger/ al public_html del dominio."
Write-Host "Revisa api/.env y completa DB/AWS/SMTP antes de subirlo a Hostinger."
