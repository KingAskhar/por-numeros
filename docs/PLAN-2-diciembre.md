# Plan del 2 de diciembre de 2026: láminas más limpias y colores con sentido

> Documento de traspaso. En la sesión nueva pídele a Claude Code:
> «Lee docs/PLAN-2-diciembre.md y sigue con el plan en orden (la sección 1 ya está aplicada).
> Antes de cada fase, confírmame el plan corto como dice CLAUDE.md.»

Contenido:

1. Menú de fin abajo y repetición de 15 s (✅ aplicado el 2 de diciembre)
2. Diagnóstico: por qué las láminas de fotos parecen un mapa
3. ¿Hace falta IA? Respuesta corta
4. Fase A: limpiar las láminas sin IA (A0: modo ilustración para anime y caricaturas)
5. Fase B: colores con sentido en los dibujos, sin IA
6. Fase C: IA (líneas de libro para colorear y colores de dibujos)
7. Orden recomendado, determinismo y criterios de aceptación

---

## 1. Menú de fin abajo y repetición de 15 s — ✅ aplicado

La sesión del 2 de diciembre en casa no pudo subirlo (GitHub respondió 403: la app de Claude no tenía
permiso de escritura). Se aplicó después en el equipo del trabajo con `git am` sobre `main`
(commit «Pregunta antes de la repetición y muestra el menú de fin abajo de la imagen»). Verificado:
typecheck, lint, 48 pruebas unitarias y 4 de punta a punta.

Qué hace:

- Al terminar una lámina, primero pregunta «¿Quieres ver cómo la pintaste?» con «Ver (15 s)» y
  «Ahora no». Se pregunta siempre, aunque el sistema tenga «reducir movimiento».
- La repetición dura 15 s (`DURACION_REPETICION` en `src/ui/celebracion.ts`).
- El menú de lámina completa ya no es un `<dialog>` modal encima del dibujo. Es un panel
  (`#panelFin` en `index.html`) **abajo** del tablero, en el lugar de la bandeja; el tablero se
  reencuadra arriba con `vista.ajustar()`.
- Compartir y descargar ya no cierran el menú.
- Al abrir una lámina ya terminada aparece el menú de fin directo (sin la pregunta).
- Prueba nueva `tests/e2e/fin.spec.ts`; `CLAUDE.md` y `docs/PENDIENTE.md` actualizados.

---

## 2. Diagnóstico: por qué las láminas de fotos parecen un mapa

Con la captura del 2 de diciembre (una lámina de foto al 16 %) a la vista, y leyendo el código,
estas son las causas, de la que más pesa a la que menos:

| Lo que se ve                                                                       | Causa en el código                                                                                                                                                                                                                                                         |
| ---------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Fondo cortado en polígonos rectos (muchos «43» seguidos, como fronteras de países) | `src/core/dividir.ts` corta toda zona mayor que `areaMax` en celdas de Voronoi con semillas en rejilla. Los cortes son líneas rectas que no siguen nada de la imagen.                                                                                                      |
| Zonas largas y delgadas pegadas a los bordes, «líneas largas»                      | `autocolor.ts` + `asignar()` clasifican **píxel por píxel** por color. En un degradado o en el borde suave de una figura, cada franja de tono cae en un color distinto y salen bandas finas. Las fusiones de `regions.ts` (delgadas, halos) quitan algunas, pero no todas. |
| Bordes en escalera e irregulares                                                   | El contorno sale del borde de píxeles de una imagen de 480–800 px y solo se suaviza un poco (`CORTE_MAX = 1` en `contours.ts`, Chaikin moderado). Al hacer zoom se ve cada escalón.                                                                                        |
| Zonas diminutas con números minúsculos (17, 26, 31…)                               | El área mínima (`areaMin`, 18–70 px de trabajo) es pequeña frente a la escala de pantalla; a 1920 px eso son manchas de pocos milímetros.                                                                                                                                  |
| Líneas muy distintas entre sí: unas gris clarito, otras negras y gruesas           | Hay dos sistemas de línea: los contornos por contraste (`board.ts`, tres pesos según ΔE) y la «tinta» (`tinta.ts`), que imprime los trazos oscuros de la foto tal cual, con su grosor original y su borde borroso.                                                         |

