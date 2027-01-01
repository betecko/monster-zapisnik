// Drží appku v telefonu, aby šla otevřít i bez internetu.
// S připojením se vždycky bere čerstvá verze, takže po úpravách tu není potřeba nic měnit.
const APP = 'monster-zapisnik-appka';
const PICTURES = 'monster-zapisnik-obrazky';

const FILES = [
  './', 'manifest.webmanifest', 'css/style.css', 'css/wrapped.css', 'css/progress.css',
  'js/db.js', 'js/backup.js', 'js/words.js', 'js/flavors.js', 'js/photo.js', 'js/fizz.js', 'js/progress.js', 'js/quips.js', 'js/morph.js', 'js/wrapped.js', 'js/app.js',
  'icons/icon-192.png', 'icons/apple-touch-icon.png',
];
// obrázky plechovek a písmo se nemění, stačí je stáhnout jednou
const isLasting = url => ['fonts.googleapis.com', 'fonts.gstatic.com'].includes(url.hostname) || (url.origin === self.location.origin && url.pathname.includes('/obrazky/'));

self.addEventListener('install', e => {
  e.waitUntil(caches.open(APP).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('monster-zapisnik') && k !== APP && k !== PICTURES).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

async function lasting(request) {
  const cache = await caches.open(PICTURES);
  const have = await cache.match(request.url);
  if (have) return have;
  const got = await fetch(request);
  if (got.ok || got.type === 'opaque') await cache.put(request.url, got.clone());
  return got;
}

// Nejdřív síť. Když neodpoví do tří vteřin, vezme se uložená kopie.
// GitHub dovoluje prohlížeči držet každý soubor deset minut. Bez no-cache by se po updatu potkala nová stránka
// se starými styly nebo skripty.
async function fresh(request) {
  const cache = await caches.open(APP);
  const have = () => cache.match(request, { ignoreSearch: true }).then(r => r || (request.mode === 'navigate' ? cache.match('./') : undefined));
  const net = fetch(request.url, { cache: 'no-cache' }).then(async got => {
    if (got.ok) await cache.put(request, got.clone());
    return got;
  });
  const late = new Promise(r => setTimeout(r, 3000)).then(have);
  try {
    return await Promise.race([net, late]) || await net;
  } catch (err) {
    const saved = await have();
    if (saved) return saved;
    throw err;
  }
}

self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  if (isLasting(url)) e.respondWith(lasting(e.request));
  else if (url.origin === self.location.origin) e.respondWith(fresh(e.request));
});

// Appka po startu pošle seznam obrázků, ať je celá lednice připravená i bez signálu.
self.addEventListener('message', e => {
  const list = (e.data?.pictures || []).filter(url => isLasting(new URL(url)));
  e.waitUntil(Promise.all(list.map(url => lasting(new Request(url)).catch(() => {}))));
});
