/* 스마트 카드 천자문 · 서비스 워커
   - 문서(HTML) 요청: network-first → 최신 페이지를 먼저 받고, 오프라인이면 캐시로 폴백
   - 그 밖의 같은 출처 정적 파일(manifest·아이콘 등): stale-while-revalidate
*/
const CACHE_NAME = "smart-card-pwa-v1";
const SCOPE_URL = self.registration.scope; // e.g. https://giduklee.github.io/smart-card/
const SCOPE_PATH = new URL(SCOPE_URL).pathname;
const INDEX_URL = SCOPE_URL + "index.html";
const PRECACHE_URLS = [
  SCOPE_URL,
  INDEX_URL,
  SCOPE_URL + "manifest.json",
  SCOPE_URL + "icon-192.png",
  SCOPE_URL + "icon-512.png"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_URLS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.indexOf(SCOPE_PATH) !== 0) return;

  // 문서(HTML) 요청: 네트워크 우선, 실패 시 캐시된 index.html로 폴백
  const accept = request.headers.get("accept") || "";
  if (request.mode === "navigate" || accept.indexOf("text/html") !== -1) {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(INDEX_URL, copy));
          }
          return response;
        })
        .catch(() =>
          caches.match(INDEX_URL).then((cached) => cached || caches.match(SCOPE_URL))
        )
    );
    return;
  }

  // 정적 파일: 캐시가 있으면 바로 응답하고, 뒤에서 최신본으로 갱신
  event.respondWith(
    caches.open(CACHE_NAME).then((cache) =>
      cache.match(request).then((cached) => {
        const network = fetch(request)
          .then((response) => {
            if (response && response.ok) cache.put(request, response.clone());
            return response;
          })
          .catch(() => cached);
        return cached || network;
      })
    )
  );
});
