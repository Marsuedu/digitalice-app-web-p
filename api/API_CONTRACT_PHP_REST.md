# API REST - Contrato funcional PHP

Base URL: `/api`
Content-Type: `application/json`
Auth: `Authorization: Bearer <token>` o sesión segura según implementación.

## Auth
- `POST /auth/login`
- `POST /auth/logout`
- `GET /auth/me`
- `POST /auth/forgot-password`
- `POST /auth/reset-password`

## Projects
- `GET /projects`
- `POST /projects`
- `GET /projects/{id}`
- `PUT /projects/{id}`
- `DELETE /projects/{id}`
- `GET /projects/{id}/dashboard`

## WBS/Gantt
- `GET /projects/{projectId}/wbs`
- `POST /projects/{projectId}/wbs`
- `GET /wbs/{id}`
- `PUT /wbs/{id}`
- `DELETE /wbs/{id}`
- `PUT /wbs/{id}/dates`
- `PUT /wbs/{id}/progress`
- `PUT /wbs/{id}/status`
- `POST /wbs/reorder`

## Dependencies
- `POST /projects/{projectId}/dependencies`
- `DELETE /dependencies/{id}`

## Documents
- `GET /projects/{projectId}/documents`
- `GET /wbs/{wbsId}/documents`
- `POST /documents/upload` multipart/form-data
- `GET /documents/{id}`
- `POST /documents/{id}/versions` multipart/form-data
- `PUT /documents/{id}/status`
- `DELETE /documents/{id}`

## Comments
- `GET /comments?entity_type=wbs_item&entity_id=1`
- `POST /comments`
- `PUT /comments/{id}/resolve`
- `DELETE /comments/{id}`