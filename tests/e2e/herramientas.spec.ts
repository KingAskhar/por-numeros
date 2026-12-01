import { expect, test } from '@playwright/test';
import { bmpFranjas, esperarLamina } from './ayudas';

test('las ayudas (varita) pintan un número completo y se acaban a las 2', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Saltar' }).click();
  await page.getByRole('link', { name: 'Crear mi primera lámina' }).click();
  await page
    .locator('#archivo')
    .setInputFiles({ name: 'franjas.bmp', mimeType: 'image/bmp', buffer: bmpFranjas(300, 200) });
  await page.getByRole('button', { name: 'Generar lámina' }).click();
  await esperarLamina(page);

  const varita = page.locator('#zVarita');
  await expect(varita.locator('.insignia')).toHaveText('2');

  // 1.ª ayuda: el número elegido queda completo.
  await varita.click();
  await expect(varita.locator('.insignia')).toHaveText('1');
  await expect(page.locator('#progreso')).not.toHaveText(/^0 %/);

  // 2.ª ayuda, con otro número pendiente.
  await page.locator('#bandeja .swatch:not(.done):not(.saliendo)').first().click();
  await varita.click();
  await expect(varita.locator('.insignia')).toHaveText('0');
  await expect(page.locator('#zBomba')).toHaveClass(/agotado/);

  // 3.ª: ya no quedan.
  await page.locator('#bandeja .swatch:not(.done):not(.saliendo)').first().click();
  await varita.click();
  await expect(page.locator('#aviso')).toContainText('Ya usaste las ayudas');
});
