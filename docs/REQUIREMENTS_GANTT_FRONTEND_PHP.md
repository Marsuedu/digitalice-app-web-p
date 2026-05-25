# DRIVE SPEC PARA CODEX
## Plataforma PHP de Seguimiento de Proyectos con Gantt Frontend y Gestión Documental Modular

**Versión:** 1.0  
**Fecha:** 2026-05-25  
**Backend obligatorio:** PHP  
**Base de datos obligatoria:** MySQL 8.x  
**Frontend:** React + Vite + TypeScript  
**Deploy objetivo:** Hostinger / hosting PHP compatible

---

## 1. Confirmación técnica obligatoria

El backend debe ser **PHP**. No se debe implementar backend en Node.js, Python, Java, .NET ni otro lenguaje, porque el despliegue objetivo será Hostinger bajo un entorno de hosting PHP/MySQL.

La arquitectura queda definida así:

```text
Frontend React/Vite/TypeScript
    ↓
Backend PHP API REST
    ↓
MySQL 8.x
    ↓
Storage Provider modular
    ├── Local storage para desarrollo
    ├── SharePoint / OneDrive vía Microsoft Graph
    └── Amazon S3
```

El usuario debe operar todo desde una sola web. Aunque internamente los archivos se almacenen en SharePoint, OneDrive, S3 o local storage, la experiencia visual debe mantenerse dentro de la plataforma.

---

## 2. Objetivo del producto

Construir una aplicación web para gestionar proyectos, hitos, etapas, actividades, tareas, documentos, versiones, comentarios y avances desde una única interfaz. El sistema debe incluir un Gantt interactivo construido en el frontend, similar conceptualmente a una grilla de cronograma, donde sea posible ampliar o disminuir el nivel de detalle del proyecto.

La solución debe resolver estos problemas:

- Los documentos de un hito o actividad no se encuentran fácilmente.
- No se sabe cuál es la última versión aprobada.
- El seguimiento de proyecto está separado de la documentación.
- No existe trazabilidad entre avance, entregables, responsables y archivos.
- El usuario necesita ver el cronograma y navegar al detalle sin salir de la misma web.

---

## 3. Alcance funcional

### 3.1 Gestión de usuarios y seguridad

- Login con usuario y contraseña.
- Recuperación de contraseña.
- Roles y permisos.
- Usuarios internos y externos.
- Asignación de usuarios a proyectos.
- Control de acceso por proyecto.
- Control de acceso por documento.
- Auditoría de acciones relevantes.

Roles mínimos:

| Rol | Descripción |
|---|---|
| Administrador global | Administra toda la plataforma. |
| Administrador de proyecto | Administra proyectos asignados. |
| Jefe de proyecto | Gestiona cronograma, hitos, actividades y documentos. |
| Responsable de actividad | Actualiza avance, comentarios y carga documentos. |
| Revisor documental | Observa, aprueba o rechaza documentos. |
| Visualizador | Solo consulta información autorizada. |
| Cliente externo | Acceso restringido a proyectos/documentos asignados. |

### 3.2 Gestión de proyectos

- Crear, editar, archivar y consultar proyectos.
- Registrar cliente, responsable, fechas, estado, prioridad y avance.
- Asociar miembros del equipo.
- Visualizar dashboard del proyecto.
- Visualizar Gantt del proyecto.
- Visualizar documentos del proyecto.
- Visualizar comentarios y observaciones.

### 3.3 Gantt frontend obligatorio

El Gantt debe construirse en el frontend. No debe integrarse con Microsoft Project, Planner ni Project for the Web para el cronograma principal.

El componente debe permitir:

- Visualizar fases, hitos, actividades, tareas y subtareas.
- Expandir y contraer niveles.
- Zoom por día, semana, mes y trimestre.
- Mover fechas con drag and drop.
- Redimensionar barras para cambiar fecha fin.
- Crear dependencias.
- Mostrar dependencias visuales.
- Filtrar por responsable, estado, prioridad, riesgo y rango de fechas.
- Mostrar % de avance.
- Mostrar colores por estado.
- Abrir modales de detalle.
- Cargar documentos relacionados desde el mismo Gantt.

### 3.4 Vista de detalle

Debe existir una vista o panel donde el usuario pueda consultar y editar el detalle de una etapa, hito, actividad o tarea.

Debe mostrar:

