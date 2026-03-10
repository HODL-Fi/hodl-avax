/**
 * Utility to send Firebase config to the service worker
 * This is needed because service workers can't access process.env directly
 */
export function sendFirebaseConfigToServiceWorker() {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) {
    return;
  }

  const firebaseConfig = {
    apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
    authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
    projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
    storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
    messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
    appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
    measurementId: process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID,
  };

  // Check if all required config values are present
  if (!firebaseConfig.apiKey || !firebaseConfig.projectId || !firebaseConfig.messagingSenderId) {
    console.warn("Firebase config is incomplete. Some environment variables may be missing.");
    return;
  }

  // Function to send config to service worker
  const sendConfig = (registration: ServiceWorkerRegistration) => {
    if (registration.active) {
      registration.active.postMessage({
        type: "FIREBASE_CONFIG",
        config: firebaseConfig,
      });
      console.log("Firebase config sent to service worker");
    } else if (registration.installing) {
      // If service worker is installing, wait for it to activate
      registration.installing.addEventListener("statechange", () => {
        if (registration.active) {
          registration.active.postMessage({
            type: "FIREBASE_CONFIG",
            config: firebaseConfig,
          });
          console.log("Firebase config sent to service worker (after install)");
        }
      });
    }
  };

  // Wait for service worker to be ready, then send config
  navigator.serviceWorker.ready.then(sendConfig).catch((err) => {
    console.error("Error sending Firebase config to service worker:", err);
  });

  // Also listen for new service workers
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    navigator.serviceWorker.ready.then(sendConfig);
  });

  // Send immediately if service worker is already available
  if (navigator.serviceWorker.controller) {
    navigator.serviceWorker.controller.postMessage({
      type: "FIREBASE_CONFIG",
      config: firebaseConfig,
    });
    console.log("Firebase config sent to existing service worker");
  }
}
