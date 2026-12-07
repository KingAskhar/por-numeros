# Por números

Aplicación web para convertir cualquier imagen en una lámina de colorear por números (estilo Happy Color). El usuario carga una imagen, la app reduce los colores, separa la imagen en zonas, las numera y permite colorearlas tocando cada zona. En el modo "pintar con la imagen original", al rellenar una zona se revela la imagen real, así que el resultado final queda idéntico a la original.

Proyecto personal y de portafolio, sin uso comercial. Funciona 100 % en el navegador, sin backend.

## Punto de partida

El prototipo funcional está en `prototipo/por-numeros.html`: un solo archivo con HTML, CSS y JS. Es la referencia de comportamiento. Antes de cambiar un algoritmo, revisa cómo lo resuelve el prototipo, y no elimines funciones que ya existen ahí sin pedir confirmación.

## Stack

- Vite 5 + TypeScript 5 en modo `strict`
- Preact (con JSX, sin el plugin de Vite) para las pantallas de menú en `src/ui/app/`: inicio, nueva lámina, configuración y guía. El tablero de juego (`ui/juego.ts`, `render/`) sigue en DOM nativo y canvas.
- Web Worker para todo el procesamiento de imagen
- IndexedDB (con la librería `idb`) para guardar láminas y progreso
- Vitest para pruebas unitarias, Playwright para una prueba de humo end-to-end
- ESLint + Prettier

## Comandos

```bash
npm install
npm run dev        # servidor de desarrollo en http://localhost:5173
npm run build      # compilación de producción en dist/
npm run preview    # sirve dist/ localmente
npm run test       # Vitest
npm run test:e2e   # Playwright
npm run lint
npm run typecheck  # tsc --noEmit
```

Antes de dar una tarea por terminada, deben pasar `npm run typecheck`, `npm run lint` y `npm run test`.

## Estructura

```
src/
  main.ts                 # arranque, enrutado simple entre pantallas
  core/                   # lógica pura, sin DOM; se ejecuta en el worker
    color.ts              # sRGB ↔ lineal ↔ CIELAB, tablas precalculadas
    quantize.ts           # k-means++ en espacio Lab, RNG con semilla
    autocolor.ts          # colores automáticos: fusión por ΔE2000
    dividir.ts            # corta zonas grandes en piezas (k-means sobre luz y posición)
    bloques.ts            # agrupa zonas en bloques (k-means posición + color, estilo SLIC)
    numeracion.ts         # números por bloque, con tope de números por bloque
    filters.ts            # filtro de mayoría, suavizado con preservación de bordes
    regions.ts            # componentes conexas, fusión de zonas pequeñas y delgadas
    distance.ts           # transformada de distancia (chamfer 3-4 o euclidiana exacta)
    labels.ts             # posición y tamaño del número de cada zona
    contours.ts           # trazado de contornos vectoriales (fase 2)
    ilustracion.ts        # ¿colores planos? (anime, caricaturas): picos nítidos del histograma Lab
    ilustracion-bordes.ts # reparte los tonos de borde entre vecinos; líneas parejas (Zhang-Suen)
    lamina-ilustracion.ts # ilustración → Lámina (sin cortes en piezas)
    armar.ts              # tramo final común: números, bloques, numeración y contornos
    paleta.ts             # color promedio de cada grupo, de oscuro a claro
    dibujo.ts             # dibujos en blanco y negro: detección, líneas, cierre de huecos
    lamina-dibujo.ts      # dibujo → Lámina (zonas entre líneas)
    dibujo-colores.ts     # dibujos sin guía: fondo suave y zonas simétricas del mismo color
    manchas.ts            # dibujos: manchas negras gruesas y puntos redondos → zonas para pintar
    trazos.ts             # dibujos: la tinta como vectores (eje Zhang-Suen, cadenas, ancho parejo)
    colores-guia.ts       # dibujos con guía: colores de la versión del ilustrador
    dificultad.ts         # dificultad automática y tope de 150 colores
    pipeline.ts           # orquesta todo: imagen → Lámina
    rng.ts                # mulberry32
  worker/
    process.worker.ts     # recibe la imagen + opciones, devuelve Lámina (transferables)
    cliente.ts            # llama al worker desde la interfaz
  render/
    board.ts              # dibuja la lámina en canvas (relleno vectorial, repintado por bbox)
    animacion.ts          # relleno circular animado desde el toque
    tinta.ts              # capa de las líneas del dibujo (trazos vectoriales nítidos o tinta)
    numeros.ts            # capa de números nítida según el zoom
    viewport.ts           # zoom, desplazamiento, pellizco, rueda, pintar arrastrando
    geometria.ts          # rectángulos y trazado de zonas/cadenas
    movimiento.ts         # ¿animaciones apagadas? (solo el ajuste «Animaciones» de la app)
    export.ts             # PNG de lámina, PNG del resultado, SVG
  ui/
    app/                  # pantallas de menú en Preact: Inicio, NuevaLamina, Configuracion, Guia
    juego.ts              # pantalla de juego (DOM nativo)
    juego-*.ts            # guardado, descargas, zonas y lupa, controles y final de la lámina
    estadisticas.ts       # resumen de lo pintado (zonas, sesiones, tiempo)
    palette.ts            # bandeja de colores con progreso
    celebracion.ts        # diálogo final y repetición
    imagen.ts             # abrir y normalizar la imagen elegida
    preferencias.ts       # preferencias en memoria + hook de Preact
    toolbar.ts
    toast.ts
  storage/
    db.ts                 # esquema IndexedDB y migraciones
    projects.ts           # CRUD de láminas y progreso
    preferencias.ts       # preferencias del dispositivo (localStorage)
  pwa/sw-plantilla.js     # service worker (vite.config.ts lo completa al compilar)
  types.ts                # tipos compartidos
  styles/
    tokens.css            # colores, tipografía, espaciado (claro y oscuro)
    app.css
scripts/                  # preparar la biblioteca (Matet), alinear sus colores, íconos de la PWA
tests/
  core/                   # pruebas de algoritmos con imágenes sintéticas
  e2e/
prototipo/
  por-numeros.html
```

