# Caducidad de documentos y formaciones (#35)

## Qué
Registro de **formación y certificados** de cada persona (reconocimiento médico, formación de prevención, carnés de
maquinaria, carné de conducir, otros) con fecha de caducidad opcional y justificante opcional (PDF o imagen). Avisos antes
de vencer a la persona y a quien la supervisa, y una vista de quién está al día.

## Por qué un registro propio y no un campo en Documentos
Un documento es un envío de la empresa a una persona (con lectura y firma). Un certificado es un dato de la persona que
se renueva: lo que importa es el último de cada tipo y su fecha. Mezclarlos complicaría los dos.

## Modelo
`credentials`: empresa, persona, tipo (`MEDICAL_CHECK`, `SAFETY_TRAINING`, `MACHINERY_LICENSE`, `DRIVING_LICENSE`,
`OTHER`), nombre, expedido el (opcional), caduca el (opcional: sin fecha = no caduca), notas, justificante opcional,
quién lo registró, `replaced_by_id` (renovado por otro) y `notice_stage` (0 ninguno, 1 aviso a 30 días, 2 a 7 días,
3 caducado).

Estado (calculado, solo de los no sustituidos): `EXPIRED` si hoy > caduca el; `EXPIRING` si faltan 30 días o menos;
`VALID`; `NO_EXPIRY`.

## Permisos
- Administración y responsables: ver, registrar, editar, renovar y borrar los de su gente (responsable con departamentos:
  solo los suyos). Inspección: ver todos.
- Cada persona: ver los suyos y su justificante. No los registra ella (los valida la empresa).

## Avisos
Tarea diaria (08:30, zona de la empresa): por cada certificado vigente (no sustituido, persona activa) con fecha, si ha
alcanzado una etapa que aún no se avisó (30 días, 7 días, caducado) se envía **solo la más alta** y se guarda la etapa.
Aviso `CREDENTIAL_EXPIRING` a la persona y a quien la supervisa (texto con el nombre para estos). Cambiar la fecha
reinicia la etapa. Renovar (registrar uno nuevo que sustituye al anterior) deja el anterior sin avisos.

## API
`GET /credentials` (opcional `userId`), `POST /credentials` (multipart `data` + `file` opcional; `replaces` = renovar),
`PATCH /credentials/:id`, `DELETE /credentials/:id`, `GET /credentials/:id/file`.

## Web
Página «Formación y certificados» (`/credentials`) para todos: la plantilla ve los suyos; quien supervisa ve un resumen
(caducados, caducan pronto, al día), la lista filtrable por estado y persona, y puede registrar, renovar, editar y borrar.
Demo: unos cuantos certificados de ejemplo, alguno a punto de caducar y otro caducado.
