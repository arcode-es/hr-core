# HR-Core · development and architecture

[← Documentation](README.md) · [Español](../es/desarrollo.md)

A self-hosted platform for **geolocated time tracking, rotas, expenses and document management with e-signatures**,
built for field work: fast, reliable without signal (*offline-first*) and usable both in **personal mode** (a worker's
own record) and **company mode** (teams managed by supervisors).

## Layout

```
hr-core/
├── docker-compose.yml        Postgres+PostGIS, MinIO, API, web app and backups
├── .env.example              All configuration (copy to .env)
├── infra/postgres/init.sql   Extensions created with the volume
├── infra/backup/             Daily backups and restore
├── .github/workflows/        CI on every change and image publishing on each release
├── apps/e2e/                 Browser journeys (Playwright)
├── docs/manuales/            PDF user guides per role and how to regenerate them
├── packages/
│   └── shared/               Enums and types shared by the API and the web app
└── apps/
    ├── api/                  NestJS + Prisma
    │   ├── prisma/
    │   │   ├── schema.prisma
    │   │   └── migrations/   Versioned SQL (including PostGIS and triggers)
    │   └── src/
    │       ├── config/       Environment validation
    │       ├── prisma/       Data access
    │       ├── auth/         JWT session, workspace guard and roles
    │       ├── account/      User profile and workspaces
    │       ├── organizations/ Companies, members and invitations
    │       ├── locations/    Locations and geofence evaluation
    │       ├── reports/      Monthly reports as PDF, Excel and CSV
    │       ├── shifts/       Rotas: shifts, publishing and copying between weeks
    │       ├── documents/    Sending, tracking and signatures stamped into the PDF
    │       ├── expenses/     Expenses, approval and settlement
    │       ├── notifications/ In-app notifications and Web Push
    │       ├── mail/         Email (SMTP, Resend or log) and templates
    │       ├── deployment/   Installation mode (demo, client, open) and base path
    │       ├── demo/         Demo company and its nightly reset
    │       ├── install/      Creating the company on a client's server (cli.ts)
    │       ├── jobs/         Scheduled jobs, each run exactly once
    │       ├── privacy/      Location notice, data export, account deletion, photo and position retention
    │       ├── absences/     Public holidays (official import) and leave with approval
    │       ├── dashboard/    Pending-items dashboard
    │       ├── ocr/          Receipt reading: interface and default provider
    │       ├── time/         Clock-in engine (workday state machine)
    │       ├── storage/      Private files: S3 or disk, with signed links
    │       ├── geo/          Addresses (Nominatim) with cache and rate limit
    │       └── health/       Status and official server time
    └── web/                  React + Vite + Tailwind (PWA)
        └── src/
            ├── ui/           Design system (base components)
            ├── app/          Navigation and workspace switcher
            ├── pages/        Screens
            ├── stores/       Session, theme and notifications
            ├── i18n/         Spanish and English
            └── lib/          API client
```

## Getting started

Requirements: Node 22+, pnpm 10+, Docker.

```bash
cp .env.example .env
pnpm install
pnpm infra:up        # Postgres+PostGIS (files go to disk: STORAGE_DRIVER=local)
pnpm db:deploy       # apply migrations
pnpm dev             # API on :3000, web app on :5173
# To try the installable app and offline mode (service worker):
pnpm --filter @hr/web build && pnpm --filter @hr/web preview   # web app on :4173
```

Everything in containers: `pnpm docker:up` (ports bound to 127.0.0.1 only; the API applies migrations on start-up).

| Service | URL |
|---|---|
| Web app | http://localhost:5173 |
| API | http://localhost:3000/api/v1/health |
| MinIO console | http://localhost:9001 |

## Tests

```bash
pnpm typecheck
pnpm test            # API: unit and integration tests against the local database
# Optional: also test the S3 driver against MinIO or an emulator
S3_TEST_ENDPOINT=http://localhost:9000 pnpm test

# End-to-end browser journeys (apps/e2e), against the built app
pnpm build && pnpm db:deploy
pnpm e2e             # starts the API and web app if they are not running
```

