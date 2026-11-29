/**
 * Monta los tres manuales, uno por perfil (HTML) y los imprime en PDF con Chromium.
 *
 *   node docs/manuales/generar.mjs                  (español)
 *   MANUAL_LANG=en node docs/manuales/generar.mjs   (inglés: user-guide-*.pdf, con capturas/en/)
 *
 * El texto está en contenido/, las capturas en capturas/ (las hace capturas.mjs) y el diseño en manual.css.
 */
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { LANG } from './idioma.mjs';
import { sinTraducir } from './contenido/piezas.mjs';

const { capitulosTrabajador } = await import(LANG === 'en' ? './contenido/en/trabajador.mjs' : './contenido/trabajador.mjs');
const { capitulosGestion } = await import(LANG === 'en' ? './contenido/en/responsable.mjs' : './contenido/responsable.mjs');

const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(join(here, '../../apps/e2e/package.json'));
const { chromium } = require('@playwright/test');

const DEMO = 'https://arcode.es/HR-core/demo';
const edition = new Intl.DateTimeFormat(LANG === 'en' ? 'en-GB' : 'es-ES', { month: 'long', year: 'numeric' }).format(new Date());

/** Textos fijos de la portada, el índice y la contraportada. */
const TXT = LANG === 'en'
  ? { chapter: 'Chapter', contents: 'Contents', tagline: 'Time tracking, expenses and documents', edition: `${edition} edition`, demo: 'Demo',
      back1: 'Try it without signing up at', back2: 'The screenshots in this guide were taken on that demo, with fictitious data.', back3: 'More information and pricing at', back4: 'A product by ARcode' }
  : { chapter: 'Capítulo', contents: 'Contenido', tagline: 'Control horario, gastos y documentos', edition: `Edición de ${edition}`, demo: 'Demo',
      back1: 'Pruébalo sin registrarte en', back2: 'Las capturas de este manual están hechas sobre esa demo, con datos ficticios.', back3: 'Más información y tarifas en', back4: 'Un producto de ARcode' };

const manualsEs = [
  {
    file: 'manual-trabajadores',
    kind: 'Manual para trabajadores',
    title: 'Tu jornada, tus gastos y tus documentos, en el móvil',
    intro: 'Cómo fichar, consultar tu horario, pedir vacaciones, enviar gastos y firmar documentos con HR-Core.',
    parts: [{ chapters: capitulosTrabajador }],
  },
  {
    file: 'manual-responsables',
    kind: 'Manual para responsables',
    title: 'Gestionar el equipo con HR-Core',
    intro: 'Validar jornadas, planificar turnos, aprobar ausencias y gastos, enviar documentos y nóminas, y sacar los informes de tu equipo.',
    parts: [
      { name: 'Primera parte', title: 'El día a día de cualquier persona', lead: 'Lo que hace toda la plantilla, también quien gestiona: fichar, horario, ausencias, gastos y documentos.', chapters: capitulosTrabajador },
      { name: 'Segunda parte', title: 'Gestionar el equipo', lead: 'Lo que añade el perfil de Responsable.', chapters: capitulosGestion.filter((c) => c.id !== 'empresa') },
    ],
  },
  {
    file: 'manual-administracion',
    kind: 'Manual para administración',
    title: 'Gestionar el equipo y la empresa con HR-Core',
    intro: 'Validar jornadas, planificar turnos, aprobar ausencias y gastos, enviar documentos y nóminas, y configurar la empresa.',
    parts: [
      { name: 'Primera parte', title: 'El día a día de cualquier persona', lead: 'Lo que hace toda la plantilla, también quien gestiona: fichar, horario, ausencias, gastos y documentos.', chapters: capitulosTrabajador },
      { name: 'Segunda parte', title: 'Gestionar el equipo y la empresa', lead: 'Lo que añaden los perfiles de Responsable y Administración.', chapters: capitulosGestion },
    ],
  },
];

