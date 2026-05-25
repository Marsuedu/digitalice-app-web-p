# Configuración S3 para carga documental

## Datos necesarios del cliente

Para conectar la plataforma contra Amazon S3 real se requiere:

| Variable | Descripción |
|---|---|
| `S3_BUCKET` | Nombre del bucket productivo. |
| `S3_REGION` | Región AWS del bucket. |
| `S3_ACCESS_KEY_ID` | Access key del usuario/rol autorizado. |
| `S3_SECRET_ACCESS_KEY` | Secret key del usuario/rol autorizado. |
| `S3_PREFIX` | Prefijo por cliente/ambiente, por ejemplo `prod/acme`. |
| `S3_ENDPOINT` | Endpoint S3. En AWS estándar puede ser `https://s3.amazonaws.com`. |
| `S3_PUBLIC_ENDPOINT` | Endpoint usado para construir URLs visibles. |
| `S3_USE_PATH_STYLE` | `false` en AWS S3 estándar, `true` en MinIO/S3 compatible. |

## Permisos IAM mínimos

```json
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Effect": "Allow",
      "Action": [
        "s3:PutObject",
        "s3:GetObject",
        "s3:DeleteObject"
      ],
      "Resource": "arn:aws:s3:::NOMBRE_BUCKET/PREFIJO/*"
    },
    {
      "Effect": "Allow",
      "Action": [
        "s3:ListBucket"
      ],
      "Resource": "arn:aws:s3:::NOMBRE_BUCKET",
      "Condition": {
        "StringLike": {
          "s3:prefix": [
            "PREFIJO/*"
          ]
        }
      }
    }
  ]
}
```

## Recomendaciones de producción

- Usar bucket privado.
- Exponer documentos mediante URLs firmadas o proxy autorizado desde la API.
- Activar versioning del bucket si se desea recuperación externa adicional al versionado lógico de la plataforma.
- Activar cifrado SSE-S3 o SSE-KMS según política del cliente.
- No guardar claves AWS en `storage_accounts.config_json`; usar variables de entorno o secret manager del hosting.
- Separar prefijos por ambiente: `dev/`, `qa/`, `prod/`.

## Entorno local

El entorno Docker usa MinIO como S3 local:

- API S3: `http://localhost:9000`
- Consola: `http://localhost:9001`
- Usuario: `projectdocs`
- Password: `projectdocs_secret`
- Bucket: `project-documents`