Regla de dependencias: `core/` no importa nada de `render/`, `ui/` ni `storage/`. `ui/` puede usar todo lo demás. El worker solo importa de `core/`.

## Modelo de datos

```ts
interface Opciones {
  dificultad: 'auto' | 'facil' | 'media' | 'dificil' | 'experto'; // láminas nuevas: 'auto'
  revelarOriginal: boolean; // siempre true en láminas nuevas
  porBloques: boolean; // siempre true en láminas nuevas
  lineasImpresas: boolean; // siempre true en láminas nuevas
  pinturaLibre: boolean; // solo dibujos en blanco y negro: sin números, cualquier color
}
// Al subir una imagen no se eligen opciones: se usan las de arriba. Solo si la imagen es un
// dibujo en blanco y negro se pregunta «con números» o «pintura libre».
// 'auto' (core/dificultad.ts): el worker mide la densidad de bordes en la vista previa y elige
// fácil (< 0,1), media (< 0,4) o difícil; nunca experto. Con 'auto' la lámina tiene como
// máximo 150 números (numerarConTope). Las láminas viejas conservan su dificultad.
// Las opciones de la v1 (colores + detalle + suavizado) se convierten con normalizarOpciones().

interface Lamina {
  ancho: number; // W, resolución de trabajo
  alto: number; // H
  escala: number; // K, píxeles de pantalla por píxel de trabajo
  paleta: [number, number, number][]; // ordenada de oscuro a claro; número = índice + 1
  zonaDePixel: Int32Array; // W*H, id de zona por píxel
  colorDeZona: Int32Array; // id de zona → índice de paleta
  etiquetas: { x: Int32Array; y: Int32Array; radio: Float32Array };
  totalPorColor: Int32Array;
}

interface Proyecto {
  id: string;
  creado: number;
  actualizado: number;
  imagenFuente: Blob; // JPEG, lado mayor ≤ 1920 px
  opciones: Opciones;
  rellenas: Uint8Array; // 1 si la zona está pintada
  coloresLibres?: Int32Array; // pintura libre: 0xRRGGBB por zona, -1 sin pintar
  imagenColores?: Blob; // dibujos de la biblioteca: versión coloreada por el ilustrador
  sesiones?: { inicio: number; zonas: number; ms: number }[]; // últimas 50 sesiones
  miniatura: Blob;
}
```

