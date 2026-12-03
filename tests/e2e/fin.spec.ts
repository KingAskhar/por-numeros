import { expect, test, type Page } from '@playwright/test';
import { bmpFranjas, esperarLamina } from './ayudas';

/** Pinta toda la lámina tocando una rejilla de puntos; si el toque falla, elige el número del aviso. */
async function pintarTodo(page: Page): Promise<void> {
  const progreso = page.locator('#progreso');
  const aviso = page.locator('#aviso');
  for (let vuelta = 0; vuelta < 3; vuelta++) {
    for (let fy = 0; fy < 5; fy++) {
      for (let fx = 0; fx < 9; fx++) {
        if (/^100 %/.test((await progreso.textContent()) ?? '')) return;
        const caja = await page.locator('#tablero').boundingBox();
        if (!caja) throw new Error('sin tablero');
        const x = caja.x + caja.width * ((fx + 0.5) / 9);
        const y = caja.y + caja.height * ((fy + 0.5) / 5);
        const antes = await progreso.textContent();
        await aviso.evaluate((n) => (n.textContent = ''));
        await page.mouse.click(x, y);
        await page.waitForTimeout(80);
        if ((await progreso.textContent()) !== antes) continue;
        const numero = /número (\d+)/.exec((await aviso.textContent()) ?? '')?.[1];
        if (!numero) continue;
        await page.getByRole('button', { name: new RegExp(`^Color ${numero},`) }).click();
        await page.mouse.click(x, y);
        await page.waitForTimeout(80);
      }
    }
  }
}

test('al terminar pregunta por la repetición y el menú queda abajo, también al compartir y al reabrir', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Saltar' }).click();
  await page.getByRole('link', { name: 'Crear mi primera lámina' }).click();
  await page.locator('#archivo').setInputFiles({
    name: 'franjas.bmp',
    mimeType: 'image/bmp',
    buffer: bmpFranjas(300, 200),
  });
  await page.getByRole('button', { name: 'Generar lámina' }).click();
  await esperarLamina(page);

  await pintarTodo(page);
  await expect(page.locator('#progreso')).toHaveText(/^100 %/);

  // Primero la pregunta, con el panel abajo del tablero (no encima).
  const panel = page.locator('#panelFin');
  await expect(panel).toBeVisible();
  await expect(page.getByText('¿Quieres ver cómo la pintaste?')).toBeVisible();
  // El panel sube y la imagen se reencuadra con una transición: se espera a que se acomoden.
  await expect
    .poll(async () => {
      const cajaPanel = await panel.boundingBox();
      const cajaTablero = await page.locator('#tablero').boundingBox();
      return cajaTablero!.y + cajaTablero!.height - (cajaPanel!.y + 1);
    })
    .toBeLessThanOrEqual(0);

  await page.getByRole('button', { name: 'Ahora no' }).click();
  await expect(page.getByRole('button', { name: 'Ver cómo la pintaste' })).toBeVisible();

  // Compartir (sin menú del sistema, descarga) no cierra el menú.
  const descarga = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Compartir' }).click();
  await descarga;
  await expect(page.getByRole('button', { name: 'Volver a mis láminas' })).toBeVisible();

  // Al reabrir una lámina terminada, el menú aparece directo.
  await page.waitForTimeout(800);
  await page.reload();
  await expect(page.getByRole('button', { name: 'Ver cómo la pintaste' })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText('¿Quieres ver cómo la pintaste?')).toBeHidden();
});
