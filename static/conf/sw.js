/* Deixa o app abrir sem internet (depósito). Guarda só os arquivos do próprio app. */
const V = 'conf-v7';
const ARQUIVOS = ['/', '/static/conf/app.js', '/static/conf/nucleo.js', '/static/conf/style.css', '/static/conf/icon.svg',
  '/static/conf/exemplo-nfe.xml', '/static/conf/exemplo-pedido.txt', '/static/conf/exemplo-espelho.pdf', '/static/conf/pdf.min.js', '/static/conf/pdf.worker.min.js', '/manifest.webmanifest'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(V).then((c) => c.addAll(ARQUIVOS)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== V).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  const dentro = ARQUIVOS.includes(u.pathname);
  if (!dentro) return;
  // rede primeiro (pega versão nova); sem internet, usa o guardado
  e.respondWith(fetch(e.request).then((r) => { const cp = r.clone(); caches.open(V).then((c) => c.put(e.request, cp)); return r; }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
