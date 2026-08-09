import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import {
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager
} from 'firebase/firestore';

// These values come from Netlify environment variables (see .env.example).
// Vite only exposes variables prefixed with VITE_ to the browser.
const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID
};

export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);

// This is the key piece that makes Firestore actually work offline:
// it tells Firestore to keep a persistent local cache (IndexedDB) and
// to keep multiple browser tabs in sync against that same cache.
// Once data has been loaded once while online, all reads and writes
// after that work fully offline and sync automatically when the
// connection returns.
export const db = initializeFirestore(app, {
  localCache: persistentLocalCache({
    tabManager: persistentMultipleTabManager()
  })
});

export const appId = import.meta.env.VITE_APP_ID || 'salah-eddine-app-2026';