const manualsEn = [
  {
    file: 'user-guide-staff',
    kind: 'Guide for staff',
    title: 'Your workday, expenses and documents, on your phone',
    intro: 'How to clock in, check your schedule, request holidays, send expenses and sign documents with HR-Core.',
    parts: [{ chapters: capitulosTrabajador }],
  },
  {
    file: 'user-guide-managers',
    kind: 'Guide for managers',
    title: 'Managing your team with HR-Core',
    intro: "Approving workdays, planning shifts, approving time off and expenses, sending documents and payslips, and getting your team's reports.",
    parts: [
      { name: 'Part one', title: 'Everyday use for everyone', lead: 'What all staff do, including managers: clocking in, schedule, time off, expenses and documents.', chapters: capitulosTrabajador },
      { name: 'Part two', title: 'Managing the team', lead: 'What the Manager role adds.', chapters: capitulosGestion.filter((c) => c.id !== 'empresa') },
    ],
  },
  {
    file: 'user-guide-admins',
    kind: 'Guide for administrators',
    title: 'Managing your team and company with HR-Core',
    intro: 'Approving workdays, planning shifts, approving time off and expenses, sending documents and payslips, and setting up the company.',
    parts: [
      { name: 'Part one', title: 'Everyday use for everyone', lead: 'What all staff do, including managers: clocking in, schedule, time off, expenses and documents.', chapters: capitulosTrabajador },
      { name: 'Part two', title: 'Managing the team and the company', lead: 'What the Manager and Admin roles add.', chapters: capitulosGestion },
    ],
  },
];

const manuals = LANG === 'en' ? manualsEn : manualsEs;

function build(manual) {
  const all = manual.parts.flatMap((p) => p.chapters);
  const number = new Map(all.map((c, i) => [c.id, i + 1]));
  const ref = (html) =>
    html.replace(/\{\{cap:([\w-]+)\}\}/g, (_, id) => {
      if (!number.has(id)) throw new Error(`${manual.file}: no existe el capítulo «${id}»`);
      return number.get(id);
    });

  const index = manual.parts
    .map(
      (part) =>
        (part.name ? `<p class="parte">${part.name} · ${part.title}</p>` : '') +
        `<ol>${part.chapters
          .map((c) => `<li><a href="#${c.id}"><span class="n">${number.get(c.id)}</span><span class="t">${c.title}</span><span class="d">${c.lead}</span></a></li>`)
          .join('')}</ol>`,
    )
    .join('');

  const body = manual.parts
    .map(
      (part) =>
        (part.name ? `<section class="separador"><span>${part.name}</span><h2>${part.title}</h2><p>${part.lead}</p></section>` : '') +
        part.chapters
          .map(
            (c) =>
              `<section class="capitulo" id="${c.id}"><header><span class="n">${TXT.chapter} ${number.get(c.id)}</span><h2>${c.title}</h2><p>${c.lead}</p></header>${ref(c.html)}</section>`,
          )
          .join(''),
    )
    .join('');

  return `<!doctype html>
<html lang="${LANG}">
<head>
<meta charset="utf-8">
<title>HR-Core · ${manual.kind}</title>
<link rel="stylesheet" href="manual.css">
</head>
<body>
<section class="portada">
  <div class="logo"><img src="../../apps/web/public/icon-192.png" alt="">HR-Core</div>
  <p class="tipo">${manual.kind}</p>
  <h1>${manual.title}</h1>
  <p class="entrada">${manual.intro}</p>
  <div class="pie"><div><b>${TXT.tagline}</b>${TXT.edition}</div><div><b>${TXT.demo}</b>${DEMO.replace('https://', '')}</div></div>
</section>
<section class="indice"><h2>${TXT.contents}</h2>${index}</section>
${body}
<section class="contra">
  <img src="../../apps/web/public/icon-192.png" alt="">
  <h2>HR-Core</h2>
  <p>${TXT.back1} <a href="${DEMO}">${DEMO.replace('https://', '')}</a><br>${TXT.back2}</p>
  <p>${TXT.back3} <a href="https://arcode.es/HR-core${LANG === 'en' ? '/en/' : ''}">arcode.es/HR-core${LANG === 'en' ? '/en' : ''}</a><br>${TXT.back4} · <a href="https://arcode.es">arcode.es</a></p>
</section>
</body>
</html>`;
}

const browser = await chromium.launch();
for (const manual of manuals) {
  const html = join(here, `${manual.file}.html`);
  writeFileSync(html, build(manual));
  const page = await browser.newPage();
  await page.goto(pathToFileURL(html).href, { waitUntil: 'networkidle' });
  await page.pdf({ path: join(here, `${manual.file}.pdf`), preferCSSPageSize: true, printBackground: true, tagged: true, outline: true });
  await page.close();
  console.log(`✓ ${manual.file}.pdf`);
}
await browser.close();
if (sinTraducir.size) console.log(`Textos de la interfaz sin traducción (revísalos): ${[...sinTraducir].join(' | ')}`);
