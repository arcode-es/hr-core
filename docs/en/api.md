# Public API

[← Documentation](README.md) · [Español](../es/api.md)

With the API, other tools (your ERP, your payroll provider, your own scripts) read and write HR-Core data without
opening the app: export the month's time records, onboard staff, approve time off, publish the rota…

## Create a key

In the app, **Company → API → Create a key** (admins only). Choose:

- **Name**: to recognise it (for example "ERP" or "Payroll provider").
- **Access**: **read only** or **full** (also create, change and approve).
- **Expiry**: never, 30, 90 or 365 days.

The key (`hrc_…`) is shown **only once**: copy it and keep it like a password. If it is lost or leaked, revoke it
and create a new one.

Each key:

- Belongs to **one company**: it only sees and changes that company's data (no `X-Workspace` header needed).
- Acts **as an admin, on behalf of whoever created it**: what it does is recorded under their name. It stops working
  if that person is no longer an active admin, if it is revoked or if it expires.
- Cannot be used for the personal account, two-factor authentication, privacy, the kiosk, the whistleblowing
  channel or to create other keys. Nor to clock in or sign on anyone's behalf.

A company can have up to 20 active keys.

## Use it

```bash
curl -H "Authorization: Bearer hrc_XXXXXXXX_..." https://your-server/api/v1/members
```

Some examples:

| To | Request |
|---|---|
| Staff list | `GET /api/v1/members` |
| Workdays in a period | `GET /api/v1/time/team?from=2026-12-01&to=2026-12-31` |
| Pending time off | `GET /api/v1/absences/pending` |
| Payroll provider file | `GET /api/v1/reports/payroll-export?month=2026-12` |
| Invite someone | `POST /api/v1/invitations` with `{"email": "...", "role": "EMPLOYEE"}` |

Every route, with its parameters and bodies, is in the **OpenAPI** document:

- On your server: `https://your-server/api/v1/openapi.json`.
- On this site: [openapi.json](openapi.json).

Open it with any compatible tool (Swagger Editor, Postman, Bruno, Insomnia…) to try the routes or generate a
client. For now it describes what each route accepts; responses do not have a schema yet.

## Limits and errors

- **120 requests per minute per key** (all routes together). Change it with `API_KEY_RATE_LIMIT_PER_MINUTE` in
  `.env`. Above that, `429`.
- `401` with `"code": "API_KEY_INVALID"`: the key is mistyped, revoked, expired or belongs to someone who is no
  longer an admin (deliberately not told apart).
- `403` with `API_KEY_FORBIDDEN_ROUTE`: that route is not part of the API. With `API_KEY_READ_ONLY`: the key is
  read only.
- `400` with `VALIDATION` and an `issues` list: invalid data.

**Company → API** shows each key and when it was last used.

## For developers

A controller joins the API with `@ApiKeyAllowed()`; one of its routes is excluded with `@NoApiKey()`. The OpenAPI
document is generated from the routes and their zod schemas (`ZodPipe`). If you change routes, regenerate this
site's copy:

```bash
pnpm --filter @hr/api cli openapi
```
