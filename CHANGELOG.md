# Cambios / Changelog

Formato basado en [Keep a Changelog](https://keepachangelog.com/es-ES/1.1.0/); versiones con [SemVer](https://semver.org/lang/es/).

## [Sin publicar] / [Unreleased]

### Al actualizar / When upgrading

- La primera noche tras actualizar se borran la posición y la dirección de los fichajes de más de 12 meses (el plazo por defecto). Las horas y la ubicación de trabajo se conservan. Si una empresa necesita guardarlas más tiempo, cambia el plazo en **Empresa → Privacidad y desconexión** antes de las 04:15. / The first night after upgrading, the position and address of clock events older than 12 months (the default period) are deleted. Times and the work location are kept. If a company needs them for longer, change the period in **Company → Privacy and disconnection** before 04:15.

### Añadido / Added

- **Plazo de conservación de la posición de los fichajes**: cada empresa fija cuántos meses guarda las coordenadas, la precisión y la dirección de cada fichaje (12 por defecto; 0 = sin límite). Una tarea diaria las borra y deja anotado cuándo; las horas, el tipo de tramo y la ubicación de trabajo se conservan los cuatro años del registro de jornada. El aviso de geolocalización y la política de privacidad indican el plazo. / **Clock-in position retention period**: each company sets how many months it keeps the coordinates, accuracy and address of each clock event (12 by default; 0 = no limit). A daily job deletes them and records when; times, segment type and work location are kept for the four years of the working time record. The geolocation notice and the privacy policy state the period.

## [1.2.1] - 2026-12-03

### Cambiado / Changed

- **Manuales de la 1.2** en español e inglés, con capturas nuevas: cambios de turno y disponibilidad, calendario en el móvil, lectura de tickets, formación y certificados, canal de denuncias y doble factor. / **1.2 user guides** in Spanish and English, with new screenshots: shift swaps and availability, phone calendar, receipt reading, training and certificates, whistleblowing channel and two-factor authentication.
- nginx 1.31 en la imagen web y dependencias al día. / nginx 1.31 in the web image and up-to-date dependencies.

### Corregido / Fixed

- Pruebas de navegador que fallaban los primeros días de cada mes. / Browser tests that failed in the first days of every month.

## [1.2.0] - 2026-12-02

Más seguro y más cómodo: doble factor, canal de denuncias, formación con caducidad, cambios de turno, calendario y lectura de tickets en el propio servidor. / Safer and easier: two-factor authentication, a whistleblowing channel, training expiry, shift swaps, a calendar feed and receipt reading on your own server.

### Al actualizar / When upgrading

- Las migraciones se aplican solas al arrancar la API. / Migrations run automatically when the API starts.
- Recomendado: define `MFA_ENCRYPTION_KEY` (`openssl rand -base64 48`) antes de que nadie active el doble factor o el canal de denuncias; así podrás cambiar `JWT_ACCESS_SECRET` sin perder esos datos. / Recommended: set `MFA_ENCRYPTION_KEY` (`openssl rand -base64 48`) before anyone turns on two-factor authentication or the whistleblowing channel, so you can rotate `JWT_ACCESS_SECRET` without losing that data.
- La imagen de la API trae Tesseract con español e inglés (unos 75 MB más). Si no quieres la lectura de tickets, pon `OCR_PROVIDER=mock`. / The API image now includes Tesseract with Spanish and English (about 75 MB more). If you don't want receipt reading, set `OCR_PROVIDER=mock`.
- Si tu proxy guarda registros de acceso, no registres las IP de `/api/v1/whistleblowing/`. / If your proxy keeps access logs, do not log IPs for `/api/v1/whistleblowing/`.

### Añadido / Added

- **Doble factor (TOTP)** con una app de códigos y 10 códigos de recuperación; la empresa puede exigirlo a administración y responsables, y administración puede quitárselo a quien pierda el móvil. / **Two-factor authentication (TOTP)** with an authenticator app and 10 recovery codes; companies can require it for admins and managers, and admins can remove it for someone who lost their phone. (#15)
- **Informes en inglés**: registro de jornada, informe detallado, gastos, registro de la plantilla, archivo para la gestoría y coste por obra salen en el idioma de la app de quien los pide. / **Reports in English**: time record, detailed record, expenses, all-staff record, payroll export and cost per site come out in the language of the requester's app. (#37)
- **Calendario iCal**: cada persona puede suscribirse desde el móvil, Google Calendar u Outlook a sus turnos publicados y sus ausencias con una dirección privada que puede regenerar o desactivar, y botones para añadirlo a Google Calendar, Outlook o Apple. / **iCal calendar**: everyone can subscribe from their phone, Google Calendar or Outlook to their published shifts and absences with a private address they can regenerate or turn off, with buttons to add it to Google Calendar, Outlook or Apple. (#17)
- **Formación y certificados con caducidad**: reconocimientos médicos, prevención de riesgos y carnés de cada persona, con justificante, renovación y avisos a 30 y 7 días y al caducar, para la persona y quien la supervisa; vista de quién está al día. / **Training and certificates with expiry**: medical check-ups, health and safety and licences for each person, with proof, renewal and reminders 30 and 7 days before and on expiry, to the person and their manager; an overview of who is up to date. (#35)
- **Cambio de turnos y disponibilidad**: cada persona puede ceder o intercambiar un turno con un compañero (él acepta y su responsable lo aprueba; el cuadrante se actualiza solo) y marcar los días u horas en que no puede trabajar, que el cuadrante muestra al planificar. / **Shift swaps and availability**: anyone can give away or swap a shift with a colleague (they accept, their manager approves and the rota updates itself) and mark the days or hours they can't work, which the rota shows while planning. (#36)
- **Canal de denuncias (Ley 2/2023)**: comunicaciones anónimas o identificadas con código de seguimiento, acuse en 7 días y respuesta en 3 meses con avisos, gestión solo por las personas responsables designadas, contenido cifrado, libro-registro y supresión a los 3 meses si no se inician actuaciones. / **Whistleblowing channel (Spanish Law 2/2023)**: anonymous or named reports with a tracking code, 7-day acknowledgement and 3-month response with reminders, handled only by the appointed managers, encrypted content, a register and deletion after 3 months if no action starts. (#34)
- **Lectura de tickets en el propio servidor (Tesseract)**: al fotografiar un ticket se proponen el importe, el IVA, la fecha, el comercio y el CIF; la foto no sale del servidor. / **On-server receipt reading (Tesseract)**: photographing a receipt suggests the amount, VAT, date, merchant and tax ID; the photo never leaves the server. (#16)

## [1.1.0] - 2026-11-29

Versión para todo el mundo: HR-Core, sus guías y su documentación, también en inglés. / A release for everyone: HR-Core, its guides and its documentation, now also in English.

### Añadido / Added

- **Guías de uso en inglés** para la plantilla, responsables y administración, con capturas de la app en inglés. El correo de bienvenida enlaza la guía en el idioma de cada persona. / **English user guides** for staff, managers and admins, with English screenshots. The welcome email links the guide in each person's language. (#12)
- **`APP_LANG`** (`es` o `en`): idioma de la app instalable (descripción y atajos) y de la web cuando el navegador pide uno que la app no tiene. El instalador lo pone según el idioma en que se ejecuta. / Language of the installable app (description and shortcuts) and of the web app when the browser asks for one it does not have. The installer sets it to the language it runs in. (#11)
- **Web de la documentación con buscador**, en español e inglés: <https://arcode-es.github.io/hr-core/>. / **Documentation website with search**, in Spanish and English. (#14)
- Notas de desarrollo y arquitectura en inglés (`docs/en/development.md`) y capturas del README con la interfaz en inglés. / Development and architecture notes in English and English UI screenshots in the README. (#13, #10)

### Cambiado / Changed

- nginx 1.29 en la imagen web y dependencias al día. / nginx 1.29 in the web image and up-to-date dependencies.

### Corregido / Fixed

- El manual en español ya no dice que la app lea sola los tickets (la lectura automática llega en la 1.2). / The Spanish guide no longer claims the app reads receipts automatically (that arrives in 1.2).
- Una prueba de avisos push que fallaba a veces en CI. / A push-notification test that sometimes failed in CI.

## [1.0.2] - 2026-11-23

### Corregido / Fixed

- Las imágenes se compilan en ejecutores nativos amd64 y arm64. La 1.0.1 no llegó a publicar la imagen de la API (la compilación ARM emulada se colgó): usa la 1.0.2. / Images are now built on native amd64 and arm64 runners. 1.0.1 never published its API image (the emulated ARM build hung): use 1.0.2.

## [1.0.1] - 2026-11-22

### Corregido / Fixed

- `/api/v1/health` muestra la versión real de la imagen en lugar de `0.1.0`. / `/api/v1/health` now reports the real image version instead of `0.1.0`.

## [1.0.0] - 2026-11-22

Primera versión publicada como código abierto (AGPL-3.0). / First open-source release (AGPL-3.0).

### Incluye / Includes

- **Fichaje / Time tracking:** entrada, pausas y salida desde el móvil con ubicación, código QR, quiosco en tableta con PIN o tarjeta, sin conexión, foto opcional, correcciones con aprobación y registro de cambios, nota de relevo entre turnos. / Clock in, breaks and clock out from the phone with location, QR code, shared tablet kiosk with PIN or card, offline mode, optional photo, approved corrections with an audit trail, shift handover notes.
- **Horarios / Scheduling:** cuadrante semanal y mensual, turnos rotativos, bolsa de horas. / Weekly and monthly rota, rotating shift patterns, hours bank.
- **Ausencias / Absences:** vacaciones, permisos y bajas con aprobación, calendario y festivos. / Holidays, leave and sick leave with approval, calendar and public holidays.
- **Gastos / Expenses:** foto del ticket, kilometraje, aprobación y liquidación. / Receipt photo, mileage, approval and settlement.
- **Documentos / Documents:** envío y firma en el móvil, reparto de nóminas desde un PDF, registro de jornada mensual. / Send and sign on the phone, split payslips from one PDF, monthly time record.
- **Gestión / Management:** validación de jornadas, alertas de jornada y descanso, coste por obra, informes en PDF, Excel y CSV, exportación para la gestoría. / Timesheet approval, working-time and rest alerts, cost per site, PDF/Excel/CSV reports, payroll export.
- **Empresa y privacidad / Company and privacy:** marca propia, departamentos, aviso de geolocalización, plazos de conservación, exportación y baja de datos personales. / Own branding, departments, geolocation notice, retention periods, personal data export and deletion.
- **Instalación / Installation:** imágenes para amd64 y arm64, instalador con acceso por dominio (HTTPS automático), Tailscale o local, correo por SMTP o Resend, copias diarias y actualizador. / amd64 and arm64 images, installer with domain (automatic HTTPS), Tailscale or local access, SMTP or Resend email, daily backups and updater.
- **Idiomas / Languages:** español e inglés. / Spanish and English.
