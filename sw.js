// Made by pwa-kit/build.mjs: do not edit by hand. Run it again after adding, removing or renaming files.
// Online, the site always wins and the stored copy is refreshed. Offline, or when a page takes over 4 s, the stored copy opens.
const PREFIX = "BURN-IN-offline-", CACHE = PREFIX + "30285775ddf0";
const FILES = [
 "assets/favicon.svg",
 "assets/fonts/archivo-400-latin-ext.woff2",
 "assets/fonts/archivo-400-latin.woff2",
 "assets/fonts/archivo-700-italic-latin-ext.woff2",
 "assets/fonts/archivo-700-italic-latin.woff2",
 "assets/fonts/archivo-black-400-latin-ext.woff2",
 "assets/fonts/archivo-black-400-latin.woff2",
 "assets/fonts/bowlby-one-400-latin.woff2",
 "assets/fonts/fonts.css",
 "assets/fonts/krona-one-400-latin-ext.woff2",
 "assets/fonts/krona-one-400-latin.woff2",
 "assets/fonts/michroma-400-latin-ext.woff2",
 "assets/fonts/michroma-400-latin.woff2",
 "assets/fonts/righteous-400-latin-ext.woff2",
 "assets/fonts/righteous-400-latin.woff2",
 "assets/fonts/russo-one-400-latin-ext.woff2",
 "assets/fonts/russo-one-400-latin.woff2",
 "assets/fonts/space-mono-400-latin-ext.woff2",
 "assets/fonts/space-mono-400-latin.woff2",
 "assets/icon-180.png",
 "assets/icon-192.png",
 "assets/icon-32.png",
 "assets/icon-512.png",
 "assets/icon-mask.png",
 "css/site.css",
 "./",
 "js/app.js",
 "js/compose.js",
 "js/crt.js",
 "js/presets.js",
 "pwa.js",
 "site.webmanifest",
 "vendor/cellframe/cellframe.css",
 "vendor/cellframe/cellframe.js",
 "vendor/cellframe/themes.css"
];
const ours = new Set(FILES.map((f) => new URL(f, self.registration.scope).href));
const stored = new Set(); // pages opened from the stored copy keep using it, so two versions never mix

self.addEventListener("install", (e) => e.waitUntil(caches.open(CACHE)
  .then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: "reload" }))))
  .then(() => self.skipWaiting())));

// Other projects share this address: only delete old copies of this one.
self.addEventListener("activate", (e) => e.waitUntil(caches.keys()
  .then((names) => Promise.all(names.filter((n) => n.startsWith(PREFIX) && n !== CACHE).map((n) => caches.delete(n))))
  .then(() => self.clients.claim())));

self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url), key = u.origin + u.pathname.replace(/index\.html$/, "");
  if (e.request.method === "GET" && ours.has(key)) e.respondWith(answer(e, key));
});

async function answer(e, key) {
  const cache = await caches.open(CACHE), copy = () => cache.match(key, { ignoreVary: true });
  if (stored.has(e.clientId)) { const r = await copy(); if (r) return r; }
  const net = fetch(e.request).then((r) => {
    if (r.status === 200) { const c = r.clone(); e.waitUntil(cache.put(key, c).catch(() => {})); }
    return r;
  });
  const page = e.request.mode === "navigate";
  try {
    return await (page ? Promise.race([net, new Promise((_, no) => setTimeout(no, 4000, new Error("slow")))]) : net);
  } catch (err) {
    const r = await copy();
    if (!r) return net;
    net.catch(() => {});
    if (page && e.resultingClientId) stored.add(e.resultingClientId);
    return r;
  }
}
