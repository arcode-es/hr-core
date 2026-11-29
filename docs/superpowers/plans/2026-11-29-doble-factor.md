# Doble factor (TOTP) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Segundo factor con app de códigos (TOTP) al entrar, opcional para todos y exigible por la empresa a administración y responsables, con códigos de recuperación y reinicio por administración.

**Architecture:** TOTP propio (RFC 6238) sobre `node:crypto` en `apps/api/src/auth/mfa/`. El login, si la persona tiene doble factor, devuelve un desafío (JWT de 5 min) en lugar de la sesión; un segundo paso lo canjea. La exigencia por empresa la aplica `WorkspaceGuard`. La web añade el paso del código, la sección de Ajustes, la pantalla obligatoria, el interruptor de Empresa y el botón de reinicio en la ficha del miembro.

**Tech Stack:** NestJS + Prisma (PostgreSQL), zod en `@hr/shared`, React + TanStack Query, i18next, Jest (API), Playwright (e2e). `qrcode` (ya instalado) para el QR en SVG.

**Spec:** `docs/superpowers/specs/2026-11-29-doble-factor-design.md`

## Global Constraints

- Sin dependencias nuevas.
- TOTP: HMAC-SHA1, paso de 30 s, 6 cifras, ventana ±1 paso; un paso ya usado no vale otra vez.
- Secreto: 20 bytes aleatorios, base32 en el URI; en base de datos cifrado AES-256-GCM con clave = HKDF-SHA256(`JWT_ACCESS_SECRET`, salt `hr-core`, info `totp-secret`, 32 bytes).
- Desafío de login: JWT firmado con `${JWT_ACCESS_SECRET}:mfa-challenge`, `expiresIn: '5m'`, claims `{ sub, mfa: true }`.
- 10 códigos de recuperación de un solo uso, formato `xxxxx-xxxxx` (base32 en minúsculas), guardados con argon2.
- Emisor en el URI: `APP_NAME` del servidor si existe, si no `HR-Core`; etiqueta: el correo.
- Ajuste de empresa `requireMfaForManagers` (booleano, por defecto `false`) en `organizations.settings`.
- Códigos de error nuevos: `MFA_REQUIRED`, `MFA_INVALID`, `MFA_SETUP_REQUIRED`, `MFA_ALREADY_ENABLED`, `MFA_NOT_ENABLED`.
- En la demo, activar devuelve `DEMO_READ_ONLY` (`Deployment.assertNotDemo()`). El quiosco no cambia.
- Todo texto visible en `apps/web/src/i18n/es.ts` y `en.ts`; documentación en `docs/es/personalizar.md` y `docs/en/customize.md`.

## Review Focus

1. **Reloj del servidor desfasado unos segundos:** un código del paso anterior o siguiente debe aceptarse (ventana ±1) — prueba en Task 1.
2. **El mismo código enviado dos veces (doble clic, reenvío):** el segundo debe rechazarse con `MFA_INVALID` — prueba en Task 4.
3. **Fallos repetidos de código tras una contraseña correcta:** deben sumar al bloqueo de la cuenta igual que las contraseñas (salvo en la demo) — prueba en Task 4.
4. **Persona con varias empresas, solo una exige doble factor:** solo esa empresa le pide configurarlo; en las demás entra normal — prueba en Task 5.
5. **Código de recuperación con espacios o en mayúsculas:** debe aceptarse normalizado y solo una vez — prueba en Task 4.

---

### Task 1: Núcleo TOTP y cifrado del secreto

**Files:**
- Create: `apps/api/src/auth/mfa/totp.ts`, `apps/api/src/auth/mfa/secret-box.ts`
- Test: `apps/api/src/auth/mfa/totp.spec.ts`

