# Por números

Convierte cualquier imagen en una lámina para colorear por números, al estilo de las apps tipo Happy Color, directamente en el navegador. La app reduce los colores, separa la imagen en zonas, las numera y te deja colorearlas tocando cada una. Con **«Pintar con la imagen original»** activado, cada zona pintada revela la foto real, así que al terminar la lámina queda idéntica a la original.

Proyecto personal y de portafolio. Funciona 100 % en el navegador: no hay servidor y las imágenes nunca salen del dispositivo.

**Pruébala:** https://kingaskhar.github.io/por-numeros/

## Funciones

- Inicio **«Mis láminas»** con tarjeta «Continuar», pestañas En progreso / Terminadas y anillo de progreso (guardadas en IndexedDB).
- **Colores automáticos**: la app calcula cuántos colores necesita cada imagen (hasta 150 o más); tú eliges la dificultad.
- Configuración: vibración, animaciones, resaltado fuerte y tema claro u oscuro. Guía breve la primera vez.
- Procesamiento en un **Web Worker**: la interfaz no se congela.
- **Contornos vectoriales** suaves compartidos entre zonas vecinas (sin huecos ni costuras).
- Números nítidos a cualquier zoom; los que serían ilegibles se ocultan hasta acercar.
- **Tocar para pintar**, con el color expandiéndose desde el dedo; deslizar mueve la imagen.
- Sonidos suaves al pintar (se pueden apagar) y botón para **compartir la obra terminada**.
- **Ayudas** (2 por dibujo, a elegir): buscar la zona pendiente más difícil de ver, **varita** (pinta todo un número) y **bomba** (pinta alrededor del dedo).
- **Líneas del dibujo impresas**: los trazos oscuros de la imagen se ven desde el inicio, como en un libro para colorear.
- Lámina para imprimir en **PDF tamaño carta**, vectorial.
- Los colores terminados salen de la bandeja; al completar uno se elige el siguiente.
- Al terminar: resumen, **repetición animada** de cómo la pintaste y descarga.
- Exportación: **lámina SVG vectorial**, lámina PNG para imprimir con leyenda, e imagen terminada en PNG.
- **Copias de las láminas con su progreso**: exporta una lámina para seguirla en otro dispositivo, o guarda una copia de seguridad de todas desde Configuración, e impórtalas con «Importar».
- Teclado: `+` `-` zoom, `0` ajustar, flechas para desplazar, `[` `]` para cambiar de color.
- Tema claro y oscuro, respeta `prefers-reduced-motion`.

## Empezar

Necesitas [Node.js](https://nodejs.org/) 24 o superior y Git.

```bash
git clone https://github.com/KingAskhar/por-numeros.git
cd por-numeros
npm install
npm run dev        # http://localhost:5173
```

## Comandos

```bash
npm run dev        # servidor de desarrollo
npm run build      # compilación de producción en dist/
npm run preview    # sirve dist/ localmente
npm run test       # pruebas unitarias (Vitest)
npm run test:e2e   # prueba de humo end-to-end (Playwright)
npm run lint       # ESLint
npm run typecheck  # tsc --noEmit
npm run format     # Prettier
```

La primera vez que corras `npm run test:e2e` en una máquina nueva, instala el navegador de Playwright con `npx playwright install chromium`.

## App de Android (APK)

La app de Android usa [Capacitor](https://capacitorjs.com/): empaqueta la misma app web dentro de una app nativa, con vibración, menú de compartir para guardar las imágenes y el botón atrás del teléfono.

**Descargar el APK sin compilar nada:** cada vez que se sube un cambio a `main`, GitHub Actions compila el APK. Ve a la pestaña **Actions → APK de Android**, abre la última ejecución y descarga el artefacto `por-numeros-apk`. Al publicar una etiqueta (`git tag v1.0.0 && git push --tags`), el APK también queda en **Releases**, listo para descargar desde el teléfono. Para instalarlo, Android pide permitir «instalar apps desconocidas» para el navegador o el gestor de archivos.

**Compilarlo en tu computadora** (necesitas [Android Studio](https://developer.android.com/studio)):

```bash
npm run android:sync     # compila la web y la copia al proyecto Android
npm run android:abrir    # abre el proyecto en Android Studio (▶ para instalar en el teléfono)
```

Con el teléfono conectado por USB y la depuración USB activada, Android Studio lo instala directamente. El APK de depuración queda en `android/app/build/outputs/apk/debug/app-debug.apk`.

## Continuar el trabajo en otra computadora

Lo que quedó a medio hacer y los próximos pasos están en [docs/PENDIENTE.md](docs/PENDIENTE.md).

```bash
# la primera vez
git clone https://github.com/KingAskhar/por-numeros.git
cd por-numeros
npm install

# cada vez que retomes
git pull
npm install        # por si cambiaron dependencias
# … trabajar …
git add -A
git commit -m "Describe el cambio en imperativo"
git push
```

Las láminas que pintas se guardan en el navegador de cada equipo (IndexedDB), no en el repositorio.

## Estructura

```
src/
  core/      lógica pura del pipeline (color, k-means, filtros, zonas, distancia, etiquetas, contornos)
  worker/    Web Worker que ejecuta el pipeline y cliente para llamarlo
  render/    tablero en canvas, zoom y gestos, capa de números, exportación PNG/SVG
  ui/        galería, ajustes, bandeja de colores, juego, celebración
  storage/   IndexedDB (esquema y CRUD de proyectos)
tests/
  core/      pruebas de algoritmos con imágenes sintéticas
  e2e/       prueba de humo con Playwright
prototipo/   el prototipo original en un solo HTML (referencia de comportamiento)
docs/        notas de diseño
```

Las convenciones del proyecto y el detalle del pipeline están en [CLAUDE.md](CLAUDE.md). Las ideas tomadas de Happy Color están en [docs/happy-color.md](docs/happy-color.md).
