# Customize

[← Documentation](README.md) · [Español](../es/personalizar.md)

Almost everything is adjusted from the app itself, with the administrator account, under **Company**. The few
things that depend on the server are in the `.env` file in the HR-Core folder.

## From the app (Company)

| Section | What you can adjust |
|---|---|
| **Company details** | Name, tax ID, address |
| **Company branding** and **Logo** | Trading name, main color and logo, seen by all staff |
| **Working time and clocking** | Lateness tolerance, mandatory photo when clocking in, night hours, **require two-factor authentication** for admins and managers |
| **Working time alerts** | Alerts for missed clock-ins, long days, short breaks and the overtime cap |
| **Monthly timesheet** | Automatic sending of each month's record so each person can sign it |
| **Export for the payroll provider** | Monthly file with what the accounting firm (*gestoría*) needs for payroll |
| **Expenses** | Your own categories and price per kilometer |
| **Privacy and disconnection** | Retention periods for clock-in photos and positions, geolocation notice text and notification-free hours (right to disconnect) |
| **Working calendar and holidays** | Vacation days, annual and weekly hours |
| **Public holidays** | National, regional and local; the official ones can be imported |
| **Clock-in kiosks** | Shared tablets for clocking in with a PIN or card |

### Two-factor authentication

Everyone can turn on a second sign-in step in **Settings › Security**: a 6-digit code from an app such as Google
Authenticator, Microsoft Authenticator, 1Password or Aegis. When they turn it on they get 10 single-use **recovery
codes** in case they lose their phone. With **Require two-factor authentication** on, anyone with an admin or
manager role must set it up before they can keep using the company. If someone loses both their phone and their
codes, an admin can **remove two-factor authentication** from their profile in Team (they are notified by email).

Each person's secret is stored encrypted with a key derived from `JWT_ACCESS_SECRET`: if you change that secret,
anyone with two-factor authentication on will have to set it up again.

### Whistleblowing channel (Spanish Law 2/2023)

Companies with 50 or more people must have an **internal reporting system**. Turn it on in **Company › Whistleblowing
channel** and appoint the **channel managers**: only they read and handle reports (admins do not see them just for being
admins). The channel appears in everyone's menu and has a **public page** (`/canal/<company id>`) you can link from the
company website for people without an account.

- Reports can be **anonymous**; IP, browser and account are not stored. The reporter gets a **tracking code** to check
  the status, read replies and add information.
- The app tracks the deadlines: **acknowledgement within 7 days** and **response within 3 months**, extendable once by
  another 3 with a reason. It reminds the managers before they expire.
- Content and messages are stored **encrypted**, apart from the rest of the data, and the **register** records what was
  done with each report without its content.
- **Retention**: if no action has started after 3 months (it never went to "under investigation" or was not admitted),
  the content is deleted automatically and only the register entry remains. Nothing is kept for more than 10 years.

What the company must do and HR-Core does not: have its governing body appoint the person in charge of the system and
**notify the Independent Whistleblower Protection Authority** (or the regional one), approve the system's policy and
publish it. Check with your legal adviser. If your server keeps access logs (nginx, Caddy), do not log IPs for the
`/api/v1/whistleblowing/` routes so as not to break anonymity.

Also from the app: **Locations** (work sites with their radius on the map and their QR poster), **Team**
(people, profiles and departments) and **Schedule** (rosters and rotating shifts).

## From the server (`.env`)

Edit the file with `nano .env` in the HR-Core folder and apply the changes with:

```bash
docker compose up -d
```

> Running `./instalar/instalar.sh` again regenerates the `.env` (keeping the keys). For lasting changes to the
> name, email or legal details, the simplest way is to run the installer again with the new answers.

### App name

```
APP_NAME="Smith & Co Time Clock"
```

It appears in the title, in the app installed on phones and on screens. Maximum 40 characters: letters, numbers,
spaces and `. _ ' ( ) -`. People who already had the app installed will see the new name when they reinstall it.

### Language

```
APP_LANG=en
```

`es` (default) or `en`. It is the language of the app installed on phones (description and the "Clock in" and
"Add expense" shortcuts) and of the web app when someone's browser asks for a language HR-Core does not have.
Everyone can choose their language in **Settings**. The installer sets it to the language you run it in.

### Legal details

They appear in the legal notice and the privacy policy (linked from the sign-in screen):

```
LEGAL_NAME="Smith & Co Ltd"
LEGAL_TAX_ID=B12345678
LEGAL_ADDRESS="1 High Street, London"
LEGAL_EMAIL=privacy@yourcompany.com
LEGAL_PROVIDER="Whoever maintains the server, if it is not the company itself"
LEGAL_SUBPROCESSORS="Hetzner Online GmbH (hosting; Germany); Google (email)"
```

The base texts are in `apps/web/src/legal/texts.ts`. They are written for Spain (GDPR and Spanish law): **review
them with your adviser** and adapt them to your local law if you are outside Spain.

### Email

| Variable | What it is for |
|---|---|
| `EMAIL_DRIVER` | `smtp`, `resend` or `log` (no email: links are copied by hand) |
| `EMAIL_FROM` | Sender: `"Time Clock <no-reply@yourcompany.com>"` |
| `EMAIL_REPLY_TO` | Where replies go |
| `SMTP_HOST`, `SMTP_PORT` | Server and port: 587 (STARTTLS) or 465 (TLS) |
| `SMTP_USER`, `SMTP_PASSWORD` | Credentials |
| `RESEND_API_KEY` | [Resend](https://resend.com) key, if you use `resend` |

SMTP examples:

| Provider | Server | Port | Notes |
|---|---|---|---|
| Google Workspace / Gmail | `smtp.gmail.com` | 587 | Use an [app password](https://support.google.com/accounts/answer/185833) |
| Microsoft 365 | `smtp.office365.com` | 587 | Requires SMTP AUTH to be enabled on the mailbox |
| Your hosting | The one they give you | 587 or 465 | |

Email must be sent from a domain with **SPF and DKIM** configured, or it will end up in spam.

### Other options

| Variable | Default | What it is for |
|---|---|---|
| `JOBS_TIMEZONE` | `Europe/Madrid` | Time zone for scheduled tasks (alerts, monthly records) |
| `BACKUP_HOUR`, `BACKUP_KEEP_DAYS`, `BACKUP_DIR` | `02`, `14`, `/var/backups/hr-core` | Daily backups |
| `GEOCODER_URL` | OpenStreetMap Nominatim | Service that turns coordinates into addresses |
| `VITE_MAP_TILES_URL` | OpenStreetMap | Maps (only when you build the web app yourself) |
| `STORAGE_DRIVER` | `local` | `s3` to store photos and documents on S3, Cloudflare R2 or MinIO |
| `HR_CORE_VERSION` | `latest` | Image version |

The full, commented list is in [`.env.example`](../../.env.example).

## Changing the code

HR-Core is free software (AGPL-3.0): you can adapt it. To build your own images:

```bash
docker compose build
docker compose up -d
```

If you offer a modified HR-Core to other people over a network, the license requires you to publish your modified
code. Read [CONTRIBUTING.md](../../CONTRIBUTING.md) if you want to propose your changes to the project.
