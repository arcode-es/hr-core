import { expect, test } from '@playwright/test';
import { apiCall, company } from './helpers';

/** Mañana a las hh:00, hora local del navegador. */
const tomorrowAt = (hh: number): string => {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  d.setHours(hh, 0, 0, 0);
  return d.toISOString();
};

/** Si mañana cae en la semana siguiente (hoy es domingo), avanza el cuadrante una semana. */
const toTomorrowWeek = async (page: import('@playwright/test').Page): Promise<void> => {
  if (new Date().getDay() === 0) await page.getByRole('button', { name: 'Siguiente', exact: true }).click();
};

test('cambio de turno y disponibilidad: el empleado marca cuándo no puede y propone un cambio que se acepta', async ({ browser }) => {
  const { boss, worker, orgId, workerId, bossPerson } = await company(browser);
  await apiCall(boss, 'POST', '/shifts', { shifts: [{ userId: workerId, start: tomorrowAt(8), end: tomorrowAt(14) }] }, orgId);
  await apiCall(boss, 'POST', '/shifts/publish', { from: tomorrowAt(0), to: tomorrowAt(23) }, orgId);

  // Disponibilidad: mañana por la tarde no puede (el formulario propone mañana).
  await worker.goto('/schedule');
  await worker.getByRole('button', { name: 'Marcar' }).click();
  const sheet = worker.getByRole('dialog');
  await sheet.getByLabel('Todo el día').uncheck();
  await sheet.getByLabel('Desde').fill('16:00');
  await sheet.getByLabel('Hasta').fill('20:00');
  await sheet.getByLabel('Motivo (opcional)').fill('Clase');
  await sheet.getByRole('button', { name: 'Guardar' }).click();
  await expect(worker.getByText('16:00–20:00 · Clase')).toBeVisible();

  // Propone ceder su turno de mañana a la responsable.
  await toTomorrowWeek(worker);
  await worker.getByRole('button', { name: /Proponer un cambio del turno de las/ }).click();
  const swap = worker.getByRole('dialog');
  await swap.getByLabel('Compañero').selectOption({ label: bossPerson.name });
  await expect(swap.getByLabel('Qué le propones')).toHaveValue('');
  await swap.getByLabel('Mensaje (opcional)').fill('Tengo médico');
  await swap.getByRole('button', { name: 'Enviar propuesta' }).click();
  await expect(worker.getByText('Propuesta enviada').first()).toBeVisible();
  await expect(worker.getByText('Espera al compañero')).toBeVisible();

  // La responsable la ve en su agenda y la acepta; queda pendiente de aprobar por otra persona.
  await boss.goto('/schedule');
  await boss.getByRole('radio', { name: 'Mi horario' }).click();
  await expect(boss.getByText(/te propone un cambio/)).toBeVisible();
  await boss.getByRole('button', { name: 'Aceptar' }).click();
  await expect(boss.getByText('Espera aprobación')).toBeVisible();

  // En el cuadrante se ve cuándo no puede el empleado.
  await boss.getByRole('radio', { name: 'Cuadrante' }).click();
  await toTomorrowWeek(boss);
  await expect(boss.getByText('No disponible · 16:00–20:00').first()).toBeAttached();
});
