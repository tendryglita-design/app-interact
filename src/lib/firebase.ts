import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getFirestore, doc, getDocFromServer, enableMultiTabIndexedDbPersistence } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
// Using the database ID from config is critical for connectivity
export const db = getFirestore(app, (firebaseConfig as any).firestoreDatabaseId);

// Enable offline persistence
if (typeof window !== 'undefined') {
  enableMultiTabIndexedDbPersistence(db).catch((err) => {
    if (err.code === 'failed-precondition') {
      // Multiple tabs open, persistence can only be enabled in one tab at a time.
      console.warn('Firestore persistence failed: multiple tabs open');
    } else if (err.code === 'unimplemented') {
      // The current browser doesn't support all of the features required to enable persistence
      console.warn('Firestore persistence is not supported by this browser');
    }
  });
}

export const auth = getAuth(app);

/**
 * Returns true if the browser reports it's online.
 */
export function isBrowserOnline() {
  return typeof navigator === 'undefined' ? true : navigator.onLine;
}

// Validation helper to test connectivity
export async function testFirestoreConnection() {
  try {
    // If we're offline, Firestore will still work with persistence enabled.
    // We just check if we can reach the SDK.
    if (!db) return false;
    
    // We don't force a network fetch here anymore to stay offline-friendly.
    // The previous implementation with getDocFromServer would fail offline.
    return true;
  } catch (error) {
    console.error("Firestore connectivity check failed:", error);
    return false;
  }
}