La `Lamina` no se guarda: se regenera desde `imagenFuente` + `opciones`. Por eso el pipeline debe ser determinista (RNG con semilla fija `20261201`, mismo orden de operaciones). Si cambias el algoritmo, sube `VERSION_PIPELINE` en `pipeline.ts` y guarda esa versión en el proyecto; si no coincide al abrir, se avisa que el progreso puede no coincidir.

## Pipeline de procesamiento

Dificultad → parámetros (`DIFICULTAD` en `pipeline.ts`):

| Dificultad | Lado mayor (px) | Área mínima (px) | Umbral ΔE2000 | Fracción mínima de un color | Suavizado |
| ---------- | --------------- | ---------------- | ------------- | --------------------------- | --------- |
| facil      | 480             | 70               | 11            | 0,4 %                       | 2         |
| media      | 640             | 40               | 7,5           | 0,15 %                      | 1,5       |
| dificil    | 800             | 26               | 5             | 0,06 %                      | 1         |
| experto    | 960             | 18               | 3,5           | 0,02 %                      | 0,5       |

Además, por dificultad: área máxima de zona (24 500, 15 750, 10 150, 6650 px; solo fotos), partes (9, 12, 16, 20) y tope de números por parte (8, 10, 12, 14). Con `porBloques` («números agrupados», por defecto), un mismo color en partes distintas lleva números distintos, así las zonas de cada número quedan juntas; las partes se numeran en un recorrido continuo desde el centro, para que el número siguiente quede al lado. No hay avisos ni movimientos de cámara automáticos: el usuario avanza a su ritmo.

Pasos, en este orden:

1. Escalar la imagen al lado mayor indicado sobre fondo blanco.
2. Suavizado con filtro bilateral (preserva bordes), con el radio que indica la dificultad.
3. Convertir a CIELAB.
4. Colores automáticos (`autocolor.ts`): k-means++ con 240 tonos sobre una muestra de 24 000 píxeles; luego se unen de a pares los más parecidos mientras su ΔE2000 sea menor al umbral (promedio ponderado por superficie) y se absorben los colores con menos superficie que la fracción mínima. Asignar todos los píxeles al centro más cercano.
   4b. Líneas del dibujo (`tinta.ts`, opción `lineasImpresas`, por defecto activa): los píxeles con L* < 32 que forman trazos delgados (radio ≤ 2,2 px) no son zonas; toman la etiqueta del vecino más cercano. En las fotos ya no se imprimen encima (v10: a la resolución de trabajo se veían gruesas y pixeladas); sí en dibujos e ilustraciones.
5. Dos pasadas de filtro de mayoría 3×3 (cambia el píxel si un color tiene ≥ 5 de 9).
6. Fusión de zonas pequeñas: componentes conexas con vecindad 4; cada zona con área menor al mínimo toma el color del vecino más grande con el que comparte más borde. Repetir hasta 12 veces o hasta que no haya cambios.
7. Fusión de zonas delgadas: radio máximo < 1.6 y área < 5 × mínimo (hasta 4 pasadas), de halos de borde: radio < 2.6 y área < 3 × mínimo (hasta 3 pasadas), y de tiras y zonas sin lugar para el número (v10): radio < 2,2, o radio < 5 y área > 8·π·radio² (hasta 4 pasadas). Luego repetir el paso 6.
8. Componentes finales, transformada de distancia, y la etiqueta de cada zona en su punto más interior (polo de inaccesibilidad aproximado).
9. Paleta: color promedio RGB de cada grupo, ordenada por luminancia, eliminando colores sin píxeles.

