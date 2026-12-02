/* eslint-disable no-undef */
importScripts('https://www.gstatic.com/firebasejs/11.10.0/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/11.10.0/firebase-messaging-compat.js');

firebase.initializeApp({
  apiKey: 'AIzaSyDVcGfIiOYxnVlcHvX8_TOjnEYoeKls9Ts',
  authDomain: 'swift-chord-3smzh.firebaseapp.com',
  projectId: 'swift-chord-3smzh',
  storageBucket: 'swift-chord-3smzh.firebasestorage.app',
  messagingSenderId: '68064310316',
  appId: '1:68064310316:web:bdd3dcf88dad8731dbcd89',
});

if (typeof firebase !== 'undefined' && typeof firebase.messaging === 'function') {
  const messaging = firebase.messaging();

  messaging.onBackgroundMessage((payload) => {
    const data = payload?.data || {};
    const title =
      payload?.notification?.title ||
      data.title ||
      'Nouvelle demande MS-Bukata';
    const body =
      payload?.notification?.body ||
      data.body ||
      'Une nouvelle demande de prestation vous a été assignée à Niamey.';
    const requestId = data.requestId || '';

    self.registration.showNotification(title, {
      body,
      icon: '/pwa-192x192.png',
      badge: '/pwa-192x192.png',
      tag: requestId ? `msbukata-req-${requestId}` : 'msbukata-push',
      renotify: true,
      requireInteraction: true,
      data: {
        url: data.url || '/partenaire',
        requestId,
      },
    });
  });
}

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const targetUrl = (event.notification.data && event.notification.data.url) || '/partenaire';

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ('focus' in client) {
          client.navigate(targetUrl).catch(() => {});
          return client.focus();
        }
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(targetUrl);
      }
      return undefined;
    })
  );
});
