import { expect, test } from '@playwright/test';
import { bmpFranjas, esperarLamina, tocarFranja } from './ayudas';

test('generar, pintar bien y mal, recargar y conservar el progreso', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Mis láminas' })).toBeVisible();
  // La primera vez aparece la guía; se cierra y no vuelve a salir.
  await expect(page.getByRole('heading', { name: 'Elige una foto' })).toBeVisible();
  await page.getByRole('button', { name: 'Saltar' }).click();
  await page.getByRole('link', { name: 'Crear mi primera lámina' }).click();

  await page.locator('#archivo').setInputFiles({
    name: 'franjas.bmp',
    mimeType: 'image/bmp',
    buffer: bmpFranjas(300, 200),
  });
  await expect(page.getByRole('button', { name: 'Generar lámina' })).toBeEnabled();
  await page.getByRole('button', { name: 'Generar lámina' }).click();

  await expect(page.locator('#juego')).toBeVisible();
  await esperarLamina(page);
  await expect(page.locator('#progreso')).toHaveText(/^0 %/);

  // La paleta va de oscuro a claro: el color 1 (elegido al empezar) es la franja azul, a la derecha.
  // Zona incorrecta (franja roja) → aviso con su número y sin pintar.
  await tocarFranja(page, 0);
  await expect(page.locator('#aviso')).toContainText(/Esa zona es el número \d+/);
  await expect(page.locator('#progreso')).toHaveText(/^0 %/);

  // Zona correcta: se elige el número que indicó el aviso y se toca la misma franja.
  const texto = (await page.locator('#aviso').textContent()) ?? '';
  const numero = /número (\d+)/.exec(texto)?.[1];
  await page.getByRole('button', { name: new RegExp(`^Color ${numero},`) }).click();
  await tocarFranja(page, 0);
  await expect(page.locator('#progreso')).not.toHaveText(/^0 %/);
  const progreso = await page.locator('#progreso').textContent();

  // Esperar al guardado diferido y recargar.
  await page.waitForTimeout(1200);
  await page.reload();
  await esperarLamina(page);
  // Se conserva el porcentaje.
  const porcentaje = (progreso ?? '').split(' ')[0];
  await expect(page.locator('#progreso')).toHaveText(new RegExp(`^${porcentaje} %`));
});