Dibujos en blanco y negro (`esDibujoParaColorear` en `dibujo.ts`, decidido sobre la imagen sin suavizar): se procesan con lado 1200 (`lamina-dibujo.ts`). Las zonas son los espacios entre las líneas (L* < 62), las líneas se reparten entre las zonas vecinas y se imprimen encima; se fusionan las zonas pequeñas y delgadas (área mínima escalada a la resolución). Los colores son sugeridos: cada parte (`calcularBloques`) recibe una familia de tono (`paletaSugerida`) y, dentro de la parte, las zonas grandes van con la variante clara. La lámina lleva `esDibujo: true` y no revela la original. Desde v11 se cierran los huecos de hasta 4 px entre líneas (`cerrarHuecos`, cierre con disco de radio 2). Desde v12 (desde v15, solo con guía de colores) las manchas negras gruesas (`manchas.ts`: apertura con disco de radio 6 a lado 1200 sobre las líneas con huecos cerrados, área ≥ 1,5 × mínima y ≥ 8·r², centro a ≥ 1,5·r del borde) son zonas propias y no se imprimen; los trazos finos y los puntos chicos siguen impresos. Si una mancha termina fusionada con una vecina, conserva su tinta. Desde v13: los puntos redondos (apertura de radio 3 sobre la tinta sin cerrar, centro ≥ 5 px y área < 2·π·centro²; los de una mariquita) también son zonas; las líneas se redibujan como vectores (`trazos.ts`: eje de la tinta, cadenas de cruce a cruce, promedio móvil + Douglas-Peucker + Chaikin, ancho parejo por cadena = mediana del grosor original, entre 1,3 y 7 px a lado 1200) y el tablero las pinta a su resolución (`render/tinta.ts`), nítidas y sin grumos. Sin guía, el fondo (zona grande que toca el borde) va en crema y, si el dibujo es simétrico (eje vertical donde ≥ 45 % de las líneas coinciden con su reflejo), las zonas en espejo llevan el mismo color. Con guía (`imagenColores`, la página coloreada por el ilustrador alineada por `scripts/alinear-colores.mjs`), las regiones también se cortan donde la guía cambia de color y el color de cada zona es el promedio de la guía en su interior (a ≥ 3 px del borde), agrupado por ΔE2000 < 9. Desde v13 la guía no cuenta a ≤ 3 px de una línea, ni su negro a ≤ 9 px: se rellenan desde el resto de la región. Así no quedan «dobles líneas» ni manchas oscuras pegadas a los trazos. Las manchas no se cortan por la guía. v14 quitó la regla de «tiras corridas» de v13 (pintaba patas, cuellos y cabezas con el color del entorno en los 28 dibujos); cada mancha toma el promedio de la mitad más clara de la guía en su interior (en las rayadas, el color de debajo de las rayas), y las puntas de trazos cortados a ≤ 10 px, que apuntan una a la otra (coseno ≥ 0,7), se unen con un puente.

Cortes de zonas grandes en fotos (`dividir.ts`, v9): semillas iniciales en rejilla y después k-means sobre (L* desenfocada con radio 5, x, y), donde ΔL = 8 pesa lo mismo que alejarse el tamaño de una pieza: los cortes siguen luces y sombras grandes, no líneas rectas.

Ilustraciones de colores planos (`coloresPlanos` + `esPlana` en `ilustracion.ts`, decidido sobre la imagen sin suavizar, después de descartar el dibujo en blanco y negro): hasta 24 picos nítidos del histograma Lab que cubren ≥ 80 % de la imagen y ≥ 80 % de vecinos casi iguales (descarta el grano de las fotos). Se procesan con `lamina-ilustracion.ts`: los colores son esos picos; los píxeles a más de 10 de todo color plano (antialias, compresión) y los trazos se reparten por capas entre los vecinos, eligiendo el color plano vecino más parecido; mismas fusiones que las fotos, **sin cortar** zonas grandes, y las líneas impresas se adelgazan a 1 px y se redibujan parejas (eje opaco + borde suave). Ninguna obra de la biblioteca entra a este modo.

Al terminar, el worker devuelve los arreglos como `Transferable` para no copiarlos.

## Renderizado

