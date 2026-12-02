# Pendiente para continuar (actualizado el 2 de diciembre de 2026)

Nota de traspaso para seguir el trabajo en otro computador. Al abrir una sesión nueva con Claude Code en este repositorio, pídele: «lee docs/PENDIENTE.md y docs/PLAN-2-diciembre.md y continúa con el plan».

**El trabajo siguiente está en [docs/PLAN-2-diciembre.md](PLAN-2-diciembre.md)**: láminas de fotos más limpias (Fase A, empezando por el modo ilustración para anime y caricaturas), colores con sentido en los dibujos (Fase B) y, al final, IA (Fase C).

## Estado

- Última versión publicada para Android: **v0.5.1** (Releases de GitHub), con la biblioteca incluida.
- En `main`, sin publicar todavía: el menú de fin abajo de la imagen y la pregunta antes de la repetición de 15 s (sección 1 del plan). Publicarlo como **v0.5.2**.
- Todo lo que está en `main` compila y pasa `npm run typecheck`, `npm run lint`, `npm run test` y `npm run test:e2e`.

## 1. Biblioteca de dibujos y dibujo del día (a medio hacer)

Hecho y subido:

- Pantalla `src/ui/app/Biblioteca.tsx` (ruta `#/biblioteca`) con categorías y créditos.
- `src/ui/app/biblioteca-datos.ts`: lee `public/biblioteca/biblioteca.json`, `dibujoDelDia()` (probado).
- Tarjeta «Dibujo del día» y botón «Explorar la biblioteca» en el inicio (solo aparecen si existe el catálogo).
- Nueva lámina abre una obra de la biblioteca con la ruta `#/nueva/biblioteca/<id>`.

Imágenes: **incluidas** en `public/biblioteca/` (31 obras, 12 MB, cada una ≤ 500 KB): fantasía 10, japoneses 7, naturaleza 6, pinturas 8. Todas CC0 o dominio público según el museo (Met, Art Institute de Chicago) o Wikimedia Commons; autor, fuente y licencia en `biblioteca.json` y en la sección «Créditos» de la pantalla.

Falta:

- **Revisarlas con el usuario**: mostrarle cómo queda cada obra como lámina y quitar las que no le gusten (borrar el archivo y su entrada en `biblioteca.json`).
- Ojo: `dore-hipogrifo` y `haeckel-polillas` son en blanco y negro (necesitan el modo dibujo de la sección 2). Las dos egipcias son copias de pinturas de tumbas hechas a inicios del siglo XX que el Met marca como dominio público.
- La v0.4.0 ya incluye las 31 obras (APK de ~17 MB); si se quitan obras tras revisarlas, publicar una versión nueva.

## 2. Dibujos en blanco y negro — hecho (publicado en v0.5.0)

Colores sugeridos con números y pintura libre funcionando (procesador v7). Junto con esto se aplicaron las notas del usuario del 1 de diciembre: solo lupa, repetición de 5 s que vuelve al menú, desvanecimiento al elegir número, subir sin opciones con dificultad automática (máx. 150 colores), imagen conservada al ir a otra pantalla, barra de navegación abajo y presentación al abrir.

Notas:

- Las dos obras en grises de la biblioteca (Doré, polillas de Haeckel) no son dibujos de líneas: quedan como láminas en grises (decidido con el usuario).

## Preferencias del usuario a respetar

- Pintar es **solo tocar**; deslizar mueve la imagen (no al «pintar deslizando» ni a «mantener y arrastrar»).
- No elegir solo el siguiente número; bandeja en una sola fila con botón para ver todos.
- Sin avisos ni movimientos de cámara automáticos.
- Solo la lupa como ayuda, 2 por dibujo.
- Al terminar: preguntar antes de la repetición (15 s); menú de fin abajo de la imagen, nunca encima.
- Explicar opciones en lenguaje simple, no técnico.
