const CACHE_NAME = "resume-builder-v2";
const CORE_ASSETS = [
  "./",
  "./index.html",
  "./manifest.webmanifest",
  "./src/styles/app.css",
  "./src/styles/resume.css",
  "./src/styles/print.css",
  "./src/app.js",
  "./src/renderer.js",
  "./src/form-editor.js",
  "./src/docx-export.js",
  "./src/analyzer.js",
  "./src/diff.js",
  "./src/storage.js",
  "./src/templates.js",
  "./src/lint.js",
  "./src/page-metrics.js",
  "./src/utils.js",
  "./src/ai-prompt.js",
  "./resume-formats/registry.js",
  "./resume-formats/shared/normalize-profile.js",
  "./resume-formats/countries/us.js",
  "./resume-formats/countries/uk.js",
  "./resume-formats/countries/canada.js",
  "./resume-formats/countries/australia.js",
  "./resume-formats/countries/germany.js",
  "./resume-formats/countries/uae.js",
  "./resume-formats/countries/india.js"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(CORE_ASSETS)).catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

// Network-first so local updates are always fresh, with cache fallback offline.
self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    fetch(event.request)
      .then((response) => {
        if (response && response.ok) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy)).catch(() => {});
        }
        return response;
      })
      .catch(() => caches.match(event.request))
  );
});
