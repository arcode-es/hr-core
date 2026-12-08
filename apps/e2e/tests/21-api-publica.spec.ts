import { expect, test } from '@playwright/test';
import { company } from './helpers';

const API = 'http://localhost:3000/api/v1';

test('API pública: administración crea una clave de lectura, la usa y la revoca', async ({ browser, request }) => {
  const { boss } = await company(browser);

  await boss.goto('/company');
  await boss.getByRole('button', { name: 'Crear una clave' }).click();
  await boss.getByLabel('Nombre de la clave').fill('ERP de pruebas');
  await boss.getByRole('button', { name: 'Crear la clave' }).click();
  const token = (await boss.getByTestId('api-key-token').innerText()).trim();
  expect(token).toMatch(/^hrc_[A-Za-z0-9]{8}_/);
  await boss.getByRole('button', { name: 'Ya la he guardado' }).click();
  await expect(boss.getByText('ERP de pruebas')).toBeVisible();
  await expect(boss.getByText('Sin usar todavía')).toBeVisible();

  // La clave lee la plantilla de su empresa y no puede escribir.
  const members = await request.get(`${API}/members`, { headers: { Authorization: `Bearer ${token}` } });
  expect(members.status()).toBe(200);
  const write = await request.post(`${API}/departments`, { headers: { Authorization: `Bearer ${token}` }, data: { name: 'Almacén' } });
  expect(write.status()).toBe(403);

  await boss.reload();
  await expect(boss.getByText(/Último uso/)).toBeVisible();

  // Revocar: deja de funcionar al momento.
  boss.once('dialog', (d) => void d.accept());
  await boss.getByRole('button', { name: 'Revocar la clave ERP de pruebas' }).click();
  await expect(boss.getByText('Revocada')).toBeVisible();
  const after = await request.get(`${API}/members`, { headers: { Authorization: `Bearer ${token}` } });
  expect(after.status()).toBe(401);
});