### La imagen de la captura: un fotograma de anime

El usuario aclaró que la lámina irregular de la captura salió de **un fotograma de anime** (un niño
de pelo negro con camiseta roja y fondo de cielo), sacado de un video. Ese dato cambia el
diagnóstico, porque ese tipo de imagen es **casi un libro para colorear ya hecho**: colores planos
(negro del pelo, piel en dos tonos, blanco del ojo, rojo, celeste) separados por líneas negras.
Debería ser el caso **más fácil**, y aun así salió irregular. Por qué:

- **La fuente es de baja calidad**: captura de video, ampliada, con compresión. Cada borde entre
  dos colores planos tiene una franja borrosa de tonos intermedios (antialias + artefactos). El
  procesador toma esos tonos intermedios como colores propios y los convierte en **tiras finas
  pegadas a las líneas** (los 16, 45, 17 junto a las puntas del pelo en la captura).
- **El pelo negro es una zona enorme** y `dividir.ts` lo corta en polígonos de Voronoi (todos los
  «43»). En una ilustración esas zonas planas grandes no se deberían cortar, o muy poco.
- **Las líneas del dibujo se imprimen tal cual** (`tinta.ts`): gruesas, borrosas y desparejas,
  porque así vienen en la captura.
- El «brillo» suave del ojo (degradado) genera varias bandas de blanco/crema.

Por eso, además de las fases de abajo, se agrega la **Fase A0 (modo ilustración)**, que es la que
más rápido mejora este tipo de imagen (anime, caricaturas, logos, ilustraciones planas) **sin IA**.

Conclusión general: el procesador **segmenta por color**, no por **formas**. Una página de libro para
colorear (como el dragón) está hecha de formas cerradas con trazo uniforme: eso no se obtiene
agrupando colores de píxeles, por más que se ajusten los parámetros. Por eso los cambios de
estos días se notaron poco en la limpieza: atacaban síntomas (fusiones, halos, motas), no la causa.

---

## 3. ¿Hace falta IA? Respuesta corta

- **Sin IA** (Fase A) se puede mejorar bastante: menos polígonos artificiales, menos tiras
  finas, bordes curvos y suaves, y un solo estilo de línea más visible. Esperable: láminas
  claramente más limpias, pero seguirán siendo «una foto simplificada», no un dibujo.
- **Para que quede como el dragón** (líneas de dibujante, formas que tienen sentido, trazo fino
  y parejo) sí hace falta un modelo de IA que convierta la foto en un dibujo de líneas. Ya
  existen modelos que hacen exactamente eso («photo to line art» / «photo to coloring page»).
- La buena noticia: **la app ya sabe procesar dibujos de líneas** (`lamina-dibujo.ts`). Entonces
  la arquitectura con IA es corta:

```
foto ──IA──▶ dibujo de líneas ──lamina-dibujo.ts──▶ zonas entre líneas
  │                                                     │
  └──────── color de cada zona = promedio de la foto ◀──┘   (y revelar la foto al pintar)
```

Esto arregla **las dos quejas a la vez**: líneas limpias y colores con sentido, porque el
color de cada zona sale de la foto original, no de una paleta inventada.

---

## 4. Fase A: limpiar las láminas sin IA (A0: modo ilustración para anime y caricaturas)

Cambian el resultado del procesador: **subir `VERSION_PIPELINE` a 8** en `pipeline.ts`. Las
láminas de fotos ya empezadas avisarán que el progreso no coincide (comportamiento existente).

### A0. Modo ilustración: imágenes de colores planos con líneas (anime, caricaturas) — ✅ hecho

