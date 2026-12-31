// Keeps one screen (/offline) and the app's scripts on the tablet. Signed-in pages
// are never stored.
const CACHE = "aisle-walk-v1";
const SHELL = "/offline";

async function saveShell() {
  const response = await fetch(SHELL, { cache: "no-store" });
  if (!response.ok || response.redirected) return;
  const html = await response.clone().text();
  const cache = await caches.open(CACHE);
  const before = await cache.match(SHELL);
  if (before && (await before.text()) === html) return;
  // A new build: fetch its files before swapping the screen over.
  const files = [...new Set(html.match(/\/_next\/static\/[^"'\\\s)]+/g) || [])];
  await cache.addAll(files);
  await cache.put(SHELL, response);
  for (const request of await cache.keys()) {
    const path = new URL(request.url).pathname;
    if (path.startsWith("/_next/static/") && !files.includes(path)) await cache.delete(request);
  }
}

self.addEventListener("install", (event) => {
  event.waitUntil(saveShell().then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((names) => Promise.all(names.filter((n) => n !== CACHE).map((n) => caches.delete(n))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("message", (event) => {
  if (event.data === "refresh") event.waitUntil(saveShell().catch(() => {}));
});

async function page(request, url) {
  try {
    // A weak signal can hang, so give up and show the saved screen.
    return await fetch(request, { signal: AbortSignal.timeout(10000) });
  } catch (error) {
    const saved = await caches.match(SHELL);
    if (!saved) throw error;
    return url.pathname === SHELL ? saved : Response.redirect(`${SHELL}?from=${encodeURIComponent(url.pathname)}`);
  }
}

async function file(request) {
  const saved = await caches.match(request);
  if (saved) return saved;
  const response = await fetch(request);
  if (response.ok) (await caches.open(CACHE)).put(request, response.clone());
  return response;
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;
  if (request.mode === "navigate") {
    // Downloads such as the report PDF are left alone.
    // So are associates' pages: the saved screen is the supervisor's.
    if (!url.pathname.startsWith("/report/pdf") && !/^\/my(\/|$)/.test(url.pathname)) event.respondWith(page(request, url));
  } else if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(file(request));
  }
});
