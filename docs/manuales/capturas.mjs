/**
 * Capturas de los manuales, hechas sobre la demo publicada.
 *
 *   node docs/manuales/capturas.mjs                 (https://arcode.es/HR-core/demo/)
 *   PROD_URL=http://localhost:4174/HR-core/ node docs/manuales/capturas.mjs
 *
 * Usa el Playwright de apps/e2e. Deja datos de prueba en la demo (un documento por firmar,
 * un quiosco, una jornada): conviene partir de la demo recién restablecida y restablecerla
 * después (`docker compose exec api node dist/cli.js demo-reset`).
 */
import { createRequire } from 'node:module';
import { mkdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(join(here, '../../apps/e2e/package.json'));
const { chromium } = require('@playwright/test');
const { PDFDocument, StandardFonts } = require('pdf-lib');
import { LANG, t } from './idioma.mjs';

const URL_BASE = (process.env.PROD_URL ?? 'https://arcode.es/HR-core/demo/').replace(/\/?$/, '/');
// MANUAL_LANG=en: la app en inglés y las capturas en capturas/en/.
const OUT = join(here, 'capturas', ...(LANG === 'en' ? ['en'] : []));
mkdirSync(OUT, { recursive: true });

const LOCALE = LANG === 'en' ? 'en-GB' : 'es-ES';
const common = { locale: LOCALE, timezoneId: 'Europe/Madrid', colorScheme: 'light', baseURL: URL_BASE };
const phone = { ...common, viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const desktop = { ...common, viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1.5 };
const tabletOptions = { ...common, viewport: { width: 1024, height: 768 }, deviceScaleFactor: 1.5, hasTouch: true };

// --lang: las fechas y horas de los campos nativos salen en formato español.
const browser = await chromium.launch({ args: [`--lang=${LOCALE}`], env: { ...process.env, LANG: `${LOCALE.replace('-', '_')}.UTF-8`, LANGUAGE: LANG } });
const failures = [];

/** Guarda la pantalla (o solo un elemento) como JPEG. */
async function shot(page, name, { full = false, of } = {}) {
  await page.waitForTimeout(700);
  const target = of ?? page;
  await target.screenshot({ path: join(OUT, `${name}.jpg`), type: 'jpeg', quality: 88, ...(of ? {} : { fullPage: full }) });
  console.log(`  ✓ ${name}`);
}

/** Un paso que puede fallar sin tirar el resto de las capturas. */
async function step(label, fn) {
  try {
    await fn();
  } catch (e) {
    failures.push(label);
    const line = /capturas\.mjs:(\d+)/.exec(String(e.stack))?.[1];
    console.log(`  ✗ ${label}${line ? ` (línea ${line})` : ''}: ${String(e.message).split('\n')[0]}`);
  }
}

async function enter(account, options) {
  const context = await browser.newContext(options);
  await context.addInitScript((lng) => localStorage.setItem('i18nextLng', lng), LANG);
  const page = await context.newPage();
  await page.goto('login');
  await page.getByRole('button', { name: account }).waitFor();
  return { context, page, login: () => page.getByRole('button', { name: account }).click().then(() => page.waitForURL(URL_BASE)) };
}

/** El apartado de una página larga, por su título. */
const section = (page, title) => page.locator('section').filter({ has: page.getByRole('heading', { name: t(title), exact: true }) }).last();
const closeDialog = (page) => page.getByRole('button', { name: t('Cerrar') }).first().click();

async function samplePdf(title, lines) {
  const pdf = await PDFDocument.create();
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const sheet = pdf.addPage([595, 842]);
  sheet.drawText('Construcciones Levante S.L.', { x: 60, y: 780, size: 11, font: regular });
  sheet.drawText(title, { x: 60, y: 740, size: 20, font: bold });
  lines.forEach((line, i) => sheet.drawText(line, { x: 60, y: 700 - i * 22, size: 12, font: regular }));
  return Buffer.from(await pdf.save());
}

async function drawSignature(page) {
  const pad = page.getByRole('img', { name: t('Lienzo de firma') });
  await pad.waitFor();
  await page.waitForTimeout(600);
  const box = await pad.boundingBox();
  const stroke = async (points) => {
    await page.mouse.move(box.x + points[0][0] * box.width, box.y + points[0][1] * box.height);
    await page.mouse.down();
    for (const [x, y] of points.slice(1)) await page.mouse.move(box.x + x * box.width, box.y + y * box.height, { steps: 3 });
    await page.mouse.up();
  };
  await stroke(Array.from({ length: 30 }, (_, i) => [0.15 + (i / 30) * 0.6, 0.55 + Math.sin(i / 3.2) * 0.2]));
  await stroke([[0.2, 0.8], [0.5, 0.76], [0.8, 0.82]]);
}

const DOC_TITLE = 'Entrega de equipos de protección';
// Los gastos de ejemplo de la demo son de los 9 días anteriores: a principios de mes están en el mes pasado.
const EXPENSES_LAST_MONTH = new Date().getDate() <= 9;
const toExpenseMonth = async (page) => {
  if (EXPENSES_LAST_MONTH) await page.getByRole('button', { name: t('Anterior'), exact: true }).filter({ visible: true }).first().click();
};
let kioskCode = '';

// ───────────────────────── Administración (escritorio), primera parte ─────────────────────────
console.log('Administración: preparar documento, nóminas y quiosco');
const elena = await enter(/Elena Martín Soler/, desktop);
const d = elena.page;
await shot(d, 'd-acceso');
await elena.login();

await step('enviar documento a firmar', async () => {
  await d.goto('documents');
  await d.getByRole('button', { name: t('Enviar'), exact: true }).click();
  await d.locator('input[type=file]').setInputFiles({
    name: t('entrega-epis.pdf'),
    mimeType: 'application/pdf',
    buffer: await samplePdf('Entrega de equipos de protección individual', [
      'Se hace entrega del siguiente material, de uso obligatorio en la obra:',
      '  ·  Casco de seguridad con barboquejo',
      '  ·  Arnés anticaídas y línea de vida',
      '  ·  Botas de seguridad S3 y guantes de protección',
      'La persona trabajadora declara haberlo recibido en buen estado.',
    ]),
  });
  await d.getByLabel(t('Título')).fill(DOC_TITLE);
  await d.getByLabel(t('Tipo de documento')).selectOption({ label: t('Prevención de riesgos / EPIs') });
  await d.getByRole('checkbox', { name: t(/Luis Peña Gómez/) }).click();
  await d.getByRole('radio', { name: t('Firmar'), exact: true }).click();
  const due = new Date(Date.now() + 7 * 86_400_000).toISOString().slice(0, 10);
  await d.getByLabel(t('Fecha límite (opcional)')).fill(due);
  await shot(d, 'd-documento-enviar');
  await d.getByRole('button', { name: t('Enviar'), exact: true }).last().click();
  await d.getByText(t('Enviado a 1 persona')).waitFor();
});

await step('nóminas por DNI', async () => {
  await d.goto('documents');
  await d.getByRole('link', { name: t('Enviar nóminas') }).click();
  const [file] = await Promise.all([d.waitForEvent('download'), d.getByRole('button', { name: t('Descargar un PDF de ejemplo') }).click()]);
  await d.locator('input[type=file]').setInputFiles({ name: t('nominas-ejemplo.pdf'), mimeType: 'application/pdf', buffer: readFileSync(await file.path()) });
  await d.getByText(t(/DNI\/NIE \w+/)).first().waitFor();
  await shot(d, 'd-nominas', { full: true });
  await d.getByRole('button', { name: t('Descartar') }).click();
});

await step('quiosco: alta y código', async () => {
  await d.goto('company');
  await d.getByLabel(t('Nombre del quiosco')).fill('Tablet de la entrada');
  await d.getByRole('button', { name: t('Añadir quiosco') }).click();
  await d.getByRole('heading', { name: t('Empareja la tablet') }).waitFor();
  kioskCode = (await d.locator('dialog[open] p.font-mono.text-4xl').innerText()).trim();
  await shot(d, 'd-quiosco-codigo');
  await closeDialog(d);
});

// ───────────────────────────────── Trabajador (móvil) ─────────────────────────────────
console.log('Trabajador en el móvil');
const luis = await enter(/Luis Peña Gómez/, { ...phone, permissions: ['geolocation'], geolocation: { latitude: 39.4607, longitude: -0.3417 } });
const m = luis.page;
await shot(m, 'm-acceso');
await shot(m, 'm-acceso-completo', { full: true });
await luis.login();
await step('inicio', async () => {
  await m.getByRole('heading', { name: t(/Luis/) }).waitFor();
  await shot(m, 'm-inicio');
});

await step('situarse dentro de la obra', async () => {
  const [response] = await Promise.all([m.waitForResponse((r) => /\/api\/v1\/locations(\?|$)/.test(r.url()) && r.request().method() === 'GET'), m.goto('locations')]);
  const list = await response.json();
  const site = (Array.isArray(list) ? list : (list.items ?? [])).find((l) => /Puerto/.test(l.name));
  const latitude = site.latitude ?? site.lat;
  const longitude = site.longitude ?? site.lng ?? site.lon;
  await luis.context.setGeolocation({ latitude, longitude, accuracy: 8 });
  await m.getByText(t(/Obra Av. del Puerto/)).first().waitFor();
  await m.waitForTimeout(2000);
  await shot(m, 'm-ubicaciones');
});

await step('fichar', async () => {
  await m.goto('clock');
  await m.getByRole('button', { name: t('Entendido') }).waitFor();
  await shot(m, 'm-aviso-ubicacion');
  await m.getByRole('button', { name: t('Entendido') }).click();
  await m.getByText(t(/Estás en /)).waitFor();
  await shot(m, 'm-fichar-listo');

  await luis.context.setOffline(true);
  await m.getByText(t(/Sin conexión/)).first().waitFor();
  await m.getByRole('button', { name: t('Iniciar jornada') }).click();
  await m.waitForTimeout(800);
  await shot(m, 'm-fichar-sin-conexion');
  await luis.context.setOffline(false);
  await m.getByRole('button', { name: t('Pausa') }).waitFor();
  // Al iniciar la jornada llegan las notas de relevo que esperaban.
  await m.getByTestId('handover-note').first().waitFor();
  await m.evaluate(() => scrollTo(0, 0));
  await shot(m, 'm-relevo-recibida');
  // Se cierran las notas (como mucho unas cuantas): si un clic no llega, se sigue con el resto del recorrido.
  for (let i = 0; i < 6 && (await m.getByTestId('handover-note').count()); i++) {
    await m.getByTestId('handover-note').first().getByRole('button', { name: t('Entendido') }).click({ timeout: 5000 }).catch(() => undefined);
    await m.waitForTimeout(800);
  }
  await m.waitForTimeout(3000);
  await shot(m, 'm-fichar-trabajando');

  await m.getByRole('button', { name: t('Pausa') }).click();
  await m.getByText(t('¿Qué pausa es?')).waitFor();
  await shot(m, 'm-fichar-pausa');
  await m.getByRole('button', { name: t(/Comida/) }).click();
  await m.getByRole('button', { name: t('Reanudar') }).waitFor();
  await shot(m, 'm-fichar-en-pausa');
  await m.getByRole('button', { name: t('Reanudar') }).click();
  await m.getByRole('button', { name: t('Finalizar') }).click();
  await m.getByText(t('¿Finalizar la jornada?')).waitFor();
  await shot(m, 'm-fichar-finalizar');
  await m.getByLabel(t(/Nota de relevo/)).fill('Dejo la hormigonera limpia. Faltan por recoger los puntales del forjado 2.');
  await shot(m, 'm-relevo-escribir');
  await m.getByRole('button', { name: t('Finalizar jornada') }).click();
  await m.getByRole('button', { name: t('Iniciar jornada') }).waitFor();
  await m.getByText(t('Notas que has dejado')).scrollIntoViewIfNeeded();
  await m.evaluate(() => scrollBy(0, 200));
  await shot(m, 'm-relevo-enviada');
  await m.evaluate(() => scrollTo(0, 0));
});

await step('detalle y corrección de una jornada', async () => {
  await m.goto('clock');
  // Una jornada ya terminada de días anteriores (con duración), sea cual sea la fecha de la demo.
  await m.getByRole('button', { name: /\d+ h \d+ min/ }).nth(2).click();
  await m.waitForTimeout(1200);
  await shot(m, 'm-jornada-detalle');
  await m.getByRole('button', { name: t('Corregir'), exact: true }).click();
  await m.getByText(t('Corregir jornada')).waitFor();
  await m.getByLabel(t('Motivo')).fill('Olvidé finalizar y salí a las 16:00');
  await shot(m, 'm-jornada-corregir');
  await shot(m, 'm-jornada-corregir-completa', { of: m.locator('dialog[open]') });
});

await step('jornada a mano', async () => {
  await m.goto('clock');
  await m.getByRole('button', { name: t('Añadir jornada') }).click();
  await m.getByText(t('Jornada manual')).waitFor();
  await shot(m, 'm-jornada-manual');
});

await step('horario', async () => {
  await m.goto('schedule');
  await m.getByText(t(/Libre/)).first().waitFor();
  await shot(m, 'm-horario');
});

await step('cambio de turno', async () => {
  await m.goto('schedule');
  const propose = m.getByRole('button', { name: t(/Proponer un cambio del turno/) });
  await m.getByText(t(/Libre/)).first().waitFor();
  if ((await propose.count()) === 0) await m.getByRole('button', { name: t('Siguiente'), exact: true }).click();
  await propose.first().click();
  const sheet = m.getByRole('dialog');
  const peer = sheet.getByLabel(t('Compañero'));
  await peer.locator('option', { hasText: 'Ana Vidal' }).first().waitFor({ state: 'attached' });
  await peer.selectOption((await peer.locator('option', { hasText: 'Ana Vidal' }).first().getAttribute('value')) ?? '');
  const what = sheet.getByLabel(t('Qué le propones'));
  await sheet.getByLabel(t('Mensaje (opcional)')).fill('Tengo cita en el médico');
  // Cambiarlo por un turno de Ana que no choque con los de Luis: se prueba hasta que uno vale.
  const options = await what.locator('option').count();
  for (let i = 1; i < options; i++) {
    await what.selectOption({ index: i });
    if (i === 1) await shot(m, 'm-cambio-turno');
    await sheet.getByRole('button', { name: t('Enviar propuesta') }).click();
    if (await sheet.waitFor({ state: 'hidden', timeout: 3000 }).then(() => true, () => false)) break;
  }
  const part = section(m, 'Cambios de turno');
  await part.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await shot(m, 'm-cambios', { of: part });
});

await step('disponibilidad', async () => {
  await m.goto('schedule');
  await m.getByRole('button', { name: t('Marcar') }).click();
  const sheet = m.getByRole('dialog');
  await sheet.getByLabel(t('Todo el día')).uncheck();
  await sheet.getByLabel(t('Desde')).fill('16:00');
  await sheet.getByLabel(t('Hasta')).fill('20:00');
  await sheet.getByLabel(t('Motivo (opcional)')).fill('Clase de inglés');
  await shot(m, 'm-disponibilidad');
  await sheet.getByRole('button', { name: t('Guardar') }).click();
  const part = section(m, 'Cuándo no puedo');
  await part.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await shot(m, 'm-disponibilidad-lista', { of: part });
});

await step('ausencias', async () => {
  await m.goto('absences');
  await m.getByRole('button', { name: t('Pedir ausencia') }).waitFor();
  await shot(m, 'm-ausencias');
  await m.getByRole('button', { name: t('Pedir ausencia') }).click();
  await m.getByLabel(t('Comentario (opcional)')).fill('Mudanza');
  await shot(m, 'm-ausencia-pedir');
});

await step('gastos', async () => {
  await m.goto('expenses');
  await m.getByRole('button', { name: t('Añadir gasto') }).first().waitFor();
  await toExpenseMonth(m);
  await m.getByRole('button', { name: t(/Ferretería Levante/) }).waitFor();
  await shot(m, 'm-gastos');
  await m.getByRole('button', { name: t('Sin ticket') }).click();
  await m.getByLabel(t(/Importe total/)).fill('14,80');
  await m.getByLabel(t('Comercio')).fill('Bar La Obra');
  await shot(m, 'm-gasto-nuevo');
  await closeDialog(m);
  await m.getByRole('button', { name: t(/Ferretería Levante/) }).click();
  await shot(m, 'm-gasto-rechazado');
});

await step('documentos y firma', async () => {
  await m.goto('documents');
  await m.getByRole('link', { name: new RegExp(DOC_TITLE) }).waitFor();
  await shot(m, 'm-documentos');
  await m.getByRole('link', { name: new RegExp(DOC_TITLE) }).click();
  await m.locator('[data-pages] canvas').first().waitFor();
  await shot(m, 'm-documento-por-firmar');
  await m.getByRole('button', { name: t('Firmar documento') }).click();
  await drawSignature(m);
  await shot(m, 'm-documento-firma');
  await m.getByRole('button', { name: t('Firmar'), exact: true }).click();
  await m.getByText(t('Documento firmado')).waitFor();
  await m.waitForTimeout(2500);
  await shot(m, 'm-documento-firmado', { full: true });
});

await step('nómina', async () => {
  await m.goto('documents');
  await m.getByRole('link', { name: /Nómina de / }).first().click();
  await m.locator('[data-pages] canvas').first().waitFor();
  await shot(m, 'm-nomina');
});

await step('formación', async () => {
  await m.goto('credentials');
  await m.getByRole('heading', { name: t('Formación y certificados') }).waitFor();
  await m.waitForTimeout(800);
  await shot(m, 'm-formacion');
});

await step('canal de denuncias', async () => {
  await m.goto('canal');
  await m.getByRole('heading', { name: t('Canal de denuncias') }).waitFor();
  await shot(m, 'm-canal');
  await m.getByLabel(t('Sobre qué trata')).selectOption({ index: 3 });
  await m.getByLabel(t('Qué ha pasado')).fill('El andamio de la fachada norte no tiene barandilla en el tercer nivel.');
  await m.getByLabel(t('Qué ha pasado')).scrollIntoViewIfNeeded();
  await shot(m, 'm-canal-enviar');
  await m.getByRole('radio', { name: t('Consultar con mi código') }).click();
  await shot(m, 'm-canal-consultar');
});

await step('avisos', async () => {
  await m.goto('');
  await m.getByRole('button', { name: t(/^Avisos/) }).click();
  await m.getByText(t('Marcar todo como leído')).waitFor();
  await shot(m, 'm-avisos');
});

await step('más y ajustes', async () => {
  await m.goto('more');
  await m.getByRole('link', { name: t('Ajustes') }).waitFor();
  await shot(m, 'm-mas');
  await m.goto('settings');
  await m.getByRole('heading', { name: t('PIN del quiosco') }).waitFor();
  await shot(m, 'm-ajustes');
  for (const [title, name] of [['Apariencia', 'm-ajustes-apariencia'], ['Notificaciones', 'm-ajustes-avisos'], ['PIN del quiosco', 'm-ajustes-pin'], ['Seguridad', 'm-ajustes-seguridad'], ['Calendario', 'm-ajustes-calendario'], ['Sesiones abiertas', 'm-ajustes-sesiones'], ['Privacidad y datos', 'm-ajustes-privacidad']]) {
    const part = section(m, title);
    await part.evaluate((el) => el.scrollIntoView({ block: 'center' }));
    await shot(m, name, { of: part });
  }
});
await luis.context.close();

// La compañera acepta el cambio: así queda pendiente de aprobar en el cuadrante de Administración.
const ana = await enter(/Ana Vidal Torres/, phone);
await ana.login();
await step('la compañera acepta el cambio', async () => {
  const a = ana.page;
  await a.goto('schedule');
  await a.getByRole('button', { name: t('Aceptar') }).first().click();
  await a.getByText(t('Espera aprobación')).first().waitFor();
});
await ana.context.close();

// ───────────────────────────────── Quiosco (tablet) ─────────────────────────────────
console.log('Quiosco en la tablet');
await step('quiosco', async () => {
  const context = await browser.newContext(tabletOptions);
  await context.addInitScript((lng) => localStorage.setItem('i18nextLng', lng), LANG);
  const k = await context.newPage();
  await k.goto('kiosk');
  await k.getByRole('heading', { name: t('Emparejar esta tablet') }).waitFor();
  await k.getByLabel(t('Código de emparejamiento')).fill(kioskCode);
  await shot(k, 'k-emparejar');
  await k.getByRole('button', { name: t('Emparejar') }).click();
  await k.getByRole('heading', { name: t('¿Quién eres?') }).waitFor();
  await shot(k, 'k-quien-eres');
  await k.getByRole('button', { name: t('Ana Vidal Torres') }).click();
  await k.keyboard.type('12');
  await shot(k, 'k-pin');
  await k.keyboard.type('34');
  await k.keyboard.press('Enter');
  await k.getByRole('heading', { name: t('Hola, Ana Vidal Torres') }).waitFor();
  await shot(k, 'k-fichar');
  // En el quiosco «Entrar» es fichar la entrada (en inglés, «Clock in», no «Sign in»).
  await k.getByRole('button', { name: LANG === 'en' ? 'Clock in' : 'Entrar' }).click();
  await k.getByRole('heading', { name: t('Entrada registrada') }).waitFor();
  await shot(k, 'k-entrada');
  await context.close();
});

// ───────────────────────── Administración (escritorio), segunda parte ─────────────────────────
console.log('Administración en el escritorio');
await step('inicio', async () => {
  await d.goto('');
  await d.getByRole('heading', { name: t('Tu equipo ahora') }).waitFor();
  await shot(d, 'd-inicio');
});

await step('fichajes', async () => {
  await d.goto('timesheets');
  await d.getByRole('button', { name: t('Día anterior') }).click();
  await d.getByRole('button', { name: t(/Luis Peña Gómez/) }).waitFor();
  await shot(d, 'd-fichajes-equipo');
  await d.getByRole('button', { name: t(/Luis Peña Gómez/) }).first().click();
  await d.waitForTimeout(1500);
  await shot(d, 'd-fichajes-detalle');
  await d.goto('timesheets');
  await d.getByRole('radio', { name: t(/Pendientes/) }).click();
  await d.getByRole('button', { name: t('Aprobar') }).first().waitFor();
  await shot(d, 'd-fichajes-pendientes');
  await d.getByRole('button', { name: t('Rechazar') }).first().click();
  await d.getByText(t('Rechazar jornada')).waitFor();
  await shot(d, 'd-fichajes-rechazar');
  await d.goto('timesheets');
  await d.getByRole('radio', { name: t('Horas') }).click();
  await d.getByRole('table').waitFor();
  await shot(d, 'd-fichajes-horas');
});

await step('cuadrante', async () => {
  await d.goto('schedule');
  await d.getByRole('table').waitFor();
  await shot(d, 'd-cuadrante');
  const now = new Date();
  // Un día sin turno de la semana que se ve (de lunes a domingo): el sábado, o el propio domingo.
  const saturday = new Date(now.getFullYear(), now.getMonth(), now.getDate() + (now.getDay() === 0 ? 0 : 6 - now.getDay()));
  await d.getByRole('button', { name: t(`Añadir turno a Ana Vidal Torres el día ${saturday.getDate()}`), exact: true }).click({ force: true });
  await d.getByLabel(t('Nota para el empleado')).fill('Traer el arnés');
  await shot(d, 'd-turno-nuevo');
  await closeDialog(d);
  await d.getByRole('radio', { name: t('Mes') }).click();
  await d.waitForTimeout(800);
  await shot(d, 'd-cuadrante-mes');
  await d.getByRole('button', { name: t('Turnos rotativos') }).click();
  await d.getByRole('button', { name: t('Aplicar') }).waitFor();
  await shot(d, 'd-rotativos');
  await d.getByRole('button', { name: t('Aplicar') }).click();
  await d.getByText(t('Desfase entre personas (días)')).waitFor();
  await shot(d, 'd-rotativos-aplicar');
});

await step('cambios de turno por aprobar', async () => {
  await d.goto('schedule');
  await d.getByRole('button', { name: t('Aprobar') }).first().waitFor();
  await shot(d, 'd-cambios-aprobar');
});

await step('ausencias', async () => {
  await d.goto('absences');
  await d.getByRole('button', { name: t('Aprobar') }).first().waitFor();
  await shot(d, 'd-ausencias-aprobar');
  await d.getByRole('radio', { name: t('Calendario') }).click();
  await d.getByRole('table').waitFor();
  await shot(d, 'd-ausencias-calendario');
});

await step('alertas', async () => {
  await d.goto('alerts');
  await d.getByRole('button', { name: t('Resolver') }).first().waitFor();
  await shot(d, 'd-alertas');
});

await step('gastos', async () => {
  await d.goto('expenses');
  await d.getByRole('radio', { name: t(/Por aprobar/) }).click();
  await d.locator('main li button').first().waitFor();
  await shot(d, 'd-gastos-aprobar');
  await d.locator('main li button').first().click();
  await d.waitForTimeout(1200);
  await shot(d, 'd-gasto-detalle');
  await closeDialog(d);
  await d.getByRole('radio', { name: t('Liquidación') }).click();
  await toExpenseMonth(d);
  await d.getByRole('button', { name: t('Marcar como pagado') }).first().waitFor();
  await shot(d, 'd-gastos-liquidacion');
  await d.getByRole('button', { name: t('Marcar como pagado') }).first().click();
  await d.getByText(t('Confirmar pago')).waitFor();
  await shot(d, 'd-gastos-pago');
  await closeDialog(d);
  await d.getByRole('button', { name: t('Categorías') }).click();
  await d.getByText(t('Categorías propias')).waitFor();
  await shot(d, 'd-gastos-categorias');
});

await step('documentos', async () => {
  await d.goto('documents');
  await d.getByRole('radio', { name: t('Enviados') }).click();
  await d.getByText(new RegExp(DOC_TITLE)).first().waitFor();
  await shot(d, 'd-documentos-enviados');
  await d.getByRole('button', { name: new RegExp(DOC_TITLE) }).first().click();
  await d.waitForTimeout(1200);
  await shot(d, 'd-documento-seguimiento');
  await d.goto('documents');
  await d.getByRole('button', { name: t('Registro mensual') }).click();
  await d.getByText(t('Enviar el registro de jornada')).waitFor();
  await shot(d, 'd-registro-mensual');
});

await step('formación y certificados', async () => {
  await d.goto('credentials');
  await d.getByRole('heading', { name: t('Formación y certificados') }).waitFor();
  await d.waitForTimeout(800);
  await shot(d, 'd-formacion', { full: true });
  await d.getByRole('button', { name: t('Registrar') }).click();
  const sheet = d.getByRole('dialog');
  await sheet.getByLabel(t('Tipo')).selectOption('SAFETY_TRAINING');
  await sheet.getByLabel(t('Nombre')).fill('PRL 6 h trabajos en altura');
  await shot(d, 'd-formacion-registrar');
  await closeDialog(d);
});

await step('canal de denuncias', async () => {
  await d.goto('whistleblowing');
  await d.getByRole('button', { name: /CD-\d{4}-\d{4}/ }).first().waitFor();
  await shot(d, 'd-canal');
  await d.getByRole('button', { name: /CD-\d{4}-\d{4}/ }).first().click();
  await d.getByText(t('Mensajes con la persona informante')).waitFor();
  await shot(d, 'd-canal-detalle', { full: true });
  await d.goto('whistleblowing');
  await d.getByRole('radio', { name: t('Libro-registro') }).click();
  await d.getByText(t('Comunicación recibida')).first().waitFor();
  await shot(d, 'd-canal-registro');
});

await step('equipo', async () => {
  await d.goto('team');
  await d.getByRole('heading', { name: t('Departamentos') }).waitFor();
  await shot(d, 'd-equipo', { full: true });
  await d.getByRole('button', { name: t('Invitar') }).click();
  await d.getByLabel(t('Correo electrónico')).fill('nueva.persona@ejemplo.es');
  await shot(d, 'd-invitar');
  await closeDialog(d);
  await d.getByRole('button', { name: t('Importar plantilla') }).click();
  await d.getByRole('button', { name: t('Descargar la plantilla') }).waitFor();
  await shot(d, 'd-importar');
  await closeDialog(d);
  await d.getByRole('button', { name: t(/Luis Peña Gómez/) }).click();
  await d.getByText(t('Gestionar miembro')).waitFor();
  await shot(d, 'd-miembro');
  await closeDialog(d);
  await d.getByRole('button', { name: t('Responsables') }).first().click();
  await d.getByText(t(/Responsables de/)).waitFor();
  await shot(d, 'd-departamento-responsables');
});

await step('ubicaciones', async () => {
  await d.goto('locations');
  await d.getByRole('link', { name: t(/Obra Av. del Puerto/) }).waitFor();
  await d.waitForTimeout(2500);
  await shot(d, 'd-ubicaciones');
  await d.getByRole('link', { name: t(/Obra Av. del Puerto/) }).click();
  await d.getByRole('heading', { name: t('Cartel con código QR') }).waitFor();
  await d.waitForTimeout(2500);
  await shot(d, 'd-ubicacion', { full: true });
});

await step('empresa', async () => {
  await d.goto('company');
  await d.getByRole('heading', { name: t('Quioscos de fichaje') }).waitFor();
  console.log('    apartados: ' + (await d.locator('main h2').allTextContents()).join(' | '));
  for (const [title, name] of [
    ['Marca de la empresa', 'd-empresa-marca'],
    ['Jornada y fichaje', 'd-empresa-jornada'],
    ['Alertas de jornada', 'd-empresa-alertas'],
    ['Registro mensual de jornada', 'd-empresa-registro'],
    ['Exportación para la gestoría', 'd-empresa-gestoria'],
    ['Gastos', 'd-empresa-gastos'],
    ['Privacidad y desconexión', 'd-empresa-privacidad'],
    ['Calendario laboral y vacaciones', 'd-empresa-calendario'],
    ['Festivos', 'd-empresa-festivos'],
    ['Quioscos de fichaje', 'd-empresa-quioscos'],
    ['Canal de denuncias', 'd-empresa-canal'],
  ]) {
    await step(`empresa › ${title}`, async () => {
      const part = section(d, title);
      await part.evaluate((el) => el.scrollIntoView({ block: 'center' }), undefined, { timeout: 5000 });
      await shot(d, name, { of: part });
    });
  }
});

await step('informes y coste por obra', async () => {
  await d.goto('reports');
  await d.getByRole('heading', { name: t('Exportación para la gestoría') }).waitFor();
  await shot(d, 'd-informes', { full: true });
  await d.goto('sites');
  await d.getByRole('heading', { name: t('Desglose por ubicación') }).waitFor();
  await shot(d, 'd-coste-obra', { full: true });
});
await elena.context.close();

// ───────────────────────────── Responsable (móvil) ─────────────────────────────
console.log('Responsable en el móvil');
const javier = await enter(/Javier Ortega Ruiz/, phone);
await javier.login();
await step('responsable en el móvil', async () => {
  const j = javier.page;
  await j.getByRole('heading', { name: t('Tu equipo ahora') }).waitFor();
  await shot(j, 'm-responsable-inicio');
  await j.goto('more');
  await j.getByRole('link', { name: t('Equipo') }).waitFor();
  await shot(j, 'm-responsable-mas');
  await j.goto('timesheets');
  await j.getByRole('radio', { name: t(/Pendientes/) }).click();
  await j.getByRole('button', { name: t('Aprobar') }).first().waitFor();
  await shot(j, 'm-responsable-pendientes');
});
await javier.context.close();

await browser.close();
console.log(failures.length ? `\nHan fallado ${failures.length} pasos: ${failures.join(' · ')}` : '\nTodas las capturas hechas.');
process.exit(failures.length ? 1 : 0);