- La lámina se dibuja en un canvas de `W*K × H*K`, con `K = clamp(floor(1920 / max(W, H)), 2, 4)`.
- Zona sin pintar: blanco. Zona sin pintar del color seleccionado: gris `#CED5E1`. Zona pintada: color de paleta o, con `revelarOriginal`, los píxeles de la imagen original escalada a `W*K × H*K`.
- Bordes (`contours.ts`, v10): cada cadena pasa dos veces por un promedio móvil de radio 3 (quita la escalera de píxeles), después Douglas-Peucker (0,6 px) y Chaikin (2 iteraciones); el marco de la imagen queda recto.
- Un solo estilo de línea, como en un libro para colorear (`render/lineas.ts`): entre zonas de colores distintos, gris oscuro `#3A4150` de 0,8 px de trabajo (2–3 px de lienzo); entre piezas del mismo color (aunque lleven otro número por estar en otra parte), suave `#E3E6EC` de 0,3 px de trabajo. Sin línea entre dos zonas pintadas. En las fotos no se imprimen líneas del dibujo (v10); en dibujos e ilustraciones sí, sin motas sueltas.
- Números: `#454D5E`, tamaño `radio * K * (1.25 si un dígito, 0.95 si dos)`, limitado entre `0.9K` y `6K`.
- Redibujar solo lo necesario: al pintar una zona, repintar su caja delimitadora (guardar `bbox` por zona en `labels.ts`) en lugar de todo el canvas.
- En la fase 2, los números se dibujan en una capa aparte que se re-renderiza según el zoom, para que siempre se vean nítidos.

## Interacción

- Toque o clic sin arrastre (< 6 px de movimiento): intenta pintar la zona.
- Arrastre con un dedo o el ratón: desplaza. Pellizco o rueda: zoom alrededor del punto. Zoom entre `0.7 × ajuste` y `max(3, 4 × ajuste)`.
- Color equivocado: aviso "Esa zona es el número N", sin pintar.
- Al completar un color, se selecciona automáticamente el siguiente incompleto.
- Lupa: centra y acerca la siguiente zona pendiente del color seleccionado, de mayor a menor.
- Modo desarrollador (`ui/juego-desarrollador.ts`): en Configuración, 7 toques seguidos sobre la línea de la versión lo activan o desactivan. Muestra en el tablero una varita sin límite (pinta todas las zonas del número elegido) y «Pintar todo» (termina la lámina), cada una con su interruptor. Solo para pruebas; fuera de ese modo los botones están ocultos.
- Teclado: `+` y `-` para zoom, `0` para ajustar, flechas para desplazar, `[` y `]` para cambiar de color.

## Convenciones de código

- TypeScript `strict`, sin `any`. Arreglos tipados (`Int32Array`, `Float32Array`, `Uint32Array`) en todo el núcleo.
- Funciones del núcleo puras: reciben datos y devuelven datos, sin efectos secundarios ni acceso al DOM.
- Bucles calientes con índices planos (`p = y * W + x`), sin crear objetos ni arreglos dentro del bucle.
- Nombres de dominio en español (`lamina`, `zona`, `paleta`); nombres técnicos genéricos pueden ir en inglés (`worker`, `bbox`, `canvas`).
- Textos de la interfaz en español neutro, en minúscula inicial salvo nombres propios, con verbos claros ("Generar lámina", "Descargar imagen").
- Un módulo por responsabilidad; si un archivo pasa de ~300 líneas, dividirlo.
- Commits en español, en imperativo: "Agrega exportación SVG", "Corrige fusión de zonas en bordes".

## Rendimiento

- Objetivo: una imagen de 1920 px con detalle "máximo" y 48 colores procesada en menos de 3 s en un portátil medio, sin congelar la interfaz.
- El worker envía mensajes de progreso por etapa (`preparando`, `agrupando`, `separando`, `numerando`) para la barra de estado.
- Medir con `performance.now()` por etapa en desarrollo y mostrarlo en consola.

## Pruebas