The journeys cover the demo published under `/HR-core` (with the production security policy), sign-in and session,
password recovery and email invitations, company and invitations, clock-in with GPS and photo, manual workdays and
approval, locations, rotas and hours bank, leave and public holidays, privacy, location QR codes, mandatory photo,
kiosk with PIN, working-time alerts, bulk import, departments, payslip distribution, monthly record, email
notifications, accountant export, cost per site, client branding, rotating shifts, expenses and settlement, documents
and signatures, offline mode, reports, notifications and a WCAG 2 A/AA accessibility audit. They do not need internet
access. They need Chromium and Playwright installed.

## Architecture decisions

- **Session.** 15-minute JWT access token kept in memory only; rotating refresh token in an `httpOnly` cookie scoped
  to `/api/v1/auth`. Reusing an already-rotated token revokes its whole chain.
- **Active workspace.** The client sends `X-Workspace` (`personal` or the organisation id). The API checks membership
  on every request, so deactivating a member cuts their access immediately.
- **Themes.** Components only use semantic tokens (`bg-surface`, `text-fg-muted`…) defined in
  `apps/web/src/index.css`; light, dark and "Sun" (high contrast for outdoors) all come from the same place.
- **One account, several workspaces.** `users` has no `organization_id`: the `memberships` table links user and
  organisation with a role (`ADMIN`, `MANAGER`, `EMPLOYEE`, `INSPECTOR`). The personal workspace is the rows with a
  null `organization_id`. The platform administrator is `users.is_superadmin`.
- **Workday = segments.** Each `time_entries` row is a segment (`WORK`, `BREAK`, `TRAVEL`); segments of one workday
  share a `workday_id`. Only one open segment is allowed per user and workspace.
- **Official server time.** `start_time`/`end_time` are set by the server; the device time is stored separately
  (`client_*_time`) to detect drift. Offline events carry a `client_uuid` so they sync without duplicates.
- **Nothing is deleted.** A trigger prevents deleting clock-ins and modifying or deleting `time_entry_audits`.
  Correcting a workday voids its segments (`voided_at`) and creates new ones with `MANUAL` origin; each step leaves an
  audit row with author, old and new values, reason and IP.
- **Approval.** In a company, what an employee declares or corrects stays `PENDING` and does not replace the original
  workday until a supervisor approves it. Nobody approves their own records. In the personal workspace and for
  supervisors it applies immediately.
- **Geofences in PostGIS.** `locations.geom` (geography) is derived by trigger from latitude/longitude and has a GiST
  index. When evaluating a position, GPS inaccuracy counts in the worker's favour, capped at 50 m.
- **Maps with no API cost.** OpenStreetMap tiles and Nominatim addresses, both configurable (`VITE_MAP_TILES_URL`,
  `GEOCODER_URL`). The public OSM servers have usage limits: for production with real traffic, use a tile provider or
  your own instance.
- **Private files.** The database stores the object key, not a URL; files are only read through signed links that
  expire. `STORAGE_DRIVER` chooses between S3 (MinIO, AWS, R2) and local disk.
- **Rotas.** A shift starts as a draft and the employee only sees it once published. Copying a week keeps the local
  time across daylight-saving changes. With an assigned shift, the geofence used when clocking in is that shift's
  location, not the nearest one.
- **Public holidays and leave.** National and regional holidays are imported from Nager.Date (a public service) for
  the company's region; local ones are added by hand and can apply to a single location (another town). Holidays are
  counted in working or calendar days depending on the company, and each person can have their own allowance; sick
  leave in calendar days. What an employee requests stays pending; what a supervisor records is approved. On approval,
  published shifts on those days are flagged and can be removed. In the hours bank, a shift on a holiday or approved
  leave does not count as planned (on leave they are justified hours), and the monthly report notes each day and
  compares it with the collective agreement's annual hours.
- **Hours banks.** Each workday is assigned to the local day it starts on. Hours worked up to the plan are regular and
  the rest overtime; night hours are those worked in the configured window (22:00–06:00 by default). Only approved
  workdays and published shifts count; with no shift in the period, everything is regular.
- **Expenses.** An employee's expense starts pending; nobody approves their own. Once approved or paid it can no longer
  be edited. Mileage is calculated by the server at the company rate (`mileageRatePerKm`, €0.26/km by default). The
  photo is compressed on the phone to under 1 MB.
