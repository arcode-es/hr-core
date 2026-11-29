import { expect, test } from '@playwright/test';
import { currentStep, totpCode } from '../../api/src/auth/mfa/totp';
import { apiCall, company, PASSWORD } from './helpers';

test('doble factor: activarlo, entrar con el código y la exigencia de la empresa', async ({ browser }) => {
  const { boss, worker, bossPerson, orgId, workerId } = await company(browser);

  // 1. La responsable lo activa en Ajustes con la clave que muestra la app.
  await boss.goto('/settings');
  await boss.getByRole('button', { name: 'Activar el doble factor' }).click();
  await expect(boss.getByRole('img', { name: 'Código QR para añadir HR-Core a tu app de códigos' })).toBeVisible();
  const secret = (await boss.getByTestId('mfa-secret').innerText()).trim();
  await boss.getByLabel('Código de 6 cifras').fill(totpCode(secret, currentStep()));
  await boss.getByRole('button', { name: 'Confirmar y activar' }).click();
  await expect(boss.getByText('Doble factor activado.')).toBeVisible();
  await expect(boss.getByRole('list', { name: 'Códigos de recuperación de HR-Core' }).getByRole('listitem')).toHaveCount(10);
  await boss.getByRole('button', { name: 'Ya los he guardado' }).click();
  await expect(boss.getByText('Activo', { exact: true })).toBeVisible();

  // 2. Al volver a entrar se pide el código; uno erróneo se explica.
  await boss.getByRole('button', { name: 'Cerrar sesión' }).click();
  await boss.getByLabel('Correo electrónico').fill(bossPerson.email);
  await boss.getByLabel('Contraseña', { exact: true }).fill(PASSWORD);
  await boss.getByRole('button', { name: 'Entrar' }).click();
  await expect(boss.getByRole('heading', { name: 'Código de verificación' })).toBeVisible();
  await boss.getByLabel('Código de la app o de recuperación').fill('000000');
  await boss.getByRole('button', { name: 'Verificar y entrar' }).click();
  await expect(boss.getByText('El código no es correcto o ya se ha usado.')).toBeVisible();
  // El código del paso siguiente: el de activación ya se usó y no vale otra vez.
  await boss.getByLabel('Código de la app o de recuperación').fill(totpCode(secret, currentStep() + 1));
  await boss.getByRole('button', { name: 'Verificar y entrar' }).click();
  await expect(boss.getByRole('heading', { name: /Marta/ })).toBeVisible();

  // 3. La empresa lo exige a administración y responsables.
  await boss.goto('/company');
  await boss.getByRole('switch', { name: /Exigir doble factor a administración y responsables/ }).check({ force: true });
  await boss.getByRole('button', { name: 'Guardar cambios' }).first().click();
  await expect(boss.getByText('Ajustes de empresa guardados')).toBeVisible();

  // 4. Luis pasa a responsable: sin doble factor, lo único que puede hacer es configurarlo.
  const members = await apiCall<{ id: string; userId: string }[]>(boss, 'GET', '/members', undefined, orgId);
  await apiCall(boss, 'PATCH', `/members/${members.find((m) => m.userId === workerId)!.id}`, { role: 'MANAGER' }, orgId);
  await worker.goto('/schedule');
  await expect(worker.getByRole('heading', { name: 'Configura el doble factor' })).toBeVisible();
  await worker.getByRole('button', { name: 'Activar el doble factor' }).click();
  const workerSecret = (await worker.getByTestId('mfa-secret').innerText()).trim();
  await worker.getByLabel('Código de 6 cifras').fill(totpCode(workerSecret, currentStep()));
  await worker.getByRole('button', { name: 'Confirmar y activar' }).click();
  await worker.getByRole('button', { name: 'Ya los he guardado' }).click();
  await expect(worker.getByRole('heading', { name: 'Configura el doble factor' })).toBeHidden();
});
