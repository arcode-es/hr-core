# Calendario iCal de turnos y ausencias (#17)

## Qué
Cada persona puede activar en Ajustes una URL privada (`.ics`) para suscribirse desde el móvil, Google Calendar u
Outlook a sus turnos publicados y sus ausencias.

## Decisiones
- **URL firmada, sin secreto guardado**: `API_PUBLIC_URL/api/v1/calendar/<userId>/<firma>.ics`. La firma es un
  HMAC-SHA256 (clave derivada con HKDF de `MFA_ENCRYPTION_KEY` o `JWT_ACCESS_SECRET`, info `calendar-feed`) de
  `userId:versión`. La base solo guarda `calendar_feed_version` y `calendar_feed_enabled`. Así la URL se puede volver a
  ver cuando se quiera y, al regenerarla o desactivarla, la versión sube y las anteriores dejan de valer.
- **Contenido** (ventana: 90 días atrás, 365 adelante):
  - Turnos **publicados** de las empresas donde la persona es miembro activo (y los del espacio personal), con la
    empresa, la ubicación, la pausa y las notas. Los borradores nunca salen.
  - Ausencias **aprobadas** (evento de día completo) y **pendientes** (`STATUS:TENTATIVE`, «pendiente» en el título).
    Las rechazadas y canceladas no salen.
- Textos en el idioma de la cuenta (es/en). Horas en UTC (`…Z`): cada calendario las muestra en su zona.
- Cuenta desactivada, feed desactivado, firma o versión incorrectas → 404 (no se distingue el motivo).
- En la demo no se puede activar (las rutas que escriben ya están bloqueadas en modo solo lectura).
- Rutas: `GET /me/calendar` → `{ url | null }`; `POST /me/calendar` → activa o regenera; `DELETE /me/calendar` →
  desactiva. Público: `GET /calendar/:userId/:file` con límite de peticiones.
- Si cambia el secreto de la instalación, las URL dejan de valer (se documenta).
