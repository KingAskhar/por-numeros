# Pendiente para continuar (actualizado el 7 de diciembre de 2026)

Nota de traspaso para seguir el trabajo en otro computador. Al abrir una sesión nueva con Claude Code en este repositorio, pídele: «lee docs/PENDIENTE.md y docs/PLAN-2-diciembre.md y continúa con el plan».

**El trabajo siguiente está en [docs/PLAN-2-diciembre.md](PLAN-2-diciembre.md)**: Fase A casi completa (A2 y A4 en versión simple), Fase B en parte (faltan formas repetidas y paletas armoniosas) y, al final, IA (Fase C). En C2 la IA **solo sugiere** el color de cada zona; nunca colorea el dibujo (decidido con el usuario el 3 de diciembre).

## Estado

- Última versión publicada para Android: **v0.11.2** (7 de diciembre de 2026, procesador v15): en las imágenes subidas, las manchas y los puntos negros vuelven a imprimirse como líneas (antes salían manchas de colores al azar sobre pestañas, escamas y uniones de líneas). Los colores de los dibujos subidos siguen siendo sugeridos, sin relación con lo que muestra la imagen.
- **v0.11.0** (7 de diciembre de 2026, procesador v13): dibujos sin doble línea ni manchas de la guía junto a los trazos, puntos redondos (mariquitas) como zonas y líneas vectoriales parejas y nítidas.
- **v0.10.1** (7 de diciembre de 2026): modo desarrollador (Configuración → tocar 7 veces la versión; otra vez 7 para quitarlo) con varita infinita y «Pintar todo».
- **v0.10.0** (7 de diciembre de 2026, procesador v12): manchas negras de los dibujos como zonas para pintar y ajuste «Fondo del tablero» (con puntos o blanco).
- Anterior: **v0.9.0** (Releases de GitHub, 3 de diciembre de 2026, procesador v11): `juego.ts` dividido en módulos; líneas del tablero más gruesas y suaves entre piezas del mismo color; dibujos con huecos cerrados, fondo suave y simetría; **28 páginas de Jean Matet con los colores del propio ilustrador** (`scripts/alinear-colores.mjs`); **PWA** instalable y sin conexión; **estadísticas** de sesiones en Configuración.
- En v0.10.0 las láminas de dibujos ya empezadas muestran el aviso de que el progreso puede no coincidir (`src/core/manchas.ts`).
- Todo compila y pasa `npm run typecheck`, `npm run lint`, `npm run test` y `npm run test:e2e`.
- En Windows, si PowerShell bloquea `npx`, usar `npx.cmd` y `npm.cmd`.

## Esperando decisión del usuario

- **Obras a color de la biblioteca (31):** que el usuario diga cuáles quitar (borrar el archivo y su entrada en `biblioteca.json`).
- **IA (Fase C1, foto → dibujo de líneas):** candidato principal _Informative Drawings_ (Chan et al., CVPR 2022), que ya tiene una versión ONNX publicada; correría en el teléfono con `onnxruntime-web` (dependencia nueva) más el modelo descargado. Falta: aprobación del usuario para la dependencia, confirmar la licencia en el LICENSE del repositorio original (las fuentes secundarias dicen MIT) y medir tamaño y tiempo en un teléfono medio. _Anime2Sketch_ (código MIT; licencia de los pesos sin confirmar) para anime.

## 1. Biblioteca de dibujos y dibujo del día

Hecho y subido:

- Pantalla `src/ui/app/Biblioteca.tsx` (ruta `#/biblioteca`) con categorías y créditos.
- `src/ui/app/biblioteca-datos.ts`: lee `public/biblioteca/biblioteca.json`, `dibujoDelDia()` (probado).
- Tarjeta «Dibujo del día» y botón «Explorar la biblioteca» en el inicio (solo aparecen si existe el catálogo).
- Nueva lámina abre una obra de la biblioteca con la ruta `#/nueva/biblioteca/<id>`.

Imágenes: **incluidas** en `public/biblioteca/` (59 obras): 28 páginas para colorear de Jean Matet (1920–1925, dominio público, cada una con su versión coloreada por él como guía de colores) y 31 obras a color (cada una ≤ 500 KB): fantasía 10, japoneses 7, naturaleza 6, pinturas 8; las obras se muestran en blanco y negro. Todas CC0 o dominio público según el museo (Met, Art Institute de Chicago) o Wikimedia Commons; autor, fuente y licencia en `biblioteca.json` y en la sección «Créditos» de la pantalla.

Falta:

- **Revisar las 31 obras a color con el usuario**: mostrarle cómo queda cada obra como lámina y quitar las que no le gusten (borrar el archivo y su entrada en `biblioteca.json`).
- Ojo: `dore-hipogrifo` y `haeckel-polillas` son en blanco y negro (necesitan el modo dibujo de la sección 2). Las dos egipcias son copias de pinturas de tumbas hechas a inicios del siglo XX que el Met marca como dominio público.
- Si se quitan obras tras revisarlas, publicar una versión nueva (el APK las incluye todas).

## 2. Dibujos en blanco y negro — hecho (publicado en v0.5.0)

Colores sugeridos con números y pintura libre funcionando (procesador v7). Junto con esto se aplicaron las notas del usuario del 1 de diciembre: solo lupa, repetición de 5 s que vuelve al menú, desvanecimiento al elegir número, subir sin opciones con dificultad automática (máx. 150 colores), imagen conservada al ir a otra pantalla, barra de navegación abajo y presentación al abrir.

Notas:

- Las dos obras en grises de la biblioteca (Doré, polillas de Haeckel) no son dibujos de líneas: quedan como láminas en grises (decidido con el usuario).

## Preferencias del usuario a respetar

- Pintar es **solo tocar**; deslizar mueve la imagen (no al «pintar deslizando» ni a «mantener y arrastrar»).
- No elegir solo el siguiente número; bandeja en una sola fila con botón para ver todos.
- Sin avisos ni movimientos de cámara automáticos.
- Solo la lupa como ayuda, 2 por dibujo.
- Sin sonidos mientras se pinta (solo la melodía al terminar).
- El final es sorpresa: sin «Ver resultado» ni «Imagen terminada» en Descargar mientras se pinta.
- Animaciones suaves (panel de fin que sube, repetición con desvanecido zona por zona); las decide solo el ajuste «Animaciones» de la app, no el ahorro de energía del sistema.
- La IA nunca colorea el dibujo: solo sugiere qué color tiene sentido para cada zona.
- Biblioteca en blanco y negro, con dibujos de líneas como en las apps de colorear (✅ 18 páginas de Jean Matet; se pueden sumar más álbumes de Matet de 1920–1925: Aux champs, Jeux d'enfants, En vacances… preguntar antes de descargar).
- Los colores con sentido para los dibujos (Fase B/C) quedan a criterio de Claude; los álbumes de Matet traen la misma página coloreada por el ilustrador, que podría dar esos colores.
- Al terminar: preguntar antes de la repetición (15 s); menú de fin abajo de la imagen, nunca encima.
- Explicar opciones en lenguaje simple, no técnico.