Aplicado el 3 de diciembre de 2026 (`VERSION_PIPELINE = 8`): `src/core/ilustracion.ts`,
`ilustracion-bordes.ts` y `lamina-ilustracion.ts`, con pruebas en `tests/core/ilustracion.test.ts`.
Diferencias con lo propuesto abajo: la detección no exige líneas (un logo plano también entra) y
pide además que ≥ 80 % de los píxeles sean casi iguales a su vecino, para no confundir fotos con
grano; los tonos de borde se reparten por capas desde las zonas seguras (no hizo falta mediana);
las líneas se redibujan en el mapa de opacidad existente (eje de 1 px + borde suave), sin cambiar
el formato de la `Lamina`. Ninguna de las 31 obras de la biblioteca entra en este modo.

Primero en la lista, porque es el caso de la captura y se resuelve bien sin IA.

1. **Detectarlo** (en `core/`, nuevo `ilustracion.ts`, junto a `esDibujoParaColorear`): un
   histograma de color en Lab cuantizado; si pocos colores (p. ej. ≤ 24 tras fusionar por ΔE)
   cubren la gran mayoría de los píxeles (p. ej. ≥ 85 %) y hay líneas oscuras finas, es
   ilustración plana.
2. **Paleta de colores planos**: tomar como colores solo los picos del histograma (los colores
   que ocupan mucho), no los intermedios.
3. **Quitar las franjas de antialias**: todo píxel cuyo color está «entre» dos colores planos
   vecinos (o con gradiente alto) se asigna al color plano más cercano **de sus vecinos**, no al
   más cercano de la paleta global. Antes, un filtro de mediana o «modo» 3×3/5×5 sobre
   etiquetas. Resultado: sin tiras finas pegadas a las líneas.
4. **Líneas**: las líneas negras finas se detectan como hoy (`tinta.ts`), pero se **redibujan**
   limpias: esqueleto de la línea + trazo vectorial de grosor uniforme. La zona negra grande
   (pelo) no es línea: es zona.
5. **No cortar** las zonas planas grandes (o subir mucho `areaMax` en este modo): en una
   ilustración, el pelo negro es una sola zona (o pocas, cortadas por sus propias líneas).
6. Colores con sombra plana (piel clara + piel sombra) quedan como dos números: está bien, así
   es el dibujo.
7. Prueba sintética: círculos de colores planos con borde negro de 2 px, desenfocados con un
   gaussiano y con ruido tipo JPEG → el número de zonas debe ser igual al de formas, sin tiras.

Recomendación para el usuario mientras tanto: usar la imagen de **mejor calidad** posible (no una
captura de video ampliada); en anime, una imagen oficial o un fotograma en alta resolución da
mucho mejor resultado con cualquier método.

### A1. Quitar los cortes en polígonos (`dividir.ts`), el cambio más visible — ✅ hecho

Aplicado el 3 de diciembre de 2026 (v9): `areaMax` ×3,5 y cortes por k-means sobre (L* desenfocada, x, y). Con 6 obras de la biblioteca, los bordes entre piezas del mismo número bajaron entre 30 % y 75 % (Hiroshige 128 → 36, Mucha 78 → 20, Klimt 354 → 244), con el mismo tiempo de proceso.

- Opción recomendada: **no cortar** zonas grandes salvo que sean enormes (subir `areaMax` unas
  3–4 veces), y cuando haya que cortar, cortar **por donde la imagen cambia** (siguiendo el
  degradado de luminosidad dentro de la zona), no con Voronoi recto.
- Implementación sugerida: dentro de una zona grande, k-means de 2–4 grupos sobre (L*, x, y) con
  peso alto en L* y bajo en posición; así los cortes siguen sombras y luces.
- Los cortes que queden se dibujan con el peso de línea «suave» (ya existe) para que no parezcan
  fronteras.

### A2. Segmentar por regiones, no por píxeles (quita las tiras finas) — en parte

Aplicado el 3 de diciembre de 2026 (v10) en versión simple: fusión de tiras (radio < 5 y área > 8·π·radio²) en la cadena de fusiones. El grafo de regiones con costo sigue pendiente si hace falta.

Agregar un paso de **fusión por grafo de regiones** después de `componentes()`:

1. Sobresegmentar (lo que ya sale ahora, o superpíxeles SLIC; `bloques.ts` ya tiene algo
   parecido a SLIC).
