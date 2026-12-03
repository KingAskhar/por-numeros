import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';
import { bmpFranjas, esperarLamina, pintarUnaZona } from './ayudas';

test('exportar una lámina, borrarla e importarla conserva el progreso', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Saltar' }).click();
  await page.getByRole('link', { name: 'Crear mi primera lámina' }).click();
  await page
    .locator('#archivo')
    .setInputFiles({ name: 'franjas.bmp', mimeType: 'image/bmp', buffer: bmpFranjas(300, 200) });
  await page.getByRole('button', { name: 'Generar lámina' }).click();
  await esperarLamina(page);
  await expect(page.locator('#progreso')).toHaveText(/^0 %/);

  await pintarUnaZona(page);
  await expect(page.locator('#progreso')).not.toHaveText(/^0 %/);
  const progreso = ((await page.locator('#progreso').textContent()) ?? '').split(' ')[0];

  // Exporta la copia.
  await page.getByRole('button', { name: 'Descargar' }).click();
  // A medias, la imagen terminada no se ofrece: el final es sorpresa.
  await expect(page.getByRole('button', { name: /Imagen terminada/ })).toBeHidden();
  const descarga = page.waitForEvent('download');
  await page.getByRole('button', { name: /Copia para seguir en otro dispositivo/ }).click();
  const archivo = await (await descarga).path();
  expect(archivo).toBeTruthy();
  const contenido = await readFile(archivo as string);

  // Borra la lámina (está a medias, así que aparece en «En proceso»).
  await page.goto('/#/');
  await page.getByRole('link', { name: 'En proceso' }).click();
  await page.getByRole('button', { name: /^Eliminar / }).click();
  await page.getByRole('button', { name: 'Eliminar', exact: true }).click();
  await page.getByRole('link', { name: 'Subidos' }).click();
  await expect(page.getByRole('link', { name: 'Crear mi primera lámina' })).toBeVisible();

  // La importa y la abre: el progreso sigue ahí.
  await page.locator('.importar input').setInputFiles({
    name: 'franjas.pornumeros.json',
    mimeType: 'application/json',
    buffer: contenido,
  });
  await expect(page.locator('#aviso')).toContainText('Se importó 1 lámina');
  await page.getByRole('link', { name: 'En proceso' }).click();
  await page.getByRole('link', { name: /^Abrir franjas/ }).click();
  await esperarLamina(page);
  await expect(page.locator('#progreso')).toHaveText(new RegExp(`^${progreso} %`));
});
