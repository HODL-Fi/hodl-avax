import { initializeApp, getApps, FirebaseApp } from "firebase/app";
import { getMessaging, Messaging } from "firebase/messaging";

// Firebase configuration
const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
  measurementId: process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID,
};

// Validate Firebase config
function isFirebaseConfigValid(): boolean {
  return !!(
    firebaseConfig.apiKey &&
    firebaseConfig.authDomain &&
    firebaseConfig.projectId &&
    firebaseConfig.messagingSenderId &&
    firebaseConfig.appId
  );
}

// Initialize Firebase
let app: FirebaseApp | undefined;
let messaging: Messaging | null = null;
let initError: string | null = null;

if (typeof window !== "undefined") {
  // Check if config is valid
  if (!isFirebaseConfigValid()) {
    const missing = [];
    if (!firebaseConfig.apiKey) missing.push("NEXT_PUBLIC_FIREBASE_API_KEY");
    if (!firebaseConfig.authDomain) missing.push("NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN");
    if (!firebaseConfig.projectId) missing.push("NEXT_PUBLIC_FIREBASE_PROJECT_ID");
    if (!firebaseConfig.messagingSenderId) missing.push("NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID");
    if (!firebaseConfig.appId) missing.push("NEXT_PUBLIC_FIREBASE_APP_ID");
    
    initError = `Missing Firebase environment variables: ${missing.join(", ")}`;
    console.error("[Firebase Config] " + initError);
  } else {
    // Only initialize on client side
    try {
      if (getApps().length === 0) {
        app = initializeApp(firebaseConfig);
        console.log("[Firebase] App initialized successfully");
      } else {
        app = getApps()[0];
        console.log("[Firebase] Using existing app instance");
      }

      // Initialize messaging (only in browser, not in service worker)
      // getMessaging will throw if not supported, so we catch it
      try {
        messaging = getMessaging(app);
        console.log("[Firebase] Messaging initialized successfully");
      } catch (error: any) {
        initError = error?.message || "Firebase Messaging is not supported in this browser";
        console.warn("[Firebase Messaging] " + initError, error);
      }
    } catch (error: any) {
      initError = error?.message || "Firebase initialization failed";
      console.error("[Firebase] Initialization error:", error);
    }
  }
}

export { app, messaging, initError };