- `tests/core/`: imágenes sintéticas generadas en el test (franjas, degradados, círculos). Verificar que no queden zonas menores al área mínima, que el pipeline sea determinista (misma entrada → mismo `zonaDePixel`) y que todas las etiquetas caigan dentro de su zona.
- `tests/e2e/`: cargar una imagen de prueba, generar, pintar una zona correcta y una incorrecta, recargar y comprobar que el progreso se conserva.
- Las imágenes de prueba deben ser generadas o propias, nunca material con derechos de terceros.

## Hoja de ruta

Estado al 7 de diciembre de 2026 (v0.11.2, procesador v15): fases 1, 2, 3 y 4 completas; del plan, Fase A casi completa (A2 y A4 en versión simple) y Fase B en parte (fondo, simetría y colores de Matet). Ideas extra tomadas de Happy Color en `docs/happy-color.md`.

Fase 1, migración (hecha):

1. ✅ Crear el proyecto Vite + TS con la estructura de arriba y la configuración de ESLint, Prettier y Vitest.
2. ✅ Portar el núcleo del prototipo a `core/` con pruebas.
3. ✅ Mover el procesamiento al worker.
4. ✅ Portar el renderizado, el viewport y la UI.
5. ✅ Reemplazar `localStorage` por IndexedDB, con soporte para varias láminas y una galería de inicio.
6. ✅ Repintado parcial por caja delimitadora.

Fase 2, calidad:

1. ✅ Suavizado con preservación de bordes (filtro bilateral).
2. ✅ Contornos vectoriales: trazado de bordes entre zonas, simplificación (Douglas-Peucker) y suavizado (Chaikin), compartiendo bordes entre zonas vecinas para que no queden huecos.
3. ✅ Exportación SVG de la lámina. ✅ Lámina imprimible en PDF tamaño carta (vectorial, sin dependencias: `render/pdf.ts`).
4. ✅ Capa de números nítida según el zoom.

Fase 3, extras:

1. ✅ PWA instalable y funcionamiento sin conexión: `public/manifest.webmanifest`, íconos en `public/iconos/` (`scripts/iconos-pwa.mjs`) y service worker generado al compilar (plugin en `vite.config.ts`): guarda la app al instalarse, páginas primero de la red, el resto primero de la caché; las obras se guardan al abrirlas. No se registra en el APK.
2. ✅ Animación al completar la lámina. Las animaciones las decide solo el ajuste «Animaciones» de la app (no `prefers-reduced-motion`, que el ahorro de energía de muchas tablets activa).
3. ✅ Estadísticas: tiempo por lámina y sesiones de pintura (zonas y tiempo); resumen en Configuración.

Fase 4, app Android (decidido con el usuario el 1 de diciembre de 2026):

1. ✅ Colores automáticos según la imagen (sin tope de 48) y dificultad en lugar de colores y detalle.
2. ✅ Animación de pintado (expansión circular desde el toque) y bandeja pensada para 150+ colores.
3. ✅ APK con Capacitor 9 (`android/`), compilado también en GitHub Actions. Plugins: app (botón atrás), haptics, filesystem + share (guardar archivos). Tras cambiar la web: `npm run android:sync`.
4. ✅ Menú, ajustes y guía inicial con Preact (el tablero y el núcleo siguen sin framework).
5. ✅ Números agrupados: zonas grandes divididas y cada número concentrado en una parte de la imagen (sin avisos ni encuadres automáticos).
6. ✅ Dibujos en blanco y negro: colores sugeridos con números o pintura libre (pipeline v7).
7. ✅ Notas del usuario del 1 de diciembre de 2026: solo la lupa como ayuda (sin varita ni bomba), repetición de 5 s que vuelve al menú final, desvanecimiento al elegir un número, subir sin opciones con dificultad automática (máx. 150 colores), la imagen elegida se conserva al ir a otra pantalla, barra de navegación abajo (subidos, biblioteca, en proceso, configuración) y presentación al abrir la app.
8. ✅ Notas del usuario del 2 de diciembre de 2026: al terminar se pregunta si se quiere ver la repetición (15 s); el menú de fin es un panel abajo de la imagen (no la tapa), sigue visible después de compartir o descargar, y aparece al abrir una lámina ya terminada.