- **On-server receipt OCR.** `OCR_PROVIDER=tesseract` (default) runs `tesseract` without a shell, with the photo on
  stdin, in Spanish and English, one at a time and with a 30 s limit; `receipt-parser.ts` extracts the total, VAT, date,
  merchant and tax ID from the text and leaves anything unclear as null. If Tesseract is missing, busy or fails, nothing
  is proposed and the person fills in the expense. The photo never leaves the server. Another provider: implement
  `OcrProvider` and register it in `ocr.module.ts`.
- **Documents and signatures.** The file is stored once and one row is created per recipient. The signed PDF keeps the
  original intact, adds a signature line at the foot of every page and a final certificate page with the signature,
  name, ID number, date, IP, browser and the SHA-256 of the original; before signing, the stored file is checked
  against that hash. It is a simple electronic signature with evidence, not a qualified-certificate signature. The
  viewer receives the file through the API with the user's session, so storage never needs to be exposed to the
  browser.
- **Offline.** New clock-ins and expenses go into an IndexedDB queue (`apps/web/src/lib/outbox.ts`) and are sent in
  order when the network returns, when the app reopens or every 20 s. Each action carries a unique id and the server
  applies it exactly once (`clock_events`, `expenses.client_uuid`). An offline clock-in keeps its real time, bounded by
  the server, and is flagged as such. The service worker caches the app so it opens without a network; Background Sync
  is not used because it does not exist on iOS.
- **Reports.** Generated on demand, in the language of the requester's app (`?lang=es|en`; otherwise their account's
  language) and in the company's time zone; they only include approved workdays. In English, CSV uses "," and a decimal
  point. CSV neutralises cells that would start a formula.
- **Whistleblowing channel.** Separate `whistleblowing_*` tables; content and messages encrypted with `SecretBox` (HKDF
  key with purpose `whistleblowing`); the tracking code (100 bits) is stored only as SHA-256 and travels in a POST body,
  never in the URL. Reporter routes are public and do not use the session. Only `memberships.whistleblowing_manager`
  grants access. Daily jobs `canal-plazos` (reminders) and `canal-conservacion` (art. 32 deletion).
- **Shift swaps and availability.** `shift_swaps` stores the proposal (give away or exchange) and how the shifts were
  when proposed; on accept and approve a transaction checks they are unchanged, in the future and that nobody ends up
  with two overlapping shifts, and the shifts change owner with conditional updates. If anything changed, the swap
  becomes `VOIDED`. `unavailability` stores whole days or time slots (local time), shown on the rota and flagged by the
  shift form.
- **Training and certificates.** `credentials` table: kind, name, optional issue and expiry dates, proof in private
  storage. Renewing creates a new one and marks the previous one with `replaced_by_id` (it stops counting and sending
  reminders). The daily `caducidades` job (08:30) sends, for each current certificate of an active person, only the
  highest stage not yet sent (30 days, 7 days, expired) and stores it in `notice_stage`; changing the date resets it.
- **iCal calendar.** Each person can turn on, in Settings, a private URL `…/api/v1/calendar/<id>/<signature>.ics` with
  their published shifts and their absences (approved and pending) from 90 days back to a year ahead. The signature is an
  HMAC of `id:version` with a key derived from `MFA_ENCRYPTION_KEY` or `JWT_ACCESS_SECRET`: no secret is stored, and
  regenerating or turning it off bumps the version and voids earlier URLs. Only companies where the person is still
  active are included.
- **Installation types.** `DEPLOY_MODE=demo` is the public demo (no sign-up or email, one-click access, reset every
  night); `client` is a client's server (one company, sign-up by invitation only); `open` is open sign-up with email
  verification. See [advanced.md](advanced.md).
- **A demo that resets.** Clock-ins cannot be deleted because of the trigger. The only exception is the company flagged
  as demo (`organizations.is_demo`), and only inside a transaction that sets `hr.demo_purge`: real companies stay just
  as protected.
- **Scheduled jobs.** A built-in scheduler (`apps/api/src/jobs`) checks every minute what is due. Before running a
  job it claims its turn in `job_runs`, which is unique: with several API instances, each job runs once.
- **Account security.** After 5 failed attempts in a row the account is locked for 15 minutes (not in the demo, so
  nobody can lock the test accounts). Open sessions are listed in Settings and can be closed.
