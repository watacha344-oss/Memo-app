/* service worker
   VERSION と PRECACHE は、Vercel のビルド(tools/build.mjs)が書き込む。
   GitHub に入る → Vercel が作り直す → このファイルの中身が変わる → 端末が新しい版に気づく。
   ビルドしていないときはキャッシュしない。 */
const VERSION = '__APP_VERSION__';
const PRECACHE = '__PRECACHE__';
const STAMPED = Array.isArray(PRECACHE);
const CACHE = 'memo-' + VERSION, FONTS = 'memo-fonts';
const CSS_HOST = 'fonts.googleapis.com', FONT_HOST = 'fonts.gstatic.com';

self.addEventListener('install', e => {
  if (!STAMPED) { self.skipWaiting(); return; }
  // HTTPキャッシュを通さず、必ず最新のファイルを取る。入れかえはアプリ側の合図を待つ
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(PRECACHE.map(u => new Request(u, { cache: 'reload' })))));
});

self.addEventListener('message', e => { if (e.data === 'SKIP_WAITING') self.skipWaiting(); });

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('memo-') && k !== CACHE && k !== FONTS) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || !STAMPED) return;
  const url = new URL(req.url);
  if (url.protocol === 'https:' && (url.hostname === CSS_HOST || url.hostname === FONT_HOST)) { e.respondWith(font(e, url)); return; }
  if (url.origin !== self.location.origin) return;
  const key = req.mode === 'navigate' ? '/index.html' : url.pathname;
  e.respondWith(caches.match(key, { cacheName: CACHE }).then(hit => hit || fetch(req)));
});

// 書体: 一度使ったものは端末から返す。書体の本体は中身が変わらないので取り直さない
async function font(e, url) {
  const c = await caches.open(FONTS), hit = await c.match(url.href);
  if (hit && url.hostname === FONT_HOST) return hit;
  const net = fetch(url.href, { mode: 'cors', credentials: 'omit' }).then(async r => { if (r.ok) await c.put(url.href, r.clone()); return r; });
  if (!hit) return net;
  e.waitUntil(net.catch(() => { /* オフライン */ }));
  return hit;
}
