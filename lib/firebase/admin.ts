import { initializeApp, getApps, cert, App } from 'firebase-admin/app';
import { getFirestore, Firestore } from 'firebase-admin/firestore';
import { getStorage, Storage } from 'firebase-admin/storage';
import { getAuth, Auth } from 'firebase-admin/auth';

// Initialize Firebase Admin SDK for server-side operations
let adminApp: App;
let adminFirestore: Firestore;
let adminStorage: Storage;
let adminAuth: Auth;

export const getAdminApp = (): App => {
  if (!adminApp) {
    const apps = getApps();
    
    if (apps.length > 0) {
      adminApp = apps[0];
    } else {
      // For Firebase App Hosting, the admin SDK auto-configures
      // For local dev, use service account (optional) or default credentials
      if (process.env.FIREBASE_SERVICE_ACCOUNT_KEY) {
        adminApp = initializeApp({
          credential: cert(JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_KEY)),
          storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
        });
      } else {
        // Auto-configure for App Hosting or use default project
        adminApp = initializeApp({
          projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
          storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
        });
      }
    }
  }
  return adminApp;
};

export const getAdminFirestore = (): Firestore => {
  if (!adminFirestore) {
    adminFirestore = getFirestore(getAdminApp());
  }
  return adminFirestore;
};

export const getAdminStorage = (): Storage => {
  if (!adminStorage) {
    adminStorage = getStorage(getAdminApp());
  }
  return adminStorage;
};

export const getAdminAuth = (): Auth => {
  if (!adminAuth) {
    adminAuth = getAuth(getAdminApp());
  }
  return adminAuth;
};