- **Privacy by default.** The clock-in screen does not ask for location until the person has read their company's
  location notice (art. 90 of the Spanish data protection act, LOPDGDD); when they read it is stored. Each company sets
  how many months clock-in photos and the position (coordinates, accuracy and address) of each clock event are kept;
  two daily jobs delete them and record when (`photos_purged_at`, `position_purged_at`) without touching the time
  record: times, segment type, named location and whether it was inside the perimeter. It also sets its
  right-to-disconnect hours: during them notifications show in the app but push waits until they end,
  grouped together (art. 88 LOPDGDD). Everyone can download their data as a ZIP; in open installations they can delete
  their account, and if they worked for a company their time record is kept locked for the four years the law
  requires.
- **Email.** Sent through any SMTP server (`EMAIL_DRIVER=smtp`, TLS required except for a local relay) or Resend's
  HTTP API (`EMAIL_DRIVER=resend`) from a verified domain; in development and tests, `EMAIL_DRIVER=log` writes it to
  the log (and to `EMAIL_LOG_DIR`, from which the browser journeys read the links). Password recovery uses single-use
  links that expire in 60 min, stored as a hash; requesting one does not reveal whether the account exists, there is a
  one-minute wait between sends, and using it closes every session. A failing email never blocks the action that
  triggered it.
- **Clocking in is never blocked.** Outside the perimeter or without GPS, the event is recorded and flagged. The photo
  is stamped on the device (date, local and UTC time, coordinates) before upload, so it also works offline.
- **How presence is proven.** Each segment stores its method (`presence_method`): GPS, the location poster's QR code,
  the kiosk or none. The QR code opens `…/clock?l=<location>&k=<code>`; the code is random, can be regenerated (the old
  poster stops working) and counts as presence even without GPS. If the position falls inside a known location, its
  address is used and Nominatim is not queried.
- **Mandatory photo and punctuality.** With `requirePhotoOnClock`, starting and ending require a photo; whoever cannot
  take one still clocks in and the segment is flagged "no photo" (`photo_missing`). When starting with a shift, the
  delay is stored (`late_minutes`) if it exceeds the company's tolerance (`lateToleranceMinutes`).
- **Kiosk.** A shared tablet is paired with a single-use code (15 min) and gets its own revocable token, stored as a
  hash. Each person chooses their PIN (4–6 digits, argon2) in the app; after 5 failures it locks for 15 min.
  Identification on the tablet is a JWT signed with a secret different from the session's, valid only for clocking in
  on that tablet; if the network drops after identification, the clock-in waits in the tablet's own queue and keeps its
  time. The personal card (PDF with QR) only replaces searching for the name: the PIN is always required.
