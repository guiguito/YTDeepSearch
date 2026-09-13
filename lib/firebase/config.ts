import { initializeApp, getApps, FirebaseApp } from 'firebase/app';
import { getAuth, Auth } from 'firebase/auth';
import { initializeFirestore, Firestore, connectFirestoreEmulator } from 'firebase/firestore';

// Firebase configuration
// When deployed to Firebase App Hosting, this will be auto-populated
// For local development, use environment variables
const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};

// Initialize Firebase (singleton pattern)
let firebaseApp: FirebaseApp;
let auth: Auth;
let firestore: Firestore;

export const getFirebaseApp = (): FirebaseApp => {
  if (!firebaseApp) {
    // Check if Firebase is already initialized
    const apps = getApps();
    if (apps.length > 0) {
      firebaseApp = apps[0];
    } else {
      // For App Hosting, use no-argument constructor for auto-config
      // For local dev, use manual config
      if (process.env.NEXT_PUBLIC_FIREBASE_APP_HOSTING === 'true') {
        firebaseApp = initializeApp();
      } else {
        firebaseApp = initializeApp(firebaseConfig);
      }
    }
  }
  return firebaseApp;
};

export const getFirebaseAuth = (): Auth => {
  if (!auth) {
    auth = getAuth(getFirebaseApp());
  }
  return auth;
};

export const getFirebaseFirestore = (): Firestore => {
  if (!firestore) {
    // ignoreUndefinedProperties: optional fields are pervasive here (a manually
    // added video has no selectionReason, unsaved content has no projectId) and
    // Firestore rejects undefined by default. Dropping them beats making every
    // write site strip its own keys.
    firestore = initializeFirestore(getFirebaseApp(), { ignoreUndefinedProperties: true });
    
    // Connect to emulator if running locally and emulator is available
    if (typeof window === 'undefined' && process.env.FIRESTORE_EMULATOR_HOST) {
      const [host, port] = process.env.FIRESTORE_EMULATOR_HOST.split(':');
      connectFirestoreEmulator(firestore, host, parseInt(port));
    }
  }
  return firestore;
};

