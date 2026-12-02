import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

/**
 * Códigos de un solo uso basados en el tiempo (TOTP, RFC 6238): HMAC-SHA1, paso de 30 s y 6 cifras, lo que
 * usan Google Authenticator, Microsoft Authenticator, 1Password o Aegis. Sin dependencias: es poco código y
 * está probado contra los vectores de la RFC.
 */
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const PERIOD = 30;
const DIGITS = 6;
/** Pasos de margen a cada lado: tolera relojes desfasados unos segundos. */
const WINDOW = 1;

export function base32Encode(buf: Buffer): string {
  let bits = 0;
  let value = 0;
  let out = '';
  for (const byte of buf) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += ALPHABET.charAt((value >>> (bits - 5)) & 31);
      bits -= 5;
    }
  }
  if (bits > 0) out += ALPHABET.charAt((value << (5 - bits)) & 31);
  return out;
}

export function base32Decode(input: string): Buffer {
  const clean = input.toUpperCase().replace(/[\s=-]/g, '');
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (const ch of clean) {
    const idx = ALPHABET.indexOf(ch);
    if (idx === -1) throw new Error('base32 no válido');
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

/** Secreto nuevo: 20 bytes aleatorios (160 bits, lo que recomienda la RFC 4226), en base32. */
export function newTotpSecret(): string {
  return base32Encode(randomBytes(20));
}

export function currentStep(now: number = Date.now()): number {
  return Math.floor(now / 1000 / PERIOD);
}

export function totpCode(secret: string, step: number, digits: number = DIGITS): string {
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const hmac = createHmac('sha1', base32Decode(secret)).update(counter).digest();
  const offset = hmac.readUInt8(hmac.length - 1) & 0x0f;
  const binary = hmac.readUInt32BE(offset) & 0x7fffffff;
  return String(binary % 10 ** digits).padStart(digits, '0');
}

/**
 * Comprueba un código dentro de la ventana de ±1 paso. Devuelve el paso aceptado (para guardarlo y que no
 * pueda repetirse) o null. Un paso igual o anterior al último usado no vale.
 */
export function verifyTotp(secret: string, code: string, opts: { now?: number; lastStep?: number | null } = {}): number | null {
  const clean = code.replace(/\s/g, '');
  if (!/^\d{6}$/.test(clean)) return null;
  const now = currentStep(opts.now);
  for (let step = now - WINDOW; step <= now + WINDOW; step++) {
    if (opts.lastStep != null && step <= opts.lastStep) continue;
    if (timingSafeEqual(Buffer.from(totpCode(secret, step)), Buffer.from(clean))) return step;
  }
  return null;
}

/** URI que las apps leen del QR: otpauth://totp/Emisor:cuenta?secret=…&issuer=Emisor… */
export function otpauthUri(p: { issuer: string; account: string; secret: string }): string {
  const issuer = encodeURIComponent(p.issuer);
  return `otpauth://totp/${issuer}:${encodeURIComponent(p.account)}?secret=${p.secret}&issuer=${issuer}&algorithm=SHA1&digits=${DIGITS}&period=${PERIOD}`;
}

/** 10 códigos de recuperación de un solo uso, del tipo «abcde-fghij». */
export function newRecoveryCodes(): string[] {
  const codes = new Set<string>();
  while (codes.size < 10) {
    const raw = base32Encode(randomBytes(7)).slice(0, 10).toLowerCase();
    codes.add(`${raw.slice(0, 5)}-${raw.slice(5)}`);
  }
  return [...codes];
}

/** Lo que escribe la persona (con espacios, mayúsculas o sin guion) en el formato guardado. */
export function normalizeRecoveryCode(input: string): string {
  const raw = input.toLowerCase().replace(/[^a-z2-7]/g, '');
  return raw.length === 10 ? `${raw.slice(0, 5)}-${raw.slice(5)}` : raw;
}