2. Construir el grafo de vecinas: por cada par, ΔE2000 entre sus colores medios y largo del
   borde compartido.
3. Unir repetidamente el par con menor costo, donde
   `costo = ΔE × f(área menor) × g(compacidad)`: unir antes lo pequeño, lo delgado y lo
   parecido. Parar cuando el menor costo supere el umbral de la dificultad.
4. Compacidad = `4π·área / perímetro²`; una tira larga tiene compacidad bajísima y se va primero.

Esto reemplaza en buena parte la cadena actual de fusiones (pequeñas → delgadas → halos →
pequeñas) por un solo criterio coherente. Mantener la cadena actual como red de seguridad al final.

### A3. Bordes suaves y curvos (`contours.ts`) — ✅ hecho

Aplicado el 3 de diciembre de 2026 (v10): promedio móvil (radio 3, dos pasadas) antes de Douglas-Peucker (0,6) y Chaikin.

- Antes de trazar, **suavizar el mapa de etiquetas**: filtro de mayoría con ventana más grande
  (5×5) o «suavizado de bordes por votación» 2–3 pasadas, solo en píxeles de borde.
- Al trazar: tolerancia de Douglas-Peucker algo mayor (≈ 0,8–1 px de trabajo) y Chaikin con 2
  iteraciones y `CORTE_MAX` más alto (≈ 2–3 px) en tramos cortos; o directamente ajustar
  **curvas Bézier** (como Potrace) y dibujar con `bezierCurveTo`. Mantener bordes compartidos
  para que no queden huecos.
- Subir la resolución de trabajo de las fotos (p. ej. 800–1000 px en fácil/media) da bordes
  menos escalonados; vigilar el objetivo de < 3 s.

### A4. Área mínima en función de lo que se ve, no de los píxeles de trabajo — en parte

Aplicado el 3 de diciembre de 2026 (v10): toda zona con radio interior < 2,2 px de trabajo se une a su vecina.

- Expresar el área mínima como fracción del área de la imagen (o en mm² de pantalla al zoom de
  ajuste) y exigir además un **radio interior mínimo** (con la transformada de distancia, que ya
  existe): una zona donde no cabe un número legible se une a su vecina.

### A5. Un solo estilo de línea, como en un libro para colorear (`board.ts`, `tinta.ts`) — ✅ hecho

Aplicado el 3 de diciembre de 2026: dos estilos en `render/lineas.ts` (oscuro entre números distintos, suave entre piezas del mismo número) y líneas de las fotos redibujadas con `lineasParejas`. Sin el ajuste «grosor de línea» (decidido con el usuario).

- Dibujar **todos** los contornos entre colores distintos en un gris oscuro (≈ `#3A4150`) con
  grosor uniforme y fino (≈ 1–1,3 px de pantalla, escalado con el zoom en la capa vectorial). Los
  contornos entre piezas del mismo color, en suave o sin línea.
- La «tinta» de la foto: en vez de imprimir los píxeles oscuros tal cual (borrosos y de grosor
  variable), **vectorizarla** (esqueleto + trazo de grosor fijo) o, si es poca, no imprimirla y
  dejar que los contornos hagan el trabajo.
- Agregar en Configuración «grosor de línea»: fina / normal / gruesa.

### A6. Pruebas para la Fase A (`tests/core/`)

- Imagen sintética con degradado radial + círculo: no deben quedar zonas con compacidad < 0,1 ni
  radio interior < mínimo.
- Fondo liso grande: no se corta en más de N piezas.
- Determinismo y etiquetas dentro de su zona (ya existen; mantenerlas).

---

## 5. Fase B: colores con sentido en los dibujos, sin IA — en parte

Aplicado en v11 (3 de diciembre de 2026): reglas 1 (fondo crema) y 2 (simetría), y en los 28
dibujos de Jean Matet de la biblioteca, los colores de la versión pintada por el propio
ilustrador (`colores-guia.ts`). Faltan las reglas 3 (formas repetidas) y 4 (paletas armoniosas).

