/* Service worker de Por números (app instalable y sin conexión).
 *
 * Lo genera el plugin `serviceWorker` de vite.config.ts en cada compilación: reemplaza
 * __VERSION__ (huella de los archivos) y __ARCHIVOS__ (lista JSON de lo que hay en dist/ salvo la
 * biblioteca). Así cada versión nueva tiene su propia caché y la anterior se borra.
 *
 * - Al instalar: guarda la app completa (HTML, JS, CSS, fuente, íconos).
 * - Páginas: primero la red (siempre la versión más nueva si hay conexión); sin conexión, la
 *   copia guardada.
 * - Resto (scripts, estilos, obras de la biblioteca): primero la copia guardada; lo que no
 *   está, se pide a la red y se guarda para la próxima vez (las obras se guardan al abrirlas).
 */
const VERSION = '__VERSION__';
const ARCHIVOS = JSON.parse('__ARCHIVOS__');
const CACHE = `por-numeros-${VERSION}`;

self.addEventListener('install', (evento) => {
  evento.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(['./', ...ARCHIVOS]))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (evento) => {
  evento.waitUntil(
    caches
      .keys()
      .then((nombres) =>
        Promise.all(
          nombres.filter((n) => n.startsWith('por-numeros-') && n !== CACHE).map((n) => caches.delete(n)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (evento) => {
  const pedido = evento.request;
  if (pedido.method !== 'GET' || new URL(pedido.url).origin !== self.location.origin) return;
  if (pedido.mode === 'navigate') {
    evento.respondWith(
      fetch(pedido)
        .then((respuesta) => {
          const copia = respuesta.clone();
          void caches.open(CACHE).then((cache) => cache.put('./', copia));
          return respuesta;
        })
        .catch(() => caches.match('./', { ignoreVary: true }).then((r) => r ?? Response.error())),
    );
    return;
  }
  evento.respondWith(
    // ignoreVary: los scripts de módulo llevan el encabezado Origin y la copia guardada no.
    caches.match(pedido, { ignoreVary: true }).then(
      (guardada) =>
        guardada ??
        fetch(pedido).then((respuesta) => {
          if (respuesta.ok) {
            const copia = respuesta.clone();
            void caches.open(CACHE).then((cache) => cache.put(pedido, copia));
          }
          return respuesta;
        }),
    ),
  );
});
