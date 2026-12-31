const CACHE_NAME = "jogos-da-banda-shell-v29";
const APP_SHELL = ["/", "/index.html", "/css/styles.css", "/manifest.webmanifest", "/assets/icon.svg", "/assets/icon-192.png", "/assets/icon-512.png", "/assets/icon-maskable-512.png", "/assets/apple-touch-icon.png", "/config.js", "/js/app.js", "/js/state.js", "/js/i18n.js", "/js/auth.js", "/js/profile.js", "/js/supabase-client.js", "/js/games/registry.js", "/js/games/game-shell.js", "/js/games/engines/nante.js", "/js/games/engines/sueca.js", "/js/games/engines/burro.js", "/js/games/engines/pesca.js", "/js/games/engines/dama.js", "/js/ui/navigation.js", "/js/ui/notifications.js"];
self.addEventListener("install", event => {
  event.waitUntil(caches.open(CACHE_NAME).then(cache => cache.addAll(APP_SHELL)));
  self.skipWaiting();
});
self.addEventListener("activate", event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key !== CACHE_NAME).map(key => caches.delete(key)))));
  self.clients.claim();
});
self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET" || new URL(request.url).origin !== self.location.origin) return;
  event.respondWith(fetch(request).then(response => {
    const copy = response.clone();
    caches.open(CACHE_NAME).then(cache => cache.put(request, copy));
    return response;
  }).catch(() => caches.match(request).then(cached => cached || caches.match("/index.html"))));
});
