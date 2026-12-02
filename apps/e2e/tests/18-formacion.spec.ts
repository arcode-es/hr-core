import { expect, test } from '@playwright/test';
import { company } from './helpers';

const inDays = (n: number): string => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);

test('formación y certificados: la empresa registra uno que caduca pronto y la persona lo ve', async ({ browser }) => {
  const { boss, worker, workerPerson } = await company(browser);

  await boss.goto('/credentials');
  await expect(boss.getByRole('heading', { name: 'Formación y certificados' })).toBeVisible();
  await boss.getByRole('button', { name: 'Registrar' }).click();
  const dialog = boss.getByRole('dialog');
  await dialog.getByLabel('Persona').selectOption({ label: workerPerson.name });
  await dialog.getByLabel('Tipo').selectOption({ label: 'Reconocimiento médico' });
  await dialog.getByLabel('Nombre').fill('Reconocimiento médico anual');
  await dialog.getByLabel('Caduca el').fill(inDays(10));
  await dialog.getByRole('button', { name: 'Guardar cambios' }).click();
  await expect(boss.getByText('Registrado')).toBeVisible();
  await expect(boss.getByText('Reconocimiento médico anual')).toBeVisible();
  await expect(boss.getByText('Caduca pronto', { exact: true }).first()).toBeVisible();

  // Renovar: el nuevo sustituye al anterior.
  await boss.getByRole('button', { name: 'Renovar' }).click();
  await boss.getByRole('dialog').getByLabel('Caduca el').fill(inDays(400));
  await boss.getByRole('dialog').getByRole('button', { name: 'Guardar cambios' }).click();
  await expect(boss.getByText('Renovado')).toBeVisible();
  await expect(boss.getByText('Al día', { exact: true }).first()).toBeVisible();
  await expect(boss.getByText('Reconocimiento médico anual')).toHaveCount(1);

  await worker.goto('/credentials');
  await expect(worker.getByText('Reconocimiento médico anual')).toBeVisible();
  await expect(worker.getByRole('button', { name: 'Registrar' })).toHaveCount(0);
});
