// Service worker: works offline, isolates the page (COOP/COEP headers that GitHub Pages can't send, so ONNX Runtime's
// WASM fallback can use threads) and receives audio shared from other apps (manifest share_target).
// The model itself is stored by the engine (Origin Private File System), not here.
const SHELL = "transkript-v1";
const CDN = "transkript-cdn-v1"; // ONNX Runtime Web from jsDelivr (versioned URLs: never changes)
const FILES = [
  "./", "index.html", "manifest.webmanifest", "icons/icon-192.png", "icons/icon-512.png",
  "js/app.js", "js/history.js",
  ...["align", "asr", "decode", "engine", "engine_worker", "fbank", "features", "gpu_decoder", "host", "live",
    "modelstore", "ort", "ortlock", "rpc", "speaker", "tokenizer", "types", "usage"].map((f) => `js/engine/${f}.js`),
  "assets/mel_filters.bin", "assets/tokenizer.json", "assets/ctc_tokenizer.json",
];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(SHELL).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys()
    .then((ks) => Promise.all(ks.filter((k) => k.startsWith("transkript-") && k !== SHELL && k !== CDN && k !== "transkript-share").map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

function isolate(res) {
  if (!res || res.status === 0 || res.type === "opaque") return res;
  const h = new Headers(res.headers);
  h.set("Cross-Origin-Opener-Policy", "same-origin");
  h.set("Cross-Origin-Embedder-Policy", "credentialless");
  h.set("Cross-Origin-Resource-Policy", "same-origin");
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers: h });
}

async function shared(req) {
  try {
    const form = await req.formData();
    const file = form.get("audio");
    if (file && typeof file !== "string") {
      const cache = await caches.open("transkript-share");
      await cache.put("shared-file", new Response(file, { headers: { "content-type": file.type || "application/octet-stream", "x-name": encodeURIComponent(file.name || "") } }));
    }
  } catch { /* nothing usable shared */ }
  return Response.redirect("./?shared=1", 303);
}

self.addEventListener("fetch", (e) => {
  const req = e.request, url = new URL(req.url);
  if (req.method === "POST" && url.origin === location.origin && url.pathname.endsWith("/share")) return e.respondWith(shared(req));
  if (req.method !== "GET") return;
  if (url.host === "cdn.jsdelivr.net") {
    e.respondWith(caches.open(CDN).then(async (c) => {
      const hit = await c.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok) c.put(req, res.clone()).catch(() => {});
      return res;
    }));
    return;
  }
  if (url.origin !== location.origin) return; // Hugging Face: the engine stores the model itself
  e.respondWith((async () => {
    const cache = await caches.open(SHELL);
    try {
      const res = await fetch(req, { cache: "no-cache" });
      if (res.ok) cache.put(req, res.clone()).catch(() => {});
      return isolate(res);
    } catch (err) {
      const hit = (await cache.match(req, { ignoreSearch: true })) || (req.mode === "navigate" ? await cache.match("index.html") : null);
      if (hit) return isolate(hit);
      throw err;
    }
  })());
});
