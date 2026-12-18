self.addEventListener('install', () => {
  self.skipWaiting()
})

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim())
})

self.addEventListener('push', (event) => {
  const data = event.data ? event.data.json() : { title: 'Hub Familiar', body: 'Novo lembrete!' }
  event.waitUntil(
    self.registration.showNotification(data.title || 'Hub Familiar', {
      body: data.body || '',
      icon: '/icon.svg',
    })
  )
})
