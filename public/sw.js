// خدمة عمل بسيطة: الشبكة أولاً (لتصل التحديثات والإعدادات فوراً) ثم النسخة المخزّنة عند انقطاع الإنترنت.
// لا تتدخل في أي طلب خارج هذا الموقع (Supabase) ولا في ملفات الأغاني.
const CACHE = 'darbha-__APP_VERSION__';
const CORE = ['./', 'index.html', 'config.js', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png'];
const CACHEABLE = /(\/|\/index\.html|\/config\.js|\/manifest\.webmanifest|\/icon-\d+\.png)$/;

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => Promise.allSettled(CORE.map((u) => c.add(u)))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((ks) => Promise.all(ks.filter((k) => k.startsWith('darbha-') && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== location.origin || !CACHEABLE.test(u.pathname)) return;
  e.respondWith(
    fetch(r).then((res) => {
      if (res.status === 200) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(r, copy)); }
      return res;
    }).catch(() => caches.match(r).then((m) => m || caches.match('index.html'))),
  );
});
