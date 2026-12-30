// Only public, explicitly listed files may enter persistent storage.
const cacheName = 'workspace-static-v1'
const files = ['/offline.html', '/manifest.webmanifest', '/workspace-192.png', '/workspace-512.png']
self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(cacheName).then((cache) => cache.addAll(files)))
})
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith('workspace-static-') && key !== cacheName)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  )
})
self.addEventListener('fetch', (event) => {
  const request = event.request
  const url = new URL(request.url)
  if (
    request.method !== 'GET' ||
    url.origin !== self.location.origin ||
    url.pathname.startsWith('/api/')
  )
    return
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).catch(async () => (await caches.open(cacheName)).match('/offline.html')),
    )
  } else if (files.includes(url.pathname) && !url.search) {
    event.respondWith(
      caches.open(cacheName).then(async (cache) => (await cache.match(request)) || fetch(request)),
    )
  }
})
