import { expect, test } from '@playwright/test';
import { company } from './helpers';

test('calendario: activar la dirección privada y suscribirse a los turnos', async ({ browser }) => {
  const { worker } = await company(browser);
  await worker.goto('/settings');
  await worker.getByRole('button', { name: 'Activar el calendario' }).click();
  const field = worker.getByLabel('Dirección para suscribirte');
  await expect(field).toHaveValue(/\/api\/v1\/calendar\/.+\.ics$/);
  const url = await field.inputValue();
  await expect(worker.getByRole('link', { name: 'Abrir en mi calendario' })).toHaveAttribute('href', url.replace(/^https?:/, 'webcal:'));

  // Lo que descarga un calendario: un .ics válido, sin sesión.
  const res = await worker.request.get(url);
  expect(res.status()).toBe(200);
  expect(res.headers()['content-type']).toBe('text/calendar; charset=utf-8');
  expect(await res.text()).toMatch(/^BEGIN:VCALENDAR\r\n/);

  // Una dirección nueva anula la anterior.
  await worker.getByRole('button', { name: 'Generar una dirección nueva' }).click();
  await worker.getByRole('button', { name: 'Sí, generar otra' }).click();
  await expect(field).not.toHaveValue(url);
  expect((await worker.request.get(url)).status()).toBe(404);
});
