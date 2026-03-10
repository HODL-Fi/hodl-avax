import { useCallback, useEffect, useState } from "react";
import { postFetch } from "@/utils/api/fetch";
import { messaging, initError } from "@/utils/firebase/config";
import { getToken, onMessage } from "firebase/messaging";
import { sendFirebaseConfigToServiceWorker } from "@/utils/firebase/serviceWorkerConfig";

export type PushNotificationPermission = "default" | "granted" | "denied";

/**
 * Hook to manage Firebase Cloud Messaging (FCM) push notifications
 */
export function usePushNotifications() {
  const [permission, setPermission] = useState<PushNotificationPermission>("default");
  const [isSupported, setIsSupported] = useState(false);
  const [isRegistered, setIsRegistered] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fcmToken, setFcmToken] = useState<string | null>(null);

  // Check if push notifications are supported
  useEffect(() => {
    if (typeof window === "undefined") return;

    const checkSupport = async () => {
      // Check browser support
      if (!("serviceWorker" in navigator) || !("Notification" in window)) {
        setIsSupported(false);
        setError("Service Workers or Notifications API not supported in this browser");
        return;
      }

      // Check Firebase initialization
      if (!messaging) {
        setIsSupported(false);
        if (initError) {
          setError(initError);
        } else {
          setError("Firebase Messaging is not initialized. Please check your Firebase configuration.");
        }
        return;
      }

      setIsSupported(true);
      setError(null);

      // Check current permission
      if ("Notification" in window) {
        setPermission(Notification.permission as PushNotificationPermission);
      }

      // Check if FCM token exists
      try {
        const vapidKey = process.env.NEXT_PUBLIC_FIREBASE_VAPID_KEY;
        if (!vapidKey) {
          console.warn("Firebase VAPID key is not configured");
          return;
        }

        const token = await getToken(messaging, {
          vapidKey: vapidKey,
        });
        if (token) {
          setFcmToken(token);
          setIsRegistered(true);
        }
      } catch (err: any) {
        console.error("Error getting FCM token:", err);
        setIsRegistered(false);
        // Don't set error here as this is just checking for existing token
      }
    };

    checkSupport();
  }, []);

  // Set up foreground message handler
  useEffect(() => {
    if (!messaging) return;

    const unsubscribe = onMessage(messaging, (payload) => {
      console.log("Message received in foreground:", payload);
      // You can show a notification here if needed
      if (payload.notification) {
        new Notification(payload.notification.title || "HODL", {
          body: payload.notification.body,
          icon: payload.notification.icon || "/web-app-manifest-192x192.png",
          badge: "/web-app-manifest-192x192.png",
        });
      }
    });

    return () => unsubscribe();
  }, []);

  /**
   * Request push notification permission
   */
  const requestPermission = useCallback(async (): Promise<PushNotificationPermission> => {
    if (!("Notification" in window)) {
      throw new Error("Notifications are not supported in this browser");
    }

    const permission = await Notification.requestPermission();
    setPermission(permission as PushNotificationPermission);
    return permission as PushNotificationPermission;
  }, []);

  /**
   * Register service worker for FCM
   */
  const registerServiceWorker = useCallback(async (): Promise<ServiceWorkerRegistration | null> => {
    if (!("serviceWorker" in navigator)) {
      throw new Error("Service Workers are not supported in this browser");
    }

    try {
      // Register Firebase messaging service worker
      const registration = await navigator.serviceWorker.register("/firebase-messaging-sw.js", {
        scope: "/",
      });
      console.log("Firebase Messaging Service Worker registered:", registration);
      return registration;
    } catch (err) {
      console.error("Service Worker registration failed:", err);
      throw err;
    }
  }, []);

  /**
   * Subscribe to push notifications (get FCM token)
   */
  const subscribe = useCallback(async (): Promise<string | null> => {
    setIsLoading(true);
    setError(null);

    try {
      if (!messaging) {
        throw new Error("Firebase Messaging is not initialized");
      }

      // Request permission first
      const permission = await requestPermission();
      if (permission !== "granted") {
        throw new Error("Notification permission denied");
      }

      // Register service worker if not already registered
      try {
        await navigator.serviceWorker.ready;
      } catch {
        await registerServiceWorker();
        // Wait for service worker to be ready
        await new Promise((resolve) => setTimeout(resolve, 1000));
      }

      // Ensure Firebase config is sent to service worker
      sendFirebaseConfigToServiceWorker();
      
      // Give service worker a moment to initialize
      await new Promise((resolve) => setTimeout(resolve, 500));

      // Get FCM token
      const vapidKey = process.env.NEXT_PUBLIC_FIREBASE_VAPID_KEY;
      if (!vapidKey) {
        throw new Error("Firebase VAPID key is not configured");
      }

      const token = await getToken(messaging, {
        vapidKey: vapidKey,
      });

      if (!token) {
        throw new Error("Failed to get FCM token");
      }

      // Send token to backend
      await postFetch<{ success: boolean }, { token: string }>("/users/register-push", {
        token: token,
      });

      setFcmToken(token);
      setIsRegistered(true);
      return token;
    } catch (err: any) {
      const errorMessage = err?.message || "Failed to subscribe to push notifications";
      setError(errorMessage);
      console.error("FCM subscription error:", err);
      return null;
    } finally {
      setIsLoading(false);
    }
  }, [requestPermission, registerServiceWorker]);

  /**
   * Unsubscribe from push notifications
   */
  const unsubscribe = useCallback(async (): Promise<boolean> => {
    setIsLoading(true);
    setError(null);

    try {
      // Note: FCM doesn't have a direct unsubscribe method
      // You would typically call a backend endpoint to remove the token
      // For now, we'll just clear the local token
      setFcmToken(null);
      setIsRegistered(false);
      return true;
    } catch (err: any) {
      const errorMessage = err?.message || "Failed to unsubscribe from push notifications";
      setError(errorMessage);
      console.error("FCM unsubscription error:", err);
      return false;
    } finally {
      setIsLoading(false);
    }
  }, []);

  return {
    permission,
    isSupported,
    isRegistered,
    isLoading,
    error,
    fcmToken,
    subscribe,
    unsubscribe,
    requestPermission,
  };
}