**Interfaces:**
- Produces (`totp.ts`): `base32Encode(buf: Buffer): string`, `base32Decode(s: string): Buffer`, `newTotpSecret(): string` (base32 de 20 bytes), `totpCode(secret: string, step: number, digits?: number): string`, `currentStep(now?: number): number` (`Math.floor(now/1000/30)`), `verifyTotp(secret: string, code: string, opts: { now?: number; lastStep?: number | null }): number | null` (devuelve el paso aceptado o `null`), `otpauthUri(p: { issuer: string; account: string; secret: string }): string`, `newRecoveryCodes(): string[]`, `normalizeRecoveryCode(input: string): string`.
- Produces (`secret-box.ts`): `class SecretBox { constructor(masterSecret: string); seal(plain: string): string; open(sealed: string): string }` (formato `v1.<iv>.<tag>.<cipher>` en base64url).

- [ ] **Step 1: Tests que fallan**

```ts
const RFC = base32Encode(Buffer.from('12345678901234567890'));
it('coincide con los vectores de la RFC 6238 (SHA1)', () => {
  expect(totpCode(RFC, Math.floor(59 / 30), 8)).toBe('94287082');
  expect(totpCode(RFC, Math.floor(1111111109 / 30), 8)).toBe('07081804');
  expect(totpCode(RFC, Math.floor(1234567890 / 30), 8)).toBe('89005924');
  expect(totpCode(RFC, Math.floor(2000000000 / 30))).toBe('279037');
});
it('acepta ±1 paso y rechaza ±2 y los pasos ya usados', () => {
  const now = 1_800_000_000_000, s = currentStep(now);
  expect(verifyTotp(RFC, totpCode(RFC, s - 1), { now })).toBe(s - 1);
  expect(verifyTotp(RFC, totpCode(RFC, s + 1), { now })).toBe(s + 1);
  expect(verifyTotp(RFC, totpCode(RFC, s - 2), { now })).toBeNull();
  expect(verifyTotp(RFC, totpCode(RFC, s), { now, lastStep: s })).toBeNull();
  expect(verifyTotp(RFC, '12 34 56', { now })).toBeNull(); // formato inválido no lanza
});
it('base32 ida y vuelta, URI y códigos de recuperación', () => {
  expect(base32Decode(base32Encode(Buffer.from('hola mundo')))).toEqual(Buffer.from('hola mundo'));
  expect(otpauthUri({ issuer: 'Talleres López', account: 'ana@x.es', secret: 'ABC' }))
    .toBe('otpauth://totp/Talleres%20L%C3%B3pez:ana%40x.es?secret=ABC&issuer=Talleres%20L%C3%B3pez&algorithm=SHA1&digits=6&period=30');
  const codes = newRecoveryCodes();
  expect(codes).toHaveLength(10);
  expect(new Set(codes).size).toBe(10);
  codes.forEach((c) => expect(c).toMatch(/^[a-z2-7]{5}-[a-z2-7]{5}$/));
  expect(normalizeRecoveryCode(' ABCDE-fghij ')).toBe('abcde-fghij');
});
it('cifra el secreto y detecta manipulaciones', () => {
  const box = new SecretBox('x'.repeat(40));
  const sealed = box.seal('SECRETO');
  expect(sealed).not.toContain('SECRETO');
  expect(box.open(sealed)).toBe('SECRETO');
  expect(() => box.open(sealed.slice(0, -2) + 'AA')).toThrow();
  expect(() => new SecretBox('y'.repeat(40)).open(sealed)).toThrow();
});
```

- [ ] **Step 2:** `cd apps/api && npx jest src/auth/mfa/totp.spec.ts` → FAIL (módulos inexistentes).
- [ ] **Step 3:** Implementar. TOTP: contador de 8 bytes big-endian, HMAC-SHA1, truncamiento dinámico RFC 4226, `padStart(digits,'0')`; comparar con `timingSafeEqual`. `verifyTotp` solo acepta `/^\d{6}$/` tras quitar espacios. `SecretBox`: `hkdfSync('sha256', masterSecret, 'hr-core', 'totp-secret', 32)`, AES-256-GCM, IV de 12 bytes.
- [ ] **Step 4:** Mismo comando → PASS.
- [ ] **Step 5:** Commit `feat(api): núcleo TOTP (RFC 6238) y cifrado del secreto`.