9. ✅ Notas del usuario del 3 de diciembre de 2026: sin botón «Ver resultado» ni «Imagen terminada» en Descargar mientras se pinta (el final es sorpresa); el panel de fin sube suave mientras la imagen se reencuadra con transición, y la repetición empieza desvaneciendo la imagen terminada hacia la lámina en blanco; en la repetición cada zona aparece con un desvanecido (450 ms), sin saltar de golpe.
10. ✅ Modo ilustración (Fase A0 del plan, 3 de diciembre de 2026, pipeline v8): anime, caricaturas y colores planos sin tiras pegadas a las líneas, sin cortes en polígonos y con líneas parejas.
11. ✅ Fases A1 + A5 (3 de diciembre de 2026, pipeline v9): fotos con zonas grandes cortadas por la luz y un solo estilo de línea. Además, pedido del usuario: sin sonidos mientras se pinta (solo la melodía final) y obras de la biblioteca mostradas en blanco y negro.
12. ✅ Fotos más limpias (3 de diciembre de 2026, pipeline v10, pedido del usuario tras ver las líneas irregulares en el teléfono): sin líneas impresas pixeladas, sin tiras ni zonas donde no cabe el número, y bordes curvos sin escalones. Biblioteca con categoría «Para colorear»: 18 páginas de álbumes de Jean Matet (1920–1925, Wikimedia Commons, dominio público), recortadas y limpiadas a blanco y negro; el dibujo del día sale de ahí.
13. ✅ Pendientes del 3 de diciembre de 2026 (pipeline v11): `juego.ts` dividido en módulos, líneas del tablero más gruesas (en píxeles de trabajo, se ven igual al ver la lámina entera en el teléfono) y suaves entre piezas del mismo color, huecos cerrados en dibujos, colores de Matet en sus 28 dibujos, fondo y simetría en los demás, PWA y estadísticas.
14. ✅ Notas del usuario del 7 de diciembre de 2026 (pipeline v12): en los dibujos de la biblioteca las manchas negras (manchas de la jirafa, sombras, rayado) tapaban lo que había que pintar; ahora son zonas propias. Ajuste «Fondo del tablero» en Configuración: con puntos (el del tema) o blanco liso con sombra suave alrededor de la lámina.
15. ✅ Modo desarrollador (7 de diciembre de 2026, pedido del usuario para hacer pruebas): 7 toques sobre la versión en Configuración; varita infinita y «Pintar todo».
16. ✅ Bordes de los dibujos (7 de diciembre de 2026, pipeline v13, pedido del usuario con la mariquita): sin doble línea ni manchas de la guía junto a los trazos, puntos de la mariquita como zonas, y líneas vectoriales parejas y nítidas con cualquier zoom.
17. ✅ Patas y cabezas (7 de diciembre de 2026, pipeline v14, pedido del usuario con los avestruces): las partes angostas ya no toman el color del entorno, las manchas rayadas van con el color de la guía y las líneas punteadas se unen.
18. ✅ Imágenes subidas (7 de diciembre de 2026, pipeline v15, pedido del usuario con un dragón y una vikinga): sin guía, las manchas y los puntos negros vuelven a imprimirse; como zonas salían manchas de colores al azar sobre pestañas, escamas y uniones de líneas.

Siguiente: [docs/PLAN-2-diciembre.md](docs/PLAN-2-diciembre.md), en orden: Fase A (✅ A0, A1, A3 y A5; A2 y A4 en versión simple, el grafo de regiones queda si hace falta), Fase B (✅ fondo suave, simetría y colores de Matet; faltan formas repetidas y paletas armoniosas) y Fase C (IA: C1 foto → dibujo de líneas; C2 la IA **solo sugiere** los colores de cada zona, nunca colorea el dibujo: pinta el usuario). Confirmar con el usuario el plan corto de cada fase antes de empezar.

## Cómo trabajar en este repo

- Antes de un cambio grande, propón un plan corto y espera confirmación.
- Trabaja en pasos pequeños que compilen y pasen las pruebas.
- Si un cambio afecta el determinismo del pipeline, dilo explícitamente.
- No agregues dependencias nuevas sin explicar por qué y qué alternativa nativa se descartó.