Ya elegido por el usuario (opción «A ahora, B opcional»). Archivo: `src/core/lamina-dibujo.ts`
(`colorPorParte`) y `src/core/dibujo.ts` (`paletaSugerida`). Problema actual: cada parte de la
imagen recibe un tono del círculo cromático con el ángulo áureo, sin relación con lo que hay
(cara verde, pelo arcoíris, captura del 1 de diciembre).

Reglas propuestas:

1. **Fondo neutro**: la zona (o zonas) más grande que toca el borde de la imagen va en un tono
   suave y poco saturado (crema, celeste muy claro).
2. **Simetría**: buscar el eje vertical de simetría del dibujo (comparar la máscara de líneas con
   su espejo, probar ejes cercanos al centro). Zonas que se corresponden por espejo (ojos,
   trenzas, adornos) llevan **el mismo color**.
3. **Formas repetidas**: zonas de área y forma parecidas (momentos de Hu o área + compacidad +
   relación de aspecto) que son vecinas de la misma zona grande llevan el mismo color (escamas,
   pétalos, cuentas).
4. **Paletas armoniosas** en lugar de tonos repartidos: un juego de 4–6 paletas curadas
   (cálida, fría, pastel, tierra, joya…) de 5–8 colores cada una; elegir una por lámina de forma
   determinista (o dejar elegir al usuario en una opción «estilo de colores»).
5. Asignar colores por **vecindad**: zonas vecinas con colores que contrasten; zonas grandes con
   colores claros, pequeñas con más saturados (ya se hace parcialmente).

Sube `VERSION_PIPELINE`. Solo afecta láminas de dibujos.

Limitación honesta: sin IA no se puede saber que algo es piel o pelo. Esto da láminas
armoniosas y ordenadas, no «realistas».

---

## 6. Fase C: IA

### C1. Foto → dibujo de líneas (lo que hace que quede «como el dragón»)

Dos caminos. **Hay que verificar** licencias, tamaños y límites gratuitos al momento de
implementar; cambian seguido.

**En el teléfono, sin internet (recomendado probar primero)**

- Modelos pequeños de foto a líneas o de bordes, exportados a ONNX y corridos con
  `onnxruntime-web` (WebAssembly/WebGPU) dentro del worker. Candidatos a evaluar:
  - «Informative Drawings» (Chan et al., 2022): foto → dibujo de líneas con estilo de ilustración.
  - Anime2Sketch: ilustraciones y fotos → boceto.
  - PiDiNet / TEED (detectores de bordes livianos): bordes limpios, menos «artísticos».
- Ventajas: gratis, privado, funciona sin conexión, determinista si se fija el backend.
- Costos: dependencia nueva (`onnxruntime-web`) + archivo del modelo (de unos pocos MB a decenas;
  medir), tiempo de proceso en teléfonos medios (medir; objetivo < 5–8 s), y revisar la licencia
  del modelo y de sus pesos para un proyecto de portafolio.
- Alternativa nativa descartada: un detector de bordes clásico (Canny/Sobel) en `core/` sin
  dependencias. Vale la pena como **línea base** y comparación (es barato de escribir), pero da
  bordes de textura y ruido, no líneas de dibujante.

**En la nube (más calidad, depende de internet)**

- Modelos de imagen que editan con instrucciones («conviértela en una página de libro para
  colorear, líneas negras finas y uniformes, fondo blanco, sin sombreado»). Ejemplos: Gemini
  (modelos de imagen de Google), modelos de OpenAI, o modelos abiertos en Replicate /
  Hugging Face.
- La app no tiene backend: la clave la pone el usuario en Configuración («Colorear con IA», con
  su propia clave gratuita), se guarda solo en el dispositivo y la llamada sale directo desde la
  app. No incluir claves en el repositorio ni en el APK.
- Avisar en la interfaz que la imagen se envía al servicio. Manejar errores y límites de uso.
- El resultado de la IA **no es determinista**: guardar en el `Proyecto` la imagen de líneas
  devuelta (nuevo campo, p. ej. `lineasIA: Blob`) y procesar siempre desde ella; así la `Lamina`
  se puede regenerar igual. Requiere migración de IndexedDB (`storage/db.ts`).

