import { initializeApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import { getFirestore, doc, getDocFromServer, enableMultiTabIndexedDbPersistence } from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
export const googleProvider = new GoogleAuthProvider();

// Enable offline persistence
enableMultiTabIndexedDbPersistence(db).catch(() => {
  // Silent catch to prevent console warnings in the environment
});

// Connection test as per guidelines
async function testConnection() {
  try {
    // We only perform this check when we have a network connection to verify configuration
    if (navigator.onLine) {
      await getDocFromServer(doc(db, 'test', 'connection'));
    }
  } catch (error) {
    // Graceful error handling
    console.debug("Firebase connection test skipped or failed:", error);
  }
}
testConnection();
