// Firebase Cloud Messaging Service Worker
// Import Firebase scripts
importScripts('https://www.gstatic.com/firebasejs/10.7.1/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/10.7.1/firebase-messaging-compat.js');

// Firebase configuration will be set by the client
let firebaseConfig = null;
let messaging = null;
let messageHandlerSetup = false;

// Function to initialize Firebase and setup message handler
function initializeFirebase(config) {
  if (!config || firebase.apps.length > 0) return;
  
  try {
    firebaseConfig = config;
    firebase.initializeApp(config);
    messaging = firebase.messaging();
    
    // Setup message handler once
    if (!messageHandlerSetup && messaging) {
      messaging.onBackgroundMessage((payload) => {
        console.log('[firebase-messaging-sw.js] Received background message ', payload);
        
        const notificationTitle = payload.notification?.title || 'HODL';
        const notificationOptions = {
          body: payload.notification?.body || 'You have a new notification',
          icon: payload.notification?.icon || '/web-app-manifest-192x192.png',
          badge: '/web-app-manifest-192x192.png',
          tag: payload.data?.tag || 'default',
          data: payload.data || {},
        };

        self.registration.showNotification(notificationTitle, notificationOptions);
      });
      messageHandlerSetup = true;
    }
  } catch (error) {
    console.error('[firebase-messaging-sw.js] Firebase initialization error:', error);
  }
}

// Listen for config from client
self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'FIREBASE_CONFIG') {
    initializeFirebase(event.data.config);
  }
});

// Try to initialize with config from public file (fallback)
fetch('/firebase-config.json')
  .then(res => {
    if (res.ok) return res.json();
    throw new Error('Config file not found');
  })
  .then(config => {
    // Only use if config has valid values (not placeholders)
    if (config && config.apiKey && !config.apiKey.includes('YOUR_')) {
      initializeFirebase(config);
    }
  })
  .catch(() => {
    // Config file not found or invalid, will wait for client message
    console.log('[firebase-messaging-sw.js] Waiting for Firebase config from client');
  });

// Handle notification clicks
self.addEventListener('notificationclick', (event) => {
  event.notification.close();

  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((clientList) => {
      // If there's already a window open, focus it
      for (let i = 0; i < clientList.length; i++) {
        const client = clientList[i];
        if (client.url === '/' && 'focus' in client) {
          return client.focus();
        }
      }
      // Otherwise, open a new window
      const urlToOpen = event.notification.data?.url || '/';
      return clients.openWindow(urlToOpen);
    })
  );
});
