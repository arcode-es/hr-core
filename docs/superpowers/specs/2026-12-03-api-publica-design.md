# API pública con claves por empresa y OpenAPI (#18)

## Para qué
Que otras herramientas (el ERP o la gestoría de la empresa, scripts propios y, después, los webhooks #19 y el servidor
MCP #40) lean y escriban en HR-Core sin una sesión de navegador. Base de la 1.3.

## Decisiones (tomadas por mí; el usuario pidió que decidiera)
- **Clave = administración de una empresa.** La crea una persona con rol de administración en la empresa activa y
  actúa en su nombre (lo que haga la clave queda a su nombre en los registros que ya existen). Dos accesos:
  **solo lectura** (solo GET/HEAD) o **completo**. Se descartó un perfil «responsable»: en HR-Core lo que ve un
  responsable depende de su ficha, y una clave a nombre de un administrador con ese rol daría resultados raros.
- **La clave deja de valer** si se revoca, si caduca (opcional: 30, 90 o 365 días) o si quien la creó ya no es
  administrador activo de esa empresa. Máximo 20 claves activas por empresa.
- **Formato:** `hrc_<prefijo de 8>_<secreto de 32 bytes en base64url>`, en `Authorization: Bearer …`. Se guarda el
  prefijo (único, para mostrarla y buscarla) y el SHA-256 de la clave entera; se compara en tiempo constante. La clave
  se ve una sola vez al crearla.
- **La empresa la fija la clave**: `X-Workspace` se ignora. No pide doble factor al usarse (crearla sí, si la empresa
  lo exige, porque solo un administrador que ya pasó el filtro puede hacerlo).
- **Lista blanca de rutas**: una clave solo entra en controladores marcados con `@ApiKeyAccess()` (fichajes,
  ausencias, cuadrantes y plantillas, gastos, documentos, plantilla y departamentos, centros, informes, alertas,
  panel, caducidades, cambios y disponibilidad) y nunca en handlers con `@NoApiKey()` (borrar la empresa, quitar el
  doble factor, gestionar claves…). Fuera para siempre: cuenta, sesión, doble factor, privacidad, quiosco, calendario
  personal y **canal de denuncias** (confidencial). Una clave no puede crear claves.
- **Límite de uso por clave**: `API_KEY_RATE_LIMIT_PER_MINUTE` (120 por defecto), contado por clave y no por IP.
  Se anota el último uso (fecha e IP, como mucho una escritura por minuto).
- **Errores**: clave inválida, revocada, caducada o huérfana → 401 `API_KEY_INVALID` (sin distinguir). Ruta no
  permitida → 403 `API_KEY_FORBIDDEN_ROUTE`. Escritura con clave de lectura → 403 `API_KEY_READ_ONLY`.
- **OpenAPI 3.1 generado de las propias rutas**: se recorren los controladores con `@ApiKeyAccess()` y se leen ruta,
  método, parámetros y los esquemas zod de `ZodPipe` (cuerpo y consulta), convertidos con `zod-to-json-schema`. Sin
  decorar cada ruta. Se sirve en `GET /api/v1/openapi.json` (público), sale con `node dist/cli.js openapi` y se
  publica en la web de documentación (`docs/{es,en}/api/openapi.json`); una prueba falla si el archivo del repo no
  coincide con el generado. Las respuestas no llevan esquema todavía (sus tipos son TypeScript, no zod): se dice en la
  documentación.
- **Web**: sección «API» en Empresa (solo administración): lista (nombre, acceso, prefijo, creada por, último uso,
  caducidad, estado), crear (nombre, acceso, caducidad) mostrando la clave una vez con botón de copiar, y revocar.
- **Documentación** (es/en): página «API» con cómo crear una clave, cabecera, accesos, límites, errores, ejemplos con
  `curl` y enlace al `openapi.json`.
- En la demo no se pueden crear claves (las escrituras ya están bloqueadas).

## Fuera de alcance
Esquemas de respuesta en OpenAPI, permisos por área (scopes finos), claves de responsable, registro de auditoría por
petición: se valorará con el MCP (#40).
