import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from 'node:crypto';

/**
 * Cifra los secretos del doble factor antes de guardarlos (AES-256-GCM). La clave se deriva del secreto
 * de la instalación (JWT_ACCESS_SECRET) con HKDF, así que no hay que añadir nada al .env. Si se cambia ese
 * secreto, quien tenga el doble factor activo tendrá que volver a configurarlo.
 */
export class SecretBox {
  private readonly key: Buffer;

  /** `purpose` separa las claves: la del doble factor no descifra lo del canal de denuncias, ni al revés. */
  constructor(masterSecret: string, purpose = 'totp-secret') {
    this.key = Buffer.from(hkdfSync('sha256', masterSecret, 'hr-core', purpose, 32));
  }

  seal(plain: string): string {
    const iv = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', this.key, iv);
    const data = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
    return ['v1', iv.toString('base64url'), cipher.getAuthTag().toString('base64url'), data.toString('base64url')].join('.');
  }

  open(sealed: string): string {
    const [version, iv, tag, data] = sealed.split('.');
    if (version !== 'v1' || !iv || !tag || !data) throw new Error('secreto con formato desconocido');
    const decipher = createDecipheriv('aes-256-gcm', this.key, Buffer.from(iv, 'base64url'));
    decipher.setAuthTag(Buffer.from(tag, 'base64url'));
    return Buffer.concat([decipher.update(Buffer.from(data, 'base64url')), decipher.final()]).toString('utf8');
  }
}