### Task 2: Datos y contratos compartidos

**Files:**
- Modify: `apps/api/prisma/schema.prisma` (model `User`)
- Create: `apps/api/prisma/migrations/20261129120000_doble_factor/migration.sql`
- Modify: `packages/shared/src/schemas.ts` (`organizationSettingsSchema`, `UserProfile`, `AuthResponse`, nuevos esquemas), defaults de ajustes de empresa (donde esté `DEFAULT_ORGANIZATION_SETTINGS`)
- Modify: `apps/api/src/account/*` (rellenar `mfaEnabled` en `/me`)

**Interfaces:**
- Produces (Prisma `User`): `totpSecret String? @map("totp_secret")` (sellado), `totpEnabledAt DateTime? @map("totp_enabled_at") @db.Timestamptz(3)`, `totpLastStep Int? @map("totp_last_step")`, `totpRecoveryHashes String[] @default([]) @map("totp_recovery_hashes")`.
- Produces (`@hr/shared`): `organizationSettingsSchema.requireMfaForManagers: z.boolean().optional()` (default `false` en los ajustes por defecto); `UserProfile.mfaEnabled: boolean`; `type AuthResponse = { accessToken: string; expiresIn: number; mfaSetupRequired?: boolean } | { mfaRequired: true; challenge: string }`; `mfaCodeSchema = z.object({ code: z.string().trim().min(6).max(20) })`; `mfaVerifySchema = mfaCodeSchema.extend({ challenge: z.string().min(20) })`; `interface MfaSetupDto { secret: string; uri: string; qrSvg: string }`; `interface MfaEnabledDto { recoveryCodes: string[] }`.

- [ ] **Step 1:** Test en `apps/api/src/account/` (o el spec de cuenta existente): `GET /api/v1/me` devuelve `user.mfaEnabled === false` para un usuario nuevo; `PATCH /api/v1/organization` con `requireMfaForManagers: true` y `GET` lo devuelve `true`.
- [ ] **Step 2:** Ejecutar → FAIL.
- [ ] **Step 3:** Esquema, migración SQL (`ALTER TABLE users ADD COLUMN …`), contratos y `mfaEnabled = !!totpEnabledAt`.
- [ ] **Step 4:** `pnpm --filter @hr/api exec prisma migrate deploy && npx jest <spec>` → PASS; `pnpm -r typecheck` sin errores.
- [ ] **Step 5:** Commit `feat: datos y contratos del doble factor`.

### Task 3: Activar y desactivar (MfaService)

**Files:**
- Create: `apps/api/src/auth/mfa/mfa.service.ts`, `apps/api/src/auth/mfa/mfa.controller.ts`
- Modify: `apps/api/src/auth/auth.module.ts`
- Test: `apps/api/src/auth/mfa/mfa.spec.ts`

**Interfaces:**
- Consumes: Task 1 (todo), Task 2 (campos y esquemas).
- Produces: `MfaService.setup(userId): Promise<MfaSetupDto>` (guarda el secreto sellado sin activar; si ya está activo → `MFA_ALREADY_ENABLED`), `MfaService.enable(userId, code): Promise<MfaEnabledDto>`, `MfaService.disable(userId, code): Promise<void>` (acepta TOTP o recuperación), `MfaService.check(userId, code): Promise<boolean>` (TOTP con `lastStep` o recuperación de un solo uso; actualiza `totpLastStep` / quita el hash usado), `MfaService.reset(userId): Promise<void>` (borra los cuatro campos).
- Rutas (todas con sesión, `@AllowReadOnly()` y `@AllowWithoutMfa()` de Task 5): `POST /auth/mfa/setup`, `POST /auth/mfa/enable` `{code}`, `POST /auth/mfa/disable` `{code}`.

