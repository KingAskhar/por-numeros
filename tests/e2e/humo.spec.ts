import { expect, test, type Page } from '@playwright/test';

/**
 * BMP de 24 bits generado en la prueba: tres franjas verticales de colores puros
 * (imagen propia, sin derechos de terceros). Cada franja produce una zona grande.
 */
function bmpFranjas(ancho: number, alto: number): Buffer {
  const colores: [number, number, number][] = [
    [220, 40, 40],
    [40, 160, 60],
    [30, 70, 200],
  ];
  const fila = Math.ceil((ancho * 3) / 4) * 4;
  const datos = fila * alto;
  const b = Buffer.alloc(54 + datos);
  b.write('BM', 0);
  b.writeUInt32LE(54 + datos, 2);
  b.writeUInt32LE(54, 10);
  b.writeUInt32LE(40, 14);
  b.writeInt32LE(ancho, 18);
  b.writeInt32LE(alto, 22);
  b.writeUInt16LE(1, 26);
  b.writeUInt16LE(24, 28);
  b.writeUInt32LE(datos, 34);
  for (let y = 0; y < alto; y++) {
    for (let x = 0; x < ancho; x++) {
      const [r, g, bl] = colores[Math.floor((x / ancho) * colores.length)];
      const o = 54 + y * fila + x * 3;
      b[o] = bl;
      b[o + 1] = g;
      b[o + 2] = r;
    }
  }
  return b;
}

/** Hace clic en el centro de la franja `i` (0, 1, 2) del tablero. */
async function tocarFranja(page: Page, i: number): Promise<void> {
  const caja = await page.locator('#tablero').boundingBox();
  if (!caja) throw new Error('sin tablero');
  await page.mouse.click(caja.x + caja.width * ((i + 0.5) / 3), caja.y + caja.height / 2);
}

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
  await expect(page.locator('#ocupado')).toBeHidden({ timeout: 20_000 });
  await expect(page.locator('#progreso')).toHaveText(/^0 %/);
  // Por bloques, la vista se acerca sola al primer bloque: se espera a que termine.
  await page.waitForTimeout(1500);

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
  await expect(page.locator('#ocupado')).toBeHidden({ timeout: 20_000 });
  // Se conserva el porcentaje (el bloque mostrado depende del color que se elige al abrir).
  const porcentaje = (progreso ?? '').split(' ')[0];
  await expect(page.locator('#progreso')).toHaveText(new RegExp(`^${porcentaje} %`));
});
