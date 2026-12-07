import { expect, test } from '@playwright/test';
import { bmpFranjas, esperarLamina } from './ayudas';

test('la lupa lleva a una zona pendiente y se acaba a las 2 ayudas', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Saltar' }).click();
  await page.getByRole('link', { name: 'Crear mi primera lámina' }).click();
  await page
    .locator('#archivo')
    .setInputFiles({ name: 'franjas.bmp', mimeType: 'image/bmp', buffer: bmpFranjas(300, 200) });
  await page.getByRole('button', { name: 'Generar lámina' }).click();
  await esperarLamina(page);

  const lupa = page.locator('#zLupa');
  await expect(lupa.locator('.insignia')).toHaveText('2');
  await lupa.click();
  await expect(lupa.locator('.insignia')).toHaveText('1');
  await lupa.click();
  await expect(lupa.locator('.insignia')).toHaveText('0');
  await expect(lupa).toHaveClass(/agotado/);
  await lupa.click();
  await expect(page.locator('#aviso')).toContainText('Ya usaste las ayudas');
  // La varita solo aparece en modo desarrollador.
  await expect(page.locator('#zVarita')).toBeHidden();
  await expect(page.locator('#zPintarTodo')).toBeHidden();
  await expect(page.locator('#zBomba')).toHaveCount(0);
});