**Integración (cualquiera de los dos caminos)**

1. Obtener el dibujo de líneas (blanco y negro) de la foto.
2. Pasarlo por `procesarDibujo()` (ya existe) para las zonas.
3. Nuevo: color de cada zona = color medio de la **foto original** dentro de la zona, en Lab;
   después agrupar esos colores con el mismo método de `autocolor.ts` (fusión por ΔE2000) para
   tener una paleta corta, y numerar con `numerarConTope`.
4. `esDibujo: false` para que funcione «revelar la original» al pintar.
5. Opción en «Nueva lámina» o en Configuración: «Estilo: foto simplificada / dibujo (IA)».

### C2. Colores con sentido para dibujos en blanco y negro con IA (opcional, decidido «B opcional»)

Aclarado con el usuario el 3 de diciembre de 2026: **la IA no colorea el dibujo; eso lo hace la
persona.** La IA solo decide qué color tiene sentido para cada zona (piel, cielo, pasto…), y esos
colores pasan a ser la paleta y los números de la lámina. La persona nunca ve una versión
coloreada por la IA.

- Opción 1, modelo de visión que responde en texto: se le envía el dibujo con las partes marcadas
  y devuelve una lista «parte → color» (y qué es cada parte). Sin imagen generada; más liviano.
  Con cientos de zonas pequeñas puede fallar: pedir colores por parte o por objeto, no por zona.
- Opción 2, modelo de imagen como paso interno: colorea una copia oculta y solo se toma el color
  promedio de cada zona (como C1 paso 3). Más preciso zona por zona, pero más pesado.
- Elegir comparando 2–3 servicios con dibujos propios al implementar (precios, límites y
  licencias cambian). Mismas reglas de clave del usuario, aviso de privacidad y guardado de los
  colores sugeridos en el proyecto para mantener el determinismo.

---

## 7. Orden recomendado, determinismo y criterios de aceptación

1. ✅ Parche de la sección 1 aplicado y publicado como v0.5.2.
2. ✅ **A0** (modo ilustración): arregla el caso de la captura (anime) y comparte piezas con A1 y A5.
3. ✅ **A1 + A5** (cortes y estilo de línea): son los que más cambian el aspecto con menos riesgo.
   Comparar antes/después con 3–4 fotos propias. `VERSION_PIPELINE = 8`.
4. ✅ **A2 + A3 + A4** (regiones, bordes curvos, área mínima visible): v10; A2 y A4 en versión
   simple.
5. ⏳ **B** (colores de dibujos sin IA): fondo, simetría y colores de Matet en v11; faltan formas
   repetidas y paletas armoniosas.
6. **Prototipo de C1 en el teléfono**: una rama aparte que mida calidad y tiempo con 2–3 modelos
   y decida. Si la calidad no alcanza, probar el camino en la nube.
7. C2 al final.

Criterios para dar por buena una lámina de foto:

- Ninguna zona donde no quepa su número a tamaño legible al zoom de ajuste.
- Sin tiras: compacidad mínima por zona (p. ej. ≥ 0,1).
- Bordes sin escalones visibles al zoom 2×.
- Un solo estilo de línea, oscuro y fino.
- Procesamiento < 3 s en portátil medio (sin IA) como dice CLAUDE.md.

Reglas del repo a recordar:

- Cada cambio de algoritmo sube `VERSION_PIPELINE` y debe decirse explícitamente.
- No agregar dependencias (p. ej. `onnxruntime-web`) sin explicar por qué y qué alternativa nativa
  se descartó.
- Imágenes de prueba generadas o propias. La página del dragón de la conversación es de Coloring
  Zebra: sirve como **referencia visual** del estilo buscado, pero no debe entrar al repositorio
  ni a las pruebas. Lo mismo con el fotograma de anime de la captura (personaje con derechos de
  terceros): para las pruebas, generar ilustraciones sintéticas de colores planos.

---
