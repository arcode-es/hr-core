# Doble factor (TOTP) · diseño

Incidencia: #15 · Versión: 1.2 · Aprobado el 29-11-2026.

## Para qué
Un segundo paso al entrar, con una app de códigos (Google Authenticator, Microsoft Authenticator, 1Password, Aegis…),
para que robar una contraseña no baste para entrar en cuentas que ven DNI, nóminas y ubicaciones.

## Objetivos
- Cualquiera puede activarlo; la empresa puede exigirlo a administración y responsables.
- Entrar con contraseña + código de 6 cifras, o con un código de recuperación.
- Recuperar el acceso si se pierde el móvil.

## Fuera de alcance
Recordar dispositivo, llaves físicas o passkeys (WebAuthn), SMS.

## Antiresultados
- Que alguien quede fuera de su cuenta sin salida (por eso: códigos de recuperación y reinicio por administración).
- Que el quiosco o la demo dejen de funcionar (no les afecta).

## Enfoques considerados
1. **TOTP propio con `node:crypto` (elegido):** RFC 6238 (HMAC-SHA1, 30 s, 6 cifras), unas decenas de líneas probadas con
   los vectores oficiales; sin dependencias nuevas que mantener.
2. Librería externa (`otpauth`/`otplib`): menos código propio, pero otra dependencia en la parte más sensible.
3. WebAuthn/passkeys: más seguro frente a phishing, pero mucho más trabajo y peor encaje con móviles compartidos; para
   más adelante.

## Diseño
- **Datos (User):** `totpSecret` (cifrado AES-256-GCM, clave derivada con HKDF del `JWT_ACCESS_SECRET` de la instalación),
  `totpEnabledAt`, `totpLastStep` (último paso usado, contra repeticiones), `totpRecoveryCodes` (hashes argon2).
  **Organization:** `requireMfaForManagers` (booleano, apagado por defecto).
- **Activar:** `POST /auth/mfa/setup` devuelve el secreto y el URI `otpauth://` (+ QR en SVG) sin activarlo;
  `POST /auth/mfa/enable` con un código válido lo activa y devuelve 10 códigos de recuperación (una sola vez).
- **Entrar:** si la contraseña es correcta y la persona tiene doble factor, `POST /auth/login` responde
  `{ mfaRequired: true, challenge }` (JWT de 5 min, firmado con un secreto derivado distinto) en vez de las sesiones;
  `POST /auth/mfa/verify` con el desafío y el código (o uno de recuperación) emite la sesión. Ventana de ±1 paso;
  un paso ya usado no vale otra vez; los fallos cuentan para el bloqueo de la cuenta.
- **Exigirlo:** si la empresa lo exige y la persona tiene perfil de administración o responsable sin doble factor,
  la sesión se emite marcada `mfaSetupRequired` y la web la lleva a configurarlo antes de seguir (la API rechaza el
  resto de rutas de esa empresa con `MFA_SETUP_REQUIRED` hasta entonces).
- **Desactivar:** la persona, con un código válido o de recuperación. **Reiniciar:** administración, desde la ficha
  del miembro; auditado y con correo a la persona.
- **Demo:** activarlo devuelve `DEMO_READ_ONLY` (no se permite). Quiosco: sin cambios.
- **Web:** Ajustes › Seguridad (activar con QR, códigos de recuperación para copiar o descargar, desactivar); paso del
  código en la pantalla de entrada; pantalla de configuración obligatoria; interruptor en Empresa › Seguridad; botón
  en la ficha del miembro.
- **Pruebas:** vectores RFC 6238, cifrado del secreto, flujo de entrada con y sin doble factor, repetición, bloqueo,
  códigos de recuperación de un solo uso, exigencia por empresa, reinicio por administración, recorrido e2e.

## Lo que queda a quien lo construya
Textos exactos de la interfaz (es/en), nombres de las rutas internas y cómo se presenta el QR.