- [ ] **Step 1:** Tests: setup devuelve `uri` que empieza por `otpauth://totp/` y `qrSvg` que empieza por `<svg`; enable con código erróneo → 400 `MFA_INVALID`; enable correcto → 10 códigos y `/me` `mfaEnabled: true`; setup otra vez → 409 `MFA_ALREADY_ENABLED`; disable con un código de recuperación → `mfaEnabled: false`; en `DEPLOY_MODE: 'demo'` setup → 403 `DEMO_READ_ONLY`.
- [ ] **Step 2:** FAIL.
- [ ] **Step 3:** Implementar; QR con `QRCode.toString(uri, { type: 'svg', margin: 1 })`; hashes con `argon2.hash`.
- [ ] **Step 4:** PASS.
- [ ] **Step 5:** Commit `feat(api): activar y desactivar el doble factor`.

### Task 4: Entrar con doble factor

**Files:**
- Modify: `apps/api/src/auth/auth.service.ts` (`login`), `apps/api/src/auth/auth.controller.ts` (nueva ruta y `respond`)
- Test: `apps/api/src/auth/mfa/mfa-login.spec.ts`

**Interfaces:**
- Consumes: `MfaService.check` (Task 3).
- Produces: `AuthService.login` devuelve `IssuedTokens | { mfaRequired: true; challenge: string }` cuando `totpEnabledAt` no es nulo (tras validar contraseña, bloqueo y `active`, sin emitir sesión ni poner `lastLoginAt`); `AuthService.verifyMfa(dto: { challenge; code }, meta): Promise<IssuedTokens>`; ruta `POST /auth/mfa/verify` pública con el mismo `Throttle` que el login.

- [ ] **Step 1:** Tests: sin doble factor el login sigue devolviendo `accessToken`; con doble factor devuelve `{ mfaRequired: true, challenge }` y ninguna cookie; verify con código correcto → `accessToken` y cookie; **el mismo código otra vez → 400 `MFA_INVALID`**; desafío caducado (firmar con `expiresIn: '-1s'`) → 401 `MFA_REQUIRED`; desafío de otro secreto → 401; código de recuperación `' ABCDE-FGHIJ '` (normalizado) funciona una vez y la segunda no; con `LOGIN_MAX_ATTEMPTS: '3'`, **3 códigos erróneos bloquean** → 403 `ACCOUNT_LOCKED`.
- [ ] **Step 2:** FAIL.
- [ ] **Step 3:** Implementar con `JwtService.signAsync/verifyAsync` y el secreto de Global Constraints; los fallos usan el mismo contador `failedLogins`/`lockedUntil` que el login (sin bloqueo en la demo).
- [ ] **Step 4:** PASS, y `src/auth/security.spec.ts` sigue en verde.
- [ ] **Step 5:** Commit `feat(api): el login pide el código cuando hay doble factor`.

### Task 5: Exigirlo por empresa y reiniciarlo desde administración

**Files:**
- Modify: `apps/api/src/auth/workspace.guard.ts`, `apps/api/src/common/context.ts` (decorador `AllowWithoutMfa`)
- Modify: `apps/api/src/organizations/organizations.controller.ts` + service (`DELETE /members/:id/mfa`, `@Roles('ADMIN')`)
- Modify: `apps/api/src/mail/templates.ts` (`mfaResetEmail(locale, { name, organization, by })`)
- Modify: `apps/api/src/auth/auth.service.ts` (`AuthResponse.mfaSetupRequired` al emitir sesión)
- Test: `apps/api/src/auth/mfa/mfa-policy.spec.ts`

