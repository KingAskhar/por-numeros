import { rgbaALab } from '../core/color';
import { esDibujoParaColorear } from '../core/dibujo';
import { dimensionesTrabajo } from '../core/pipeline';

/** La imagen escalada a W×H sobre fondo blanco, en RGBA. */
export function rasterizar(bmp: ImageBitmap, W: number, H: number): Uint8ClampedArray {
  const lienzo = new OffscreenCanvas(W, H);
  const ctx = lienzo.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('OffscreenCanvas 2D no disponible');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, W, H);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bmp, 0, 0, W, H);
  return ctx.getImageData(0, 0, W, H).data;
}

export interface VistaPrevia {
  px: Uint8ClampedArray;
  W: number;
  H: number;
  /** ¿es un dibujo de líneas en blanco y negro (libro para colorear)? */
  esDibujo: boolean;
}

/**
 * Vista previa pequeña (la resolución de «fácil») para decidir cómo procesar la imagen.
 * La usan el worker y la pantalla de nueva lámina, así las dos llegan a la misma conclusión.
 */
export function vistaPrevia(bmp: ImageBitmap): VistaPrevia {
  const { W, H } = dimensionesTrabajo(bmp.width, bmp.height, 'facil');
  const px = rasterizar(bmp, W, H);
  return { px, W, H, esDibujo: esDibujoParaColorear(rgbaALab(px, W * H), W * H) };
}
