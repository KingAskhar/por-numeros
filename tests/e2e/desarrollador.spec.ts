import { expect, test, type Page } from '@playwright/test';
import { bmpFranjas, esperarLamina } from './ayudas';

async function tocarVersion7Veces(page: Page): Promise<void> {
  const version = page.getByText(/^Por números · procesador v\d+/);
  for (let i = 0; i < 7; i++) await version.click();
}

test('el modo desarrollador se activa y desactiva con 7 toques, y sus herramientas terminan la lámina', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Saltar' }).click();

  // Activar: aparece la sección «Desarrollador».
  await page.goto('/#/configuracion');
  await expect(page.getByRole('heading', { name: 'Desarrollador' })).toBeHidden();
  await tocarVersion7Veces(page);
  await expect(page.locator('#aviso')).toContainText('Modo desarrollador activado');
  await expect(page.getByRole('heading', { name: 'Desarrollador' })).toBeVisible();

  // En el tablero: la varita pinta todo el número elegido y «Pintar todo» termina la lámina.
  await page.goto('/#/');
  await page.getByRole('link', { name: 'Crear mi primera lámina' }).click();
  await page
    .locator('#archivo')
    .setInputFiles({ name: 'franjas.bmp', mimeType: 'image/bmp', buffer: bmpFranjas(300, 200) });
  await page.getByRole('button', { name: 'Generar lámina' }).click();
  await esperarLamina(page);
  await expect(page.locator('#progreso')).toHaveText(/^0 %/);
  await page.locator('#zVarita').click();
  await expect(page.locator('#progreso')).not.toHaveText(/^0 %/);
  await page.locator('#zPintarTodo').click();
  await expect(page.locator('#progreso')).toHaveText(/^100 %/);
  await expect(page.getByText('¿Quieres ver cómo la pintaste?')).toBeVisible();

  // Desactivar: 7 toques otra vez esconden la sección y los botones.
  await page.goto('/#/configuracion');
  await tocarVersion7Veces(page);
  await expect(page.locator('#aviso')).toContainText('Modo desarrollador desactivado');
  await expect(page.getByRole('heading', { name: 'Desarrollador' })).toBeHidden();
  await page.goto('/#/nueva');
  await page
    .locator('#archivo')
    .setInputFiles({ name: 'franjas.bmp', mimeType: 'image/bmp', buffer: bmpFranjas(300, 200) });
  await page.getByRole('button', { name: 'Generar lámina' }).click();
  await esperarLamina(page);
  await expect(page.locator('#zVarita')).toBeHidden();
  await expect(page.locator('#zPintarTodo')).toBeHidden();
});