- Información general.
- Fechas.
- Responsable.
- Estado.
- Avance.
- Riesgo.
- Dependencias.
- Comentarios.
- Documentos relacionados.
- Versiones documentales.
- Historial de cambios.

### 3.5 Gestión documental

- Cargar documentos desde modales.
- Relacionar documentos con proyecto, etapa, hito, actividad, tarea o subtarea.
- Registrar tipo documental.
- Registrar código documental.
- Registrar fecha compromiso.
- Registrar responsable documental.
- Versionar documentos.
- Observar documentos.
- Aprobar documentos.
- Mantener historial de versiones.
- Consultar documentos por proyecto o elemento del Gantt.

### 3.6 Comentarios y colaboración

- Comentarios por proyecto.
- Comentarios por etapa, hito, actividad o tarea.
- Comentarios por documento.
- Respuestas a comentarios.
- Estado de comentario: abierto, resuelto, cancelado.
- Adjuntar evidencias a comentarios.

### 3.7 Dashboard

Indicadores mínimos:

- Avance general del proyecto.
- Avance por etapa.
- Avance por hito.
- Actividades retrasadas.
- Actividades próximas a vencer.
- Documentos pendientes.
- Documentos observados.
- Documentos aprobados.
- Comentarios abiertos.
- Riesgos por proyecto.
- Carga de trabajo por responsable.

---

## 4. Requerimiento visual del Gantt

El Gantt debe tener una estructura similar a una hoja de cronograma:

- Columna izquierda: WBS, nombre, responsable, fecha inicio, fecha fin, duración, avance.
- Área derecha: calendario por días/semanas/meses.
- Barras horizontales por etapa, actividad o tarea.
- Hitos como marcadores visuales.
- Fases como agrupadores.
- Colores por estado.
- Navegación por zoom.
- Expansión/contracción de detalle.
- Clic en cualquier elemento para abrir modal.

No debe copiarse ningún diseño con copyright. Se debe implementar un diseño propio inspirado en una grilla de cronograma profesional.

---

## 5. Modales requeridos

### 5.1 Modal de etapa/fase

Campos:

- Nombre.
- Código WBS.
- Descripción.
- Fecha inicio.
- Fecha fin.
- Responsable.
- Estado.
- Avance.
- Prioridad.
- Riesgo.
- Orden.

### 5.2 Modal de hito

Campos:

- Nombre.
- Etapa asociada.
- Fecha objetivo.
- Responsable.
- Estado.
- Criterio de aceptación.
- Documentos requeridos.
- Riesgo.
- Comentarios.

### 5.3 Modal de actividad/tarea

Campos:

- Nombre.
- Tipo: actividad, tarea o subtarea.
- Proyecto.
- Etapa.
- Hito asociado.
- Tarea padre.
- Responsable.
- Fecha inicio.
- Fecha fin.
- Duración calculada.
- Avance.
- Estado.
- Prioridad.
- Riesgo.
- Dependencias.
- Descripción.
- Observaciones.
- Checklist.

### 5.4 Modal de carga documental

Debe abrirse desde cualquier punto del Gantt.

Campos:

- Proyecto.
- Elemento relacionado.
- Tipo de documento.
- Código documental.
- Nombre del documento.
- Descripción.
- Responsable documental.
- Estado documental.
- Fecha compromiso.
- Archivo.
- Comentario de carga.
- Versión.
- Storage provider.
- Visibilidad.
- Etiquetas.

### 5.5 Modal de comentarios

Campos:

- Entidad relacionada.
- Comentario.
- Estado.
- Archivo/evidencia opcional.
- Responder comentario.
- Marcar como resuelto.

---

## 6. Arquitectura técnica

### 6.1 Frontend

- React.
- Vite.
- TypeScript.
- Tailwind CSS o CSS Modules.
- Librería Gantt evaluable: dhtmlx-gantt, gantt-task-react, frappe-gantt o implementación propia.
- Formularios con validaciones.
- Estado global con Zustand, Redux Toolkit o Context API.
- Comunicación con API PHP vía REST/JSON.

### 6.2 Backend PHP

El backend debe implementarse en PHP.

Opciones aceptadas:

1. Laravel si el hosting contratado soporta Composer, estructura de carpetas y configuración necesaria.
2. PHP MVC ligero si se requiere máxima compatibilidad con hosting compartido.

Recomendación para Codex:

- Preparar estructura compatible con Hostinger.
- Usar `public/index.php` como front controller.
- Usar `.htaccess` para enrutar peticiones.
- Usar PDO para conexión MySQL.
- Usar variables de entorno o archivo de configuración no público.
- Usar arquitectura modular por dominios.

### 6.3 Base de datos

- MySQL 8.x.
- Motor InnoDB.
- Claves foráneas.
- Índices por proyecto, fechas, estado y relaciones.
- Soft delete para entidades principales.

### 6.4 Storage modular

Los archivos no deben guardarse como binarios en MySQL.

MySQL guarda:

- Metadata.
- Relación con proyecto/WBS.
- Storage provider.
- External file id.
- Web URL.
- Versión.
- Estado.
- Auditoría.

El binario se guarda en:

- Local storage para desarrollo.
- SharePoint / OneDrive vía Microsoft Graph.
- Amazon S3.

---

## 7. Entidades principales

- organizations
- users
- roles
- permissions
- role_permissions
- projects
- project_members
- wbs_items
- wbs_dependencies
- wbs_progress_logs
- documents
- document_versions
- document_links
- comments
- audit_logs
- storage_accounts

---

## 8. Endpoints API requeridos

### Auth

- POST /api/auth/login
- POST /api/auth/logout
- GET /api/auth/me
- POST /api/auth/forgot-password
- POST /api/auth/reset-password

### Proyectos

- GET /api/projects
- POST /api/projects
- GET /api/projects/{id}
- PUT /api/projects/{id}
- DELETE /api/projects/{id}
- GET /api/projects/{id}/dashboard

### Gantt/WBS

- GET /api/projects/{projectId}/wbs
- POST /api/projects/{projectId}/wbs
- GET /api/wbs/{id}
- PUT /api/wbs/{id}
- DELETE /api/wbs/{id}
- PUT /api/wbs/{id}/dates
- PUT /api/wbs/{id}/progress
- PUT /api/wbs/{id}/status
- POST /api/wbs/reorder

### Dependencias

- POST /api/projects/{projectId}/dependencies
- DELETE /api/dependencies/{id}

### Documentos

- GET /api/projects/{projectId}/documents
- GET /api/wbs/{wbsId}/documents
- POST /api/documents/upload
- GET /api/documents/{id}
- POST /api/documents/{id}/versions
- PUT /api/documents/{id}/status
- DELETE /api/documents/{id}

### Comentarios

- GET /api/comments?entity_type=&entity_id=
- POST /api/comments
- PUT /api/comments/{id}/resolve
- DELETE /api/comments/{id}

---

## 9. Criterios de aceptación

- El backend está desarrollado en PHP.
- La base de datos es MySQL.
- El Gantt se construye en el frontend.
- No existe integración obligatoria con Microsoft Project.
- El usuario puede crear fases, hitos, actividades, tareas y subtareas.
- El usuario puede editar fechas desde el Gantt.
- El usuario puede ampliar o reducir el nivel de detalle.
- El usuario puede abrir modales desde el Gantt.
- El usuario puede cargar documentos relacionados a cualquier elemento del Gantt.
- El usuario puede ver detalle de etapa, hito, actividad o tarea.
- El sistema mantiene versiones documentales.
- El storage es modular.
- La aplicación se puede desplegar en Hostinger bajo PHP/MySQL.

---

## 10. Prompt maestro para Codex

Construye una plataforma web de seguimiento de proyectos con gestión documental integrada. El backend debe ser PHP y la base de datos MySQL. El frontend debe ser React/Vite/TypeScript. No uses Node.js ni Python como backend. El Gantt debe construirse en el frontend como un módulo propio, con capacidad de zoom, expandir/contraer niveles, drag and drop de fechas, dependencias, colores por estado, porcentajes de avance y modales para editar detalles o cargar documentos.

Implementa una arquitectura modular con almacenamiento de archivos mediante adapters: local storage para desarrollo, SharePoint/OneDrive vía Microsoft Graph y Amazon S3 como providers futuros o configurables. MySQL debe guardar metadata, relaciones, versiones, permisos y auditoría, pero no binarios.

Crea módulos para autenticación, usuarios, roles, proyectos, WBS/Gantt, dependencias, documentos, versiones, comentarios, dashboard y auditoría. Implementa APIs REST en PHP, usando PDO para MySQL. El sistema debe poder desplegarse en Hostinger.