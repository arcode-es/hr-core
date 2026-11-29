import { SecretBox } from './secret-box';
import { base32Decode, base32Encode, currentStep, newRecoveryCodes, newTotpSecret, normalizeRecoveryCode, otpauthUri, totpCode, verifyTotp } from './totp';

describe('Doble factor: núcleo TOTP (RFC 6238) y cifrado del secreto', () => {
  const RFC = base32Encode(Buffer.from('12345678901234567890'));

  it('coincide con los vectores de la RFC 6238 (SHA1)', () => {
    expect(totpCode(RFC, Math.floor(59 / 30), 8)).toBe('94287082');
    expect(totpCode(RFC, Math.floor(1111111109 / 30), 8)).toBe('07081804');
    expect(totpCode(RFC, Math.floor(1234567890 / 30), 8)).toBe('89005924');
    expect(totpCode(RFC, Math.floor(2000000000 / 30))).toBe('279037');
  });

  it('acepta ±1 paso y rechaza ±2 y los pasos ya usados', () => {
    const now = 1_800_000_000_000;
    const s = currentStep(now);
    expect(verifyTotp(RFC, totpCode(RFC, s), { now })).toBe(s);
    expect(verifyTotp(RFC, totpCode(RFC, s - 1), { now })).toBe(s - 1);
    expect(verifyTotp(RFC, totpCode(RFC, s + 1), { now })).toBe(s + 1);
    expect(verifyTotp(RFC, totpCode(RFC, s - 2), { now })).toBeNull();
    expect(verifyTotp(RFC, totpCode(RFC, s), { now, lastStep: s })).toBeNull();
    // Un paso anterior al último usado tampoco vale, aunque esté dentro de la ventana.
    expect(verifyTotp(RFC, totpCode(RFC, s - 1), { now, lastStep: s })).toBeNull();
    // Con espacios, como lo muestran algunas apps, vale; un formato raro no lanza.
    const c = totpCode(RFC, s);
    expect(verifyTotp(RFC, `${c.slice(0, 3)} ${c.slice(3)}`, { now })).toBe(s);
    expect(verifyTotp(RFC, 'abc', { now })).toBeNull();
    expect(verifyTotp(RFC, '1234567', { now })).toBeNull();
  });

  it('base32 ida y vuelta, URI y códigos de recuperación', () => {
    expect(base32Decode(base32Encode(Buffer.from('hola mundo')))).toEqual(Buffer.from('hola mundo'));
    expect(base32Decode('mfrgg===')).toEqual(Buffer.from('abc'));
    expect(otpauthUri({ issuer: 'Talleres López', account: 'ana@x.es', secret: 'ABC' })).toBe(
      'otpauth://totp/Talleres%20L%C3%B3pez:ana%40x.es?secret=ABC&issuer=Talleres%20L%C3%B3pez&algorithm=SHA1&digits=6&period=30',
    );
    const codes = newRecoveryCodes();
    expect(codes).toHaveLength(10);
    expect(new Set(codes).size).toBe(10);
    codes.forEach((c) => expect(c).toMatch(/^[a-z2-7]{5}-[a-z2-7]{5}$/));
    expect(normalizeRecoveryCode(' ABCDE-fghij ')).toBe('abcde-fghij');
    expect(normalizeRecoveryCode('abcde fghij')).toBe('abcde-fghij');
  });

  it('el secreto nuevo es base32 de 20 bytes', () => {
    const s = newTotpSecret();
    expect(s).toMatch(/^[A-Z2-7]{32}$/);
    expect(base32Decode(s)).toHaveLength(20);
  });

  it('cifra el secreto y detecta manipulaciones', () => {
    const box = new SecretBox('x'.repeat(40));
    const sealed = box.seal('SECRETO');
    expect(sealed).not.toContain('SECRETO');
    expect(sealed.startsWith('v1.')).toBe(true);
    expect(box.open(sealed)).toBe('SECRETO');
    expect(box.seal('SECRETO')).not.toBe(sealed); // IV aleatorio
    expect(() => box.open(sealed.slice(0, -2) + 'AA')).toThrow();
    expect(() => new SecretBox('y'.repeat(40)).open(sealed)).toThrow();
  });
});