- **Working-time alerts.** Every 5 minutes the system checks missed clock-ins (notifying the person and, after twice
  the time, their supervisor), workdays open longer than `maxOpenHours` and rest periods under 12 h between workdays
  (art. 34.3 of the Spanish Workers' Statute); daily, days with more than 9 regular hours and yearly overtime at 70 %
  and 100 % of `overtimeYearLimit` (80 h, art. 35.2). There is one alert per person, type and day, which the supervisor
  marks as resolved. Only companies with recent activity are checked.
- **Departments and scope.** A supervisor with assigned departments only sees and manages their people (and
  themselves): clock-ins, approvals, rota, expenses, leave, alerts, reports, team and dashboard. Without departments,
  or with an admin or inspector role, they see the whole company. `ScopeService.visibleUserIds()` decides it;
  "to approve" notifications go to admins, to supervisors without departments and to those of the person's
  department.
- **Bulk import and invitations.** The template (XLSX, or CSV with ";" or ",") is recognised by its column names in
  Spanish or English; the preview flags errors row by row (email, Spanish ID number with check letter, role, hours,
  duplicates, already in the company) without creating anything. The data (job title, department, hours, ID) travel
  with the invitation and apply when it is accepted. Each company can send `INVITES_PER_DAY` invitations in 24 h;
  resending creates a new link (the old one stops working) and cannot be repeated within a minute.
- **Payslips in a single PDF.** The text of each page is read (pdfjs-dist 3.11, the last version that loads with
  `require`) looking for Spanish ID numbers with a valid check letter, so they are not confused with bank or social
  security numbers. The proposal is reviewed (pages without an owner are not sent) and each person receives a PDF with
  only their pages, built with pdf-lib. The uploaded PDF is deleted on sending or after 24 h.
- **Monthly record and deadlines.** On the day chosen by the company, everyone who worked the previous month receives
  their time record to sign (art. 35.5 of the Workers' Statute), with 7 days to do it; a unique index prevents sending
  the same month twice. Any document can have a deadline: a reminder is sent 3 days before, on the day and, once
  overdue, every 3 days (3 times at most).
- **Notification emails.** Everyone chooses which notifications also reach them by email (documents, replies, items to
  approve, schedule, alerts) and whether to get the daily summary of pending items at 08:00 (supervisors only). During
  right-to-disconnect hours the email is held and goes out with the push when they end. The demo never sends email.
- **Session across tabs.** If two requests refresh the session with the same token at once (another tab, or a
  navigation that cuts the response), within the next 15 s another token from the same chain is issued instead of
  closing the session. After that window, reusing a rotated token revokes the whole chain; signing out closes the
  device's whole chain.
- **Accountant export and cost per site.** The monthly file for the accountant (Excel, or CSV with ";") has one row
  per person; the company chooses which columns it includes and in which order (`payrollColumns`). Only approved items
  count: workdays, leave and approved or paid expenses. Cost per site multiplies each location's approved hours by each
  person's hourly cost (`memberships.hourly_cost`, visible to admins only) with the overtime surcharge
  (`overtimeSurchargePct`) in proportion to their month's overtime, and adds the expenses charged to that location.
  People without an hourly cost are flagged, never estimated.
- **Client branding.** Each company can set its trading name, logo (PNG or JPEG; an SVG could carry code) and colour.
  The web app derives the accent shades and darkens or lightens them until white text on the accent and the accent on
  its soft background meet AA contrast (4.5:1), in light and dark; the "Sun" theme does not change. The logo and name
  appear in the app header and in PDFs. The product name for each installation is set at start-up with `APP_NAME`
  (the web app reads it from `config.js`, generated by the container), without rebuilding.
- **Rotating shifts.** A pattern is a cycle of up to 28 days, each with a shift (local time, break and location) or a
  day off. When applied to several people, each can be offset by a few days; shifts are created as drafts at the
  correct local time across daylight-saving changes (a night shift ends the next day), skipping public holidays,
  approved leave and days that already had a shift.

## Development phases

| # | Phase | Status |
|---|---|---|
| 1 | Foundations: monorepo, Docker, data model and migrations | Done |
| 2 | Design system, authentication and workspace switcher | Done |
| 3 | Locations and geofences with a map | Done |
| 4 | Clock-in engine: timer, breaks, GPS and photo | Done |
| 5 | Manual clock-in, approval and audit | Done |
| 6 | Rotas and hours banks | Done |
| 7 | Expenses and receipts | Done |
| 8 | Documents and digital signature | Done |
| 9 | Offline mode and exportable reports | Done |
| 10 | Notifications, supervisor dashboard and wrap-up | Done |
| 11 | Production, demo and security | Done |
| 12 | Privacy and legal | Done |
| 13 | Public holidays, leave and hours bank | Done |
| 14 | Extended clock-in: alerts, kiosk, QR, mandatory photo, punctuality | Done |
| 15 | People, documents and email: bulk import, payslips, monthly signature, departments | Done |
| 16 | Management and branding: accountant export, cost per site, client branding, rotating shifts | Done |
| 17 | Demo wrap-up | Done |
| 18 | Redesign, shift handover note and open-source release | Done |

Installation: [documentation](README.md). Advanced deployment options: [advanced.md](advanced.md). What comes next:
[roadmap](../../ROADMAP.md).

## Still open

What falls outside these phases and is worth tackling before or shortly after going to production:

- **Testing on real devices.** Camera, QR scanner, touch signature, tablet kiosk, installation and push have been
  tested in a desktop browser emulating a phone.
- **Two-factor authentication for admins.** Today accounts are protected by lockout after failed attempts and
  revocable sessions; a second factor (TOTP) is planned for 1.2.
- **Legal texts.** They are a starting point: have them reviewed by your legal adviser and fill in `LEGAL_*` on each
  installation.
