/**
 * Reglas para que los colores sugeridos de un dibujo (sin guía) tengan más sentido:
 * fondo suave y zonas simétricas del mismo color. Funciones puras y deterministas.
 */

/** Una zona que toca el borde y cubre al menos esta fracción de la imagen es fondo. */
const FRACCION_FONDO = 0.04;
/** Ejes candidatos: entre estas fracciones del ancho. */
const EJE_DESDE = 0.3;
const EJE_HASTA = 0.7;
/** Coincidencia mínima de las líneas con su espejo para tratar el dibujo como simétrico. */
const SIMETRIA_MINIMA = 0.45;
/** Dos zonas son pareja en espejo si sus áreas difieren menos que esto (fracción). */
const TOLERANCIA_AREA = 0.35;

/** Zonas de fondo: grandes y tocando el borde de la imagen. */
export function zonasDeFondo(zona: Int32Array, areaDeZona: Int32Array, W: number, H: number): Uint8Array {
  const fondo = new Uint8Array(areaDeZona.length);
  const minimo = W * H * FRACCION_FONDO;
  const marcar = (p: number): void => {
    const z = zona[p];
    if (areaDeZona[z] >= minimo) fondo[z] = 1;
  };
  for (let x = 0; x < W; x++) {
    marcar(x);
    marcar((H - 1) * W + x);
  }
  for (let y = 0; y < H; y++) {
    marcar(y * W);
    marcar(y * W + W - 1);
  }
  return fondo;
}

/**
 * Eje vertical de simetría del dibujo (en x, px de trabajo), o -1 si no es simétrico: el eje
 * donde más líneas coinciden con su reflejo (se prueba cada 2 px en una muestra de filas).
 */
export function ejeDeSimetria(lineas: Uint8Array, W: number, H: number): number {
  let mejor = -1;
  let mejorPuntaje = SIMETRIA_MINIMA;
  const pasoY = Math.max(1, Math.floor(H / 300));
  for (let eje2 = Math.round(W * EJE_DESDE * 2); eje2 <= Math.round(W * EJE_HASTA * 2); eje2 += 4) {
    // eje2 = 2·eje: el reflejo de x es eje2 - x (permite ejes entre dos píxeles).
    let total = 0;
    let coinciden = 0;
    for (let y = 0; y < H; y += pasoY) {
      const fila = y * W;
      for (let x = 0; x < W; x++) {
        if (!lineas[fila + x]) continue;
        const xr = eje2 - x;
        if (xr < 0 || xr >= W) continue;
        total++;
        // Tolerancia de 1 px: el dibujo a mano nunca es exacto.
        if (lineas[fila + xr] || (xr > 0 && lineas[fila + xr - 1]) || (xr < W - 1 && lineas[fila + xr + 1]))
          coinciden++;
      }
    }
    if (total < 50) continue;
    const puntaje = coinciden / total;
    if (puntaje > mejorPuntaje) {
      mejorPuntaje = puntaje;
      mejor = eje2 / 2;
    }
  }
  return mejor;
}

/**
 * Pareja en espejo de cada zona (o -1): la zona en el punto reflejado de su número, si tiene
 * un área parecida. Las parejas son mutuas.
 */
export function parejasEnEspejo(
  zona: Int32Array,
  etiquetaX: Int32Array,
  etiquetaY: Int32Array,
  areaDeZona: Int32Array,
  W: number,
  eje: number,
): Int32Array {
  const R = areaDeZona.length;
  const candidata = new Int32Array(R).fill(-1);
  for (let z = 0; z < R; z++) {
    const xr = Math.round(2 * eje - etiquetaX[z]);
    if (xr < 0 || xr >= W) continue;
    const q = zona[etiquetaY[z] * W + xr];
    if (q === z) continue;
    const a = areaDeZona[z];
    const b = areaDeZona[q];
    if (Math.abs(a - b) <= TOLERANCIA_AREA * Math.max(a, b)) candidata[z] = q;
  }
  const pareja = new Int32Array(R).fill(-1);
  for (let z = 0; z < R; z++)
    if (candidata[z] >= 0 && candidata[candidata[z]] === z) pareja[z] = candidata[z];
  return pareja;
}
