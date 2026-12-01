# Pendiente para continuar (1 de diciembre de 2026)

Nota de traspaso para seguir el trabajo en otro computador. Al abrir una sesión nueva con Claude Code en este repositorio, pídele: «lee docs/PENDIENTE.md y continúa».

## Estado

- Última versión publicada para Android: **v0.3.2** (Releases de GitHub).
- Todo lo que está en `main` compila y pasa `npm run typecheck`, `npm run lint`, `npm run test` y `npm run test:e2e`.

## 1. Biblioteca de dibujos y dibujo del día (a medio hacer)

Hecho y subido:

- Pantalla `src/ui/app/Biblioteca.tsx` (ruta `#/biblioteca`) con categorías y créditos.
- `src/ui/app/biblioteca-datos.ts`: lee `public/biblioteca/biblioteca.json`, `dibujoDelDia()` (probado).
- Tarjeta «Dibujo del día» y botón «Explorar la biblioteca» en el inicio (solo aparecen si existe el catálogo).
- Nueva lámina abre una obra de la biblioteca con la ruta `#/nueva/biblioteca/<id>`.

Falta:

- **Las imágenes.** En el computador del trabajo quedó corriendo una descarga; sus archivos NO están en el repositorio. Hay que (re)crear `public/biblioteca/` con ~30 obras de **dominio público o CC0** (Met Open Access, Art Institute of Chicago, Wikimedia Commons con PD-old), reducidas a ≤ 1600 px en JPEG ≤ 500 KB, y `biblioteca.json` con `{ id, archivo, titulo, autor, fecha, categoria, fuente, licencia, ancho, alto }`. Categorías: `fantasia`, `japoneses`, `naturaleza`, `pinturas`.
- Obras aprobadas por el usuario: La gran ola y Fuji rojo (Hokusai), Puente bajo la lluvia (Hiroshige), koi/grullas/cerezos; aves de Audubon, rosas de Redouté, Haeckel, William Morris; Van Gogh, Monet, Mucha, Klimt; fantasía y mitología (Rackham — El anillo del nibelungo, John Bauer — trolls, Gustave Doré, vasijas griegas, papiros egipcios).
- El usuario ya dio permiso para descargarlas. Mostrarle cómo queda cada una como lámina antes de publicar.

## 2. Dibujos en blanco y negro (libros para colorear) — empezado

Problema: un dibujo de líneas negras sobre blanco no trae colores; hoy todo el blanco se vuelve una zona gigante.
Decisión del usuario: ofrecer **las dos opciones, a elegir**:

1. **Colores sugeridos** (con números): las zonas son los espacios cerrados por las líneas; la app propone una paleta armoniosa.
2. **Pintura libre** (sin números): el usuario elige cualquier color y toca la zona.

Hecho: `src/core/dibujo.ts` (aún sin conectar) con `esDibujoParaColorear`, `lineasDelDibujo`, `opacidadDeLineas`, `regionesEntreLineas` y `paletaSugerida`.

Siguiente paso:

- En `pipeline.ts`: calcular `labOriginal = rgbaALab(px, n)` al inicio; si `esDibujoParaColorear`, llamar a una función `procesarDibujo` que: separe regiones entre líneas, reparta las líneas con `quitarTrazos`, fusione regiones menores al área mínima (escalada a la resolución), asigne colores (familia de tono por parte con `calcularBloques`, tono por tamaño) y numere con `numerarPorBloques`; `tinta = opacidadDeLineas(...)` siempre. Subir `VERSION_PIPELINE` a 7.
- En el worker: detectar el dibujo en una vista previa pequeña y procesarlo a mayor resolución (lado 1200) para que las líneas finas no se corten (`dimensionesTrabajo(…, esDibujo)`).
- Después, la **pintura libre**: guardar un color por zona en el proyecto y que el tablero lo use al dibujar las zonas pintadas.

## Preferencias del usuario a respetar

- Pintar es **solo tocar**; deslizar mueve la imagen (no al «pintar deslizando» ni a «mantener y arrastrar»).
- No elegir solo el siguiente número; bandeja en una sola fila con botón para ver todos.
- Sin avisos ni movimientos de cámara automáticos.
- 2 ayudas por dibujo compartidas entre buscar, varita y bomba.
- Explicar opciones en lenguaje simple, no técnico.