**Interfaces:**
- Produces: `AllowWithoutMfa()` (metadata `ALLOW_WITHOUT_MFA`); el guard, para `ws.kind === 'organization'` con rol `ADMIN` o `MANAGER`, `settings.requireMfaForManagers === true` y usuario sin `totpEnabledAt`, lanza `403 { code: 'MFA_SETUP_REQUIRED' }` salvo en rutas con `AllowWithoutMfa` (marcar `/me` GET y PATCH, `/auth/mfa/*`, `/organization` GET, `/notifications` GET).
- Produces: `OrganizationsService.resetMemberMfa(ws, membershipId)` → `MfaService.reset`, aviso en la app y correo `mfaResetEmail`; registra con `Logger` quién y a quién.

- [ ] **Step 1:** Tests: con la exigencia activa, un responsable sin doble factor recibe 403 `MFA_SETUP_REQUIRED` en `GET /time/team` y 200 en `GET /me`; tras activarlo, 200; un empleado no se ve afectado; **la misma persona en otra empresa que no lo exige entra con normalidad**; `DELETE /members/:id/mfa` como administración → 204, `/me` de la persona `mfaEnabled: false` y un correo en el log; como responsable → 403 `FORBIDDEN_ROLE`.
- [ ] **Step 2:** FAIL.
- [ ] **Step 3:** Implementar; el guard lee `organization.settings` en la misma consulta de la pertenencia (`include: { organization: { select: { settings: true } } }`).
- [ ] **Step 4:** PASS; suite completa de la API en verde (`pnpm test`).
- [ ] **Step 5:** Commit `feat(api): la empresa puede exigir el doble factor; administración lo reinicia`.

### Task 6: Web, textos, documentación y recorrido e2e

**Files:**
- Modify: `apps/web/src/stores/session.ts` (login en dos pasos), `apps/web/src/pages/Login.tsx` (paso del código)
- Modify: `apps/web/src/pages/SettingsExtra.tsx` + `Settings.tsx` (`SecuritySettings`: activar con QR y código, mostrar/copiar/descargar los 10 códigos, desactivar)
- Create: `apps/web/src/pages/MfaSetup.tsx` (pantalla obligatoria) y su ruta en `src/router.tsx`; redirección cuando una respuesta trae `MFA_SETUP_REQUIRED` o la sesión `mfaSetupRequired`
- Modify: `apps/web/src/pages/Company.tsx` (interruptor en una sección «Seguridad»), `apps/web/src/pages/Team.tsx` (botón «Quitar doble factor» con confirmación)
- Modify: `apps/web/src/i18n/es.ts`, `en.ts` (textos y códigos de error nuevos)
- Modify: `docs/es/personalizar.md`, `docs/en/customize.md`, `CHANGELOG.md` (sección `[Sin publicar] / [Unreleased]`)
- Create: `apps/e2e/tests/16-doble-factor.spec.ts`

**Interfaces:**
- Consumes: rutas y códigos de Tasks 3–5; `AuthResponse` de Task 2.

- [ ] **Step 1:** Recorrido e2e: una persona activa el doble factor en Ajustes (lee el secreto del texto alternativo y genera el código en la prueba con `totpCode` de Task 1, importado desde `apps/api/src/auth/mfa/totp.ts`), guarda los códigos, cierra sesión, entra con contraseña + código; con un código erróneo ve el error traducido; administración activa la exigencia y un responsable sin doble factor acaba en la pantalla de configuración.
- [ ] **Step 2:** `pnpm build && pnpm e2e -- 16-doble-factor` → FAIL.
- [ ] **Step 3:** Implementar la web y los textos; los códigos de recuperación se muestran una sola vez con «Copiar» y «Descargar (.txt)».
- [ ] **Step 4:** e2e PASS; `pnpm -r typecheck`; la auditoría de accesibilidad existente (`09-avisos-y-accesibilidad`) en verde.
- [ ] **Step 5:** Commit `feat(web): doble factor en la entrada, Ajustes, Empresa y Equipo`.
