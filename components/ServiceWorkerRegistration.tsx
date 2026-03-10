"use client";

import { useEffect } from "react";
import { sendFirebaseConfigToServiceWorker } from "@/utils/firebase/serviceWorkerConfig";

/**
 * Component to register the Firebase Messaging service worker on app load
 * This should be mounted once in the app root
 */
export default function ServiceWorkerRegistration() {
  useEffect(() => {
    if (typeof window === "undefined") return;

    // Register Firebase messaging service worker
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker
        .register("/firebase-messaging-sw.js", { scope: "/" })
        .then((registration) => {
          console.log("Firebase Messaging Service Worker registered:", registration);
          
          // Send Firebase config to service worker
          sendFirebaseConfigToServiceWorker();
        })
        .catch((error) => {
          console.error("Firebase Messaging Service Worker registration failed:", error);
        });
    }
  }, []);

  return null;
}
