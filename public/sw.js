// 오프라인에서도 화면이 열리도록 앱 파일을 이 기기에 보관한다.
// 식사 기록 자체는 Firestore가 기기(IndexedDB)에 보관했다가 연결되면 올린다. 이 파일은 화면 파일만 맡는다.
// 같은 주소의 파일은 인터넷을 먼저 쓰고(배포가 바로 반영), 안 되면 보관본을 쓴다.
// Firebase SDK·글꼴·엑셀 라이브러리는 주소에 버전이 있어 보관본을 먼저 쓴다.
// Firestore·로그인 요청은 건드리지 않는다.

const CACHE = 'lunch-app-v1';
const SDK = 'https://www.gstatic.com/firebasejs/13.5.1/';
const SHELL = new URL('./', self.location).href;
const NET_WAIT_MS = 6000;

const PRECACHE = [
  './', 'manifest.webmanifest', 'icon.svg', 'icon-192.png', 'icon-512.png',
  'css/style.css',
  'js/app.js', 'js/util.js', 'js/kiosk.js', 'js/admin.js', 'js/month.js', 'js/print.js', 'js/export.js', 'js/guide.js',
  'js/fun.js', 'js/fun-words.js', 'js/rice.js', 'js/friends.js',
  'js/signpad.js', 'js/store-firebase.js', 'js/store-demo.js', 'js/firebase-config.js',
  SDK + 'firebase-app.js', SDK + 'firebase-auth.js', SDK + 'firebase-firestore.js',
  'https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css',
];

const CACHE_FIRST_HOSTS = new Set(['fonts.googleapis.com', 'fonts.gstatic.com', 'cdn.jsdelivr.net', 'cdn.sheetjs.com']);

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const c = await caches.open(CACHE);
    // 한 파일이 실패해도 나머지는 보관한다(빠진 파일은 처음 쓸 때 채워진다)
    await Promise.all(PRECACHE.map((u) => c.add(new Request(u, { cache: 'reload' })).catch(() => {})));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter((n) => n.startsWith('lunch-app-') && n !== CACHE).map((n) => caches.delete(n)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin === self.location.origin) {
    if (url.pathname.startsWith('/__/')) return; // Firebase 예약 경로
    e.respondWith(networkFirst(req, req.mode === 'navigate' ? SHELL : req));
  } else if (req.url.startsWith(SDK) || CACHE_FIRST_HOSTS.has(url.hostname)) {
    e.respondWith(cacheFirst(req));
  }
});

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/** 인터넷 먼저. 끊겼으면 바로, 느리면 NET_WAIT_MS 뒤에 보관본으로 */
async function networkFirst(req, key) {
  const c = await caches.open(CACHE);
  const cached = () => c.match(key, { ignoreSearch: true });
  const net = fetch(req).then(async (res) => {
    // 서버가 잠깐 고장 났으면(5xx) 오류 화면 대신 보관본을 쓴다
    if (res.status >= 500) return (await cached()) || res;
    if (res.ok && res.type === 'basic') c.put(key, res.clone()).catch(() => {});
    return res;
  });
  try {
    return await Promise.race([
      net,
      wait(NET_WAIT_MS).then(async () => (await cached()) || net),
    ]);
  } catch (err) {
    const hit = await cached();
    if (hit) return hit;
    throw err;
  }
}

/** 보관본 먼저. 없으면 받아서 보관 */
async function cacheFirst(req) {
  const c = await caches.open(CACHE);
  const hit = await c.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok || res.type === 'opaque') c.put(req, res.clone()).catch(() => {});
  return res;
}
