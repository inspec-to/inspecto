/* InspecTo · funcionamento sem internet.
   Ao publicar uma versão nova, aumente o número abaixo (e o VERSAO em js/config.js). */
const VERSAO = 'inspecto-1.0.2';
const APP = ['./', 'index.html', 'setup.html', 'manifest.webmanifest', 'css/app.css', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png',
  'js/config.js', 'js/seed.js', 'js/db.js', 'js/auth.js', 'js/graph.js', 'js/sync.js', 'js/camera.js', 'js/kml.js', 'js/pdf.js', 'js/app.js', 'js/setup.js'];
const LIBS = ['https://cdn.jsdelivr.net/npm/@azure/msal-browser@3.27.0/lib/msal-browser.min.js', 'https://cdn.jsdelivr.net/npm/jspdf@2.5.2/dist/jspdf.umd.min.js'];
const NUNCA = /graph\.microsoft\.com|login\.microsoftonline\.com|login\.live\.com|api\.open-meteo\.com|sharepoint\.com/;

self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSAO).then(async c => {
    await c.addAll(APP);
    await Promise.all(LIBS.map(u => fetch(u, { mode: 'cors' }).then(r => r.ok && c.put(u, r)).catch(() => {})));
  }).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSAO).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const r = e.request;
  if (r.method !== 'GET' || NUNCA.test(r.url)) return;
  const fontes = /fonts\.(googleapis|gstatic)\.com|cdn\.jsdelivr\.net/.test(r.url);
  if (!fontes && new URL(r.url).origin !== location.origin) return;
  e.respondWith(caches.open(VERSAO).then(async c => {
    const hit = await c.match(r, { ignoreSearch: true });
    const net = fetch(r).then(res => { if (res.ok || res.type === 'opaque') c.put(r, res.clone()); return res; }).catch(() => null);
    if (hit) { e.waitUntil(net); return hit; }
    const res = await net;
    if (res) return res;
    if (r.mode === 'navigate') return c.match('index.html');
    return new Response('', { status: 504 });
  }));
});
