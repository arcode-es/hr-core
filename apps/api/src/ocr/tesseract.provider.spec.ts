import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { TesseractOcrProvider } from './tesseract.provider';

const installed = spawnSync('tesseract', ['--version']).status === 0;
const ticket = readFileSync(join(__dirname, '../../test/fixtures/ticket-bar.jpg'));

describe('OCR con Tesseract en el servidor', () => {
  (installed ? it : it.skip)('lee la foto de un ticket y propone importe, IVA, fecha, comercio y CIF', async () => {
    const s = await new TesseractOcrProvider().extract(ticket);
    expect(s).toEqual({ provider: 'tesseract', amount: 25.4, taxAmount: 2.31, date: '2026-11-28', merchantName: 'Bar Restaurante El Puerto', merchantTaxId: 'B46123456' });
  }, 60_000);

  it('sin Tesseract instalado no propone nada, sin fallar', async () => {
    const s = await new TesseractOcrProvider('no-existe-este-ocr').extract(ticket);
    expect(s).toEqual({ provider: 'tesseract', amount: null, taxAmount: null, date: null, merchantName: null, merchantTaxId: null });
  });

  (installed ? it : it.skip)('con algo que no es un ticket no se inventa nada', async () => {
    const s = await new TesseractOcrProvider().extract(Buffer.from('no es una imagen'));
    expect(s.amount).toBeNull();
  }, 60_000);

  (installed ? it : it.skip)('si hay demasiados en cola, los siguientes no esperan: se rellenan a mano', async () => {
    const ocr = new TesseractOcrProvider('tesseract', 30_000, 1);
    const [first, second] = await Promise.all([ocr.extract(ticket), ocr.extract(ticket)]);
    expect(first.amount).toBe(25.4);
    expect(second.amount).toBeNull();
  }, 60_000);
});
