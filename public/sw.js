// Receives a photo or link shared from another app on Android. Everything else
// goes to the network as if this worker did not exist, and nothing is cached.
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()))

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'POST' || new URL(request.url).pathname !== '/share') return
  event.respondWith(
    receive(request).then(
      (query) => Response.redirect('/?' + query, 303),
      () => Response.redirect('/?share=missed', 303),
    ),
  )
})

// The photo stays on this device until the app opens and picks it up.
async function receive(request) {
  const form = await request.formData()
  const words = new URLSearchParams()
  for (const name of ['url', 'title', 'text']) {
    const value = form.get(name)
    if (typeof value === 'string' && value) words.set(name, value.slice(0, 8192))
  }
  const photo = form.get('photo')
  if (!(photo instanceof File) || !photo.size) return words
  const cache = await caches.open('askcloset-share')
  const headers = {
    'Content-Type': photo.type,
    'X-Shared-At': String(Date.now()),
    'X-Shared-Words': encodeURIComponent(words.toString()),
  }
  await cache.put('/shared-photo', new Response(photo, { headers }))
  return 'share=photo'
}
