import { initializeApp, getApps, cert, App } from 'firebase-admin/app';
import { getFirestore, Firestore } from 'firebase-admin/firestore';

// Initialize Firebase Admin SDK for server-side operations
let adminApp: App;
let adminFirestore: Firestore;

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
        });
      } else {
        // Auto-configure for App Hosting or use default project
        adminApp = initializeApp({
          projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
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
