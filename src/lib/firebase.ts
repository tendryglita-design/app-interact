import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getFirestore, doc, getDocFromServer } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
// Using the database ID from config is critical for connectivity
export const db = getFirestore(app, (firebaseConfig as any).firestoreDatabaseId);
export const auth = getAuth(app);

// Validation helper to test connectivity as recommended in instructions
export async function testFirestoreConnection() {
  try {
    console.log("Checking Firestore connectivity...");
    // Attempting a server-side get to force connection check.
    // Document existence doesn't matter, connection does.
    const snap = await getDocFromServer(doc(db, 'drugs', 'connection_ping'));
    console.log(`Firestore connection check: status=${snap.exists ? 'exists' : 'not_found'}`);
    return true;
  } catch (error) {
    console.error("Firestore connection reached catch block. Details:", error);
    if (error instanceof Error) {
      if (error.message.includes('permission-denied')) {
        console.error("Permission denied during connection check. Rules might be blocking read on 'drugs/connection_ping'.");
        return true; // Technically connected but blocked
      }
      if (error.message.includes('offline')) {
        console.error("Client is offline according to Firebase.");
      }
    }
    return false;
  }
}
