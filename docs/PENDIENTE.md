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

## En curso: prueba de colores sugeridos por IA (Fase C2, 7 de diciembre de 2026)

El usuario eligió **colores sugeridos por IA** para los dibujos subidos (en lugar de paletas
armoniosas o pintura libre primero) y aprobó este plan corto:

1. **Prueba previa, sin tocar la app** (en curso): comparar servicios con dibujos de Matet y elegir.
2. Configuración: sección «Colores con IA» con la clave del propio usuario (guardada solo en el
   dispositivo) y el aviso de que el dibujo se envía al servicio.
3. La IA sugiere un color por parte del dibujo (no por cada zona chica); los colores se guardan en
   el proyecto para que la lámina se regenere igual. Sin clave, sin internet o si falla: colores de
   ahora y un aviso. Procesador v16. Sin dependencias nuevas (llamada directa con `fetch`).

El usuario eligió probar **solo Gemini** (gratis; Claude es de pago). Cómo seguir:

1. El usuario crea una clave en aistudio.google.com y la guarda en `~/.claves-por-numeros.env`
   (`notepad $HOME\.claves-por-numeros.env`, línea `GEMINI_API_KEY=...`). **Nunca** en el chat ni en
   el repositorio (el repositorio y el APK son públicos). La clave del trabajo fue borrada.
2. `npm run dev` y, en otra terminal, `node scripts/probar-colores-ia.mjs` (unos 15 min con 6
   dibujos). Resultados en `.pruebas/colores-ia/`: dibujo marcado, vista con los colores de cada
   modelo, del ilustrador y los actuales, y `resumen.json`.
3. Mirar las vistas, no solo los números: el ΔE mide el parecido con los colores de Matet (antiguos
   y apagados); un color natural puede verse bien y quedar lejos del de Matet.
4. Mostrar los resultados al usuario y decidir con él antes de implementar los pasos 2 y 3.

Resultados en el trabajo (parecido = % del área con ΔE2000 < 20 contra el ilustrador):

| Dibujo  | Colores actuales | gemini-3.8-flash | gemini-3.5-flash-lite |
| ------- | ---------------- | ---------------- | --------------------- |
| Rosa    | 6 %              | 0 % (133 s)      | 1 % (2,5 s)           |
| Gallo   | 64 %             | 33 % (94 s)      | 35 % (3,2 s)          |
| Jirafas | 86 %             | falló (503)      | 7 % (4,0 s)           |
| Caballo | 51 %             | 17 % (63 s)      | 31 % (4,4 s)          |
| Ronda   | 45 %             | 50 % (112 s)     | 65 % (4,5 s)          |
| Pájaros | 86 %             | 90 % (41 s)      | 4 % (7,4 s)           |

- `gemini-3.8-flash` estuvo casi siempre saturado (503 «high demand») y tardó 1,5–3 min; el liviano
  `gemini-3.5-flash-lite` respondió en 2–4 s, lo único usable en la app. Hay que pedir el color en
  hexadecimal explícitamente (la primera vez respondió «marrón dorado»).
- **La rosa (`matet-fleurs-03`) no sirve para comparar**: sus líneas no cierran y la app junta
  rosa, hojas y fondo en una sola zona gigante (37 zonas). Es un problema aparte de la app: sin
  guía, los dibujos de líneas abiertas quedan con zonas enormes.
- **A ojo, el número engaña**: en el caballo, Gemini liviano da cabeza beige, crin café, collar
  rojo y cielo celeste (tiene sentido) y aun así «pierde» contra los colores actuales (cabeza
  lila, mejillas celestes), porque Matet usa tonos oliva y apagados. Errores vistos: el margen de
  abajo en gris oscuro y algunas zonas grises sin sentido. Falta revisar a ojo las demás vistas
  (hay que repetir la prueba: las imágenes del trabajo quedaron en una carpeta temporal).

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
