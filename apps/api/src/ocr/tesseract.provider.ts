import { Logger } from '@nestjs/common';
import type { OcrSuggestion } from '@hr/shared';
import { spawn, spawnSync } from 'node:child_process';
import { OcrProvider } from './ocr.provider';
import { parseReceipt } from './receipt-parser';

const empty = (provider: string): OcrSuggestion => ({ provider, amount: null, taxAmount: null, date: null, merchantName: null, merchantTaxId: null });

/**
 * Lee los tickets con Tesseract en el propio servidor: la foto no sale a ningún servicio externo.
 * Un ticket cada vez (el OCR consume CPU) y con tiempo límite; si está ocupado, falla o no está
 * instalado, no propone nada y la persona rellena el gasto a mano.
 */
export class TesseractOcrProvider extends OcrProvider {
  readonly name = 'tesseract';
  private readonly log = new Logger('OCR');
  private languages: string | null | undefined;
  private queue: Promise<unknown> = Promise.resolve();
  private waiting = 0;

  constructor(
    private readonly bin = 'tesseract',
    private readonly timeoutMs = 30_000,
    private readonly maxWaiting = 4,
  ) {
    super();
  }

  /** Español e inglés si están instalados; null si Tesseract no está. Se mira una vez. */
  private langs(): string | null {
    if (this.languages !== undefined) return this.languages;
    const res = spawnSync(this.bin, ['--list-langs'], { encoding: 'utf8', timeout: 10_000 });
    if (res.error || res.status !== 0) {
      this.log.warn(`No se encuentra «${this.bin}»: los tickets no se leerán solos (instala tesseract-ocr y tesseract-ocr-spa).`);
      return (this.languages = null);
    }
    const installed = new Set(`${res.stdout}\n${res.stderr}`.split(/\s+/));
    const langs = ['spa', 'eng'].filter((l) => installed.has(l));
    if (!installed.has('spa')) this.log.warn('Tesseract no tiene el idioma español (tesseract-ocr-spa): leerá peor los tickets.');
    return (this.languages = langs.length ? langs.join('+') : null);
  }

  private run(image: Buffer, langs: string): Promise<string> {
    return new Promise((resolve, reject) => {
      // Sin shell y con los argumentos separados: la imagen entra por stdin y el texto sale por stdout.
      const child = spawn(this.bin, ['stdin', 'stdout', '-l', langs, '--psm', '4'], { stdio: ['pipe', 'pipe', 'ignore'] });
      const chunks: Buffer[] = [];
      let size = 0;
      const timer = setTimeout(() => {
        child.kill('SIGKILL');
        reject(new Error('Tesseract ha tardado demasiado'));
      }, this.timeoutMs);
      child.stdout.on('data', (c: Buffer) => {
        size += c.length;
        if (size <= 200_000) chunks.push(c);
      });
      child.on('error', (e) => {
        clearTimeout(timer);
        reject(e);
      });
      child.on('close', (code) => {
        clearTimeout(timer);
        if (code === 0) resolve(Buffer.concat(chunks).toString('utf8'));
        else reject(new Error(`Tesseract terminó con código ${code}`));
      });
      child.stdin.on('error', () => undefined);
      child.stdin.end(image);
    });
  }

  async extract(image: Buffer): Promise<OcrSuggestion> {
    const langs = this.langs();
    if (!langs) return empty(this.name);
    if (this.waiting >= this.maxWaiting) return empty(this.name);
    this.waiting++;
    const job = this.queue.then(() => this.run(image, langs));
    this.queue = job.catch(() => undefined);
    try {
      return { provider: this.name, ...parseReceipt(await job) };
    } catch (e) {
      this.log.warn(`No se ha podido leer un ticket: ${(e as Error).message}`);
      return empty(this.name);
    } finally {
      this.waiting--;
    }
  }
}
