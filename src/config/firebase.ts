import { cert, getApps, initializeApp, ServiceAccount } from 'firebase-admin/app';
import { getMessaging, Messaging } from 'firebase-admin/messaging';

let initialized = false;
let available = false;

/**
 * Initializes Firebase Admin SDK lazily (Vercel serverless safe).
 * Supports either:
 *  - FIREBASE_SERVICE_ACCOUNT_JSON (full JSON stringified service account key), OR
 *  - FIREBASE_PROJECT_ID + FIREBASE_CLIENT_EMAIL + FIREBASE_PRIVATE_KEY
 */
export function getFirebaseMessaging(): Messaging | null {
  if (!initialized) {
    initialized = true;
    try {
      if (getApps().length > 0) {
        available = true;
        return getMessaging();
      }

      const jsonRaw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
      if (jsonRaw && jsonRaw.trim().startsWith('{')) {
        const serviceAccount = JSON.parse(jsonRaw) as ServiceAccount;
        initializeApp({
          credential: cert(serviceAccount),
        });
        available = true;
      } else if (
        process.env.FIREBASE_PROJECT_ID &&
        process.env.FIREBASE_CLIENT_EMAIL &&
        process.env.FIREBASE_PRIVATE_KEY
      ) {
        initializeApp({
          credential: cert({
            projectId: process.env.FIREBASE_PROJECT_ID,
            clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
            privateKey: process.env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, '\n'),
          }),
        });
        available = true;
      } else {
        console.warn('[FCM] Firebase credentials not configured yet — remote push skipped.');
        available = false;
      }
    } catch (err) {
      console.error('[FCM] Failed to initialize Firebase Admin:', err);
      available = false;
    }
  }

  return available ? getMessaging() : null;
}

export function isFcmConfigured(): boolean {
  getFirebaseMessaging();
  return available;
}
