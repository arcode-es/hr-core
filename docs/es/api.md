# API pública

[← Documentación](README.md) · [English](../en/api.md)

Con la API, otras herramientas (el ERP, la gestoría, un script propio) leen y escriben en HR-Core sin abrir la app:
sacar los fichajes del mes, dar de alta a la plantilla, aprobar ausencias, publicar el cuadrante…

## Crear una clave

En la app, **Empresa → API → Crear una clave** (solo administración). Elige:

- **Nombre**: para reconocerla (por ejemplo «ERP» o «Gestoría»).
- **Acceso**: **solo lectura** (consultar) o **completo** (también crear, cambiar y aprobar).
- **Caducidad**: sin caducidad, 30, 90 o 365 días.

La clave (`hrc_…`) se muestra **una sola vez**: cópiala y guárdala como una contraseña. Si se pierde o se filtra,
revócala y crea otra.

Cada clave:

- Es de **una empresa**: solo ve y cambia datos de esa empresa (la cabecera `X-Workspace` no hace falta).
- Actúa **como administración, en nombre de quien la creó**: lo que haga queda a su nombre. Deja de valer si esa
  persona deja de ser administradora o se desactiva, si se revoca o si caduca.
- No sirve para la cuenta personal, el doble factor, la privacidad, el quiosco, el canal de denuncias ni para crear
  otras claves. Tampoco para fichar ni firmar en nombre de nadie.

Hay como mucho 20 claves activas por empresa.

## Usarla

```bash
curl -H "Authorization: Bearer hrc_XXXXXXXX_..." https://tu-servidor/api/v1/members
```

Algunos ejemplos:

| Para | Petición |
|---|---|
| Plantilla | `GET /api/v1/members` |
| Jornadas de un periodo | `GET /api/v1/time/team?from=2026-12-01&to=2026-12-31` |
| Ausencias pendientes | `GET /api/v1/absences/pending` |
| Archivo para la gestoría | `GET /api/v1/reports/payroll-export?month=2026-12` |
| Invitar a alguien | `POST /api/v1/invitations` con `{"email": "...", "role": "EMPLOYEE"}` |

Todas las rutas, con sus parámetros y cuerpos, están en el documento **OpenAPI**:

- En tu servidor: `https://tu-servidor/api/v1/openapi.json`.
- En esta web: [openapi.json](openapi.json).

Ábrelo con cualquier herramienta compatible (Swagger Editor, Postman, Bruno, Insomnia…) para probar las rutas o
generar un cliente. De momento describe lo que recibe cada ruta; lo que devuelve aún no lleva esquema.

## Límites y errores

- **120 peticiones por minuto y clave** (todas las rutas juntas). Se cambia con `API_KEY_RATE_LIMIT_PER_MINUTE` en
  el `.env`. Si se supera, `429`.
- `401` con `"code": "API_KEY_INVALID"`: clave mal copiada, revocada, caducada o de alguien que ya no administra la
  empresa (no se distingue a propósito).
- `403` con `API_KEY_FORBIDDEN_ROUTE`: esa ruta no forma parte de la API. Con `API_KEY_READ_ONLY`: la clave es de
  solo lectura.
- `400` con `VALIDATION` y la lista `issues`: los datos no son válidos.

En **Empresa → API** se ve cada clave con su último uso.

## Para quien desarrolla

Un controlador entra en la API con `@ApiKeyAllowed()`; una ruta suya se excluye con `@NoApiKey()`. El documento
OpenAPI se genera de las rutas y de sus esquemas zod (`ZodPipe`). Si cambias rutas, regenera la copia de esta web:

```bash
pnpm --filter @hr/api cli openapi
```
