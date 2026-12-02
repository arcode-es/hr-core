import { expect, test } from '@playwright/test';
import { company } from './helpers';

test('canal de denuncias: se activa, se envía una comunicación anónima y se conversa con el código', async ({ browser }) => {
  const { boss, worker, bossPerson } = await company(browser);

  // Administración lo activa y se designa responsable.
  await boss.goto('/company');
  await boss.getByRole('switch', { name: /Activar el canal/ }).check({ force: true });
  await boss.getByRole('checkbox', { name: bossPerson.name }).check();
  await boss.getByRole('button', { name: 'Guardar el canal' }).click();
  await expect(boss.getByText('Dirección pública del canal')).toBeVisible();

  // Un empleado llega desde el menú a la página pública y envía una comunicación anónima.
  await worker.goto('/canal');
  await expect(worker.getByRole('heading', { name: 'Canal de denuncias' })).toBeVisible();
  const send = worker.getByRole('button', { name: 'Enviar comunicación' });
  await expect(send).toBeDisabled();
  await worker.getByLabel('Sobre qué trata').selectOption({ label: 'Seguridad y salud en el trabajo' });
  await worker.getByLabel('Qué ha pasado').fill('En la obra de Paterna se trabaja en el tejado sin arnés desde hace una semana.');
  await send.click();
  const code = (await worker.getByTestId('channel-code').innerText()).trim();
  expect(code).toMatch(/^[A-Z2-7]{5}(-[A-Z2-7]{5}){3}$/);

  // La responsable la lee, acusa recibo y pregunta.
  await boss.goto('/whistleblowing');
  await boss.getByRole('button', { name: /CD-\d{4}-0001/ }).click();
  await expect(boss.getByText('sin arnés')).toBeVisible();
  await boss.getByRole('button', { name: 'Acusar recibo' }).click();
  await expect(boss.getByText('Acuse de recibo enviado').first()).toBeVisible();
  await boss.getByLabel('Escribir a la persona informante').fill('¿Qué días exactamente?');
  await boss.getByRole('button', { name: 'Enviar', exact: true }).click();
  await expect(boss.getByText('Mensaje enviado')).toBeVisible();

  // La persona informante consulta con su código, lee la pregunta y responde.
  await worker.getByRole('radio', { name: 'Consultar con mi código' }).click();
  await worker.getByLabel('Código de seguimiento').fill(code.toLowerCase());
  await worker.getByRole('button', { name: 'Consultar' }).click();
  await expect(worker.getByText('¿Qué días exactamente?')).toBeVisible();
  await worker.getByLabel('Añadir información o responder').fill('Lunes y martes.');
  await worker.getByRole('button', { name: 'Enviar', exact: true }).click();
  await expect(worker.getByText('Lunes y martes.')).toBeVisible();

  // Libro-registro, sin el contenido.
  await boss.goto('/whistleblowing');
  await boss.getByRole('radio', { name: 'Libro-registro' }).click();
  await expect(boss.getByText('Mensaje de la persona informante')).toBeVisible();
  await expect(boss.getByText('sin arnés')).toHaveCount(0);
});
