# PROMPT MAESTRO PARA CODEX

Construye una aplicación web de seguimiento de proyectos con gestión documental integrada.

## Restricciones obligatorias

- Backend obligatorio: PHP.
- Base de datos: MySQL 8.x.
- Frontend: React + Vite + TypeScript.
- No usar Node.js, Python, Java, .NET ni otros lenguajes como backend.
- La aplicación debe poder desplegarse en Hostinger o hosting PHP/MySQL equivalente.
- Los archivos no deben guardarse como binarios en MySQL.
- El Gantt no debe integrarse con Microsoft Project, Planner ni Project for the Web.
- El Gantt debe construirse en el frontend.

## Producto requerido

Una plataforma web con:

- Login.
- Roles y permisos.
- Gestión de proyectos.
- Gantt interactivo frontend.
- Fases, hitos, actividades, tareas y subtareas.
- Dependencias FS, SS, FF, SF.
- Zoom día/semana/mes/trimestre.
- Expandir/contraer niveles.
- Drag and drop para fechas.
- Redimensionamiento de barras.
- Modales de detalle.
- Carga documental desde modales.
- Relación de documentos con proyecto/WBS.
- Versionamiento documental.
- Comentarios.
- Dashboard de avance.
- Auditoría.

## Arquitectura esperada

Frontend React consume API REST PHP. PHP usa PDO para MySQL. La estructura debe ser modular por dominios:

- Auth
- Users
- Roles
- Projects
- WBS
- Dependencies
- Documents
- Storage
- Comments
- Dashboard
- Audit

## Storage adapters

Crear una interfaz PHP `StorageProviderInterface` y adapters:

- `LocalStorageProvider` para desarrollo.
- `SharePointStorageProvider` preparado para Microsoft Graph.
- `S3StorageProvider` preparado para Amazon S3.

El primer entregable debe funcionar con local storage. Los otros adapters pueden quedar con estructura y métodos preparados si no se configuran credenciales.

## UI requerida

Crear una vista Gantt similar a una grilla de cronograma profesional:

- Lado izquierdo con tabla WBS.
- Lado derecho con calendario y barras.
- Botones de zoom.
- Filtros.
- Expandir/contraer.
- Clic para abrir modal.
- Botón de carga documental.

Crear otra vista de detalle para etapa/hito/actividad/tarea:

- Información general.
- Estado y avance.
- Dependencias.
- Documentos relacionados.
- Versiones.
- Comentarios.
- Historial.

## Entregables esperados

- Código frontend.
- Código backend PHP.
- Script MySQL.
- Seeds de roles/permisos.
- README de instalación Hostinger.
- Archivo `.htaccess`.
- Ejemplo `.env` o config segura.
- Datos demo.
- Instrucciones de build/deploy.