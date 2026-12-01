import { expect, type Page } from '@playwright/test';

/**
 * BMP de 24 bits generado en la prueba: tres franjas verticales de colores puros
 * (imagen propia, sin derechos de terceros). Cada franja produce una zona grande.
 */
export function bmpFranjas(ancho: number, alto: number): Buffer {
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
export async function tocarFranja(page: Page, i: number): Promise<void> {
  const caja = await page.locator('#tablero').boundingBox();
  if (!caja) throw new Error('sin tablero');
  await page.mouse.click(caja.x + caja.width * ((i + 0.5) / 3), caja.y + caja.height / 2);
}

/**
 * Pinta al menos una zona sin suponer qué número sale primero: toca la franja; si no pintó,
 * elige el color que indica el aviso («Esa zona es el número N») y vuelve a tocar.
 */
export async function pintarUnaZona(page: Page): Promise<void> {
  const progreso = page.locator('#progreso');
  await tocarFranja(page, 0);
  await page.waitForTimeout(300);
  if (!/^0 %/.test((await progreso.textContent()) ?? '')) return;
  const aviso = (await page.locator('#aviso').textContent()) ?? '';
  const numero = /número (\d+)/.exec(aviso)?.[1];
  if (!numero) throw new Error(`el toque no pintó ni mostró aviso (${aviso})`);
  await page.getByRole('button', { name: new RegExp(`^Color ${numero},`) }).click();
  await tocarFranja(page, 0);
}

/** Espera a que la lámina esté lista para pintar (la bandeja de colores solo existe entonces). */
export async function esperarLamina(page: Page): Promise<void> {
  await expect(page.locator('#bandeja .swatch').first()).toBeVisible({ timeout: 30_000 });
  await expect(page.locator('#ocupado')).toBeHidden();
}
