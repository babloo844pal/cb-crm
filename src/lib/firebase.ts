import { initializeApp, getApps, getApp, type FirebaseApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut as firebaseSignOut,
  type Auth,
} from 'firebase/auth';

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY || '',
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN || '',
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || '',
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET || '',
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID || '',
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID || '',
};

export function isFirebaseClientConfigured(): boolean {
  return Boolean(
    firebaseConfig.apiKey &&
      firebaseConfig.authDomain &&
      firebaseConfig.projectId &&
      firebaseConfig.appId
  );
}

let cachedApp: FirebaseApp | null = null;
let cachedAuth: Auth | null = null;

function getClientAuth(): Auth {
  if (!isFirebaseClientConfigured()) {
    throw new Error(
      'Firebase Google Login is not configured. Set NEXT_PUBLIC_FIREBASE_* variables in .env.local.'
    );
  }
  if (!cachedApp) {
    cachedApp = !getApps().length ? initializeApp(firebaseConfig) : getApp();
  }
  if (!cachedAuth) {
    cachedAuth = getAuth(cachedApp);
  }
  return cachedAuth;
}

/**
 * Authenticates via Firebase Google popup and returns a fresh Firebase ID Token
 * to be verified server-side and exchanged for an HttpOnly session cookie.
 */
export async function signInWithGoogleForIdToken(): Promise<string> {
  const auth = getClientAuth();
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });

  const result = await signInWithPopup(auth, provider);
  const idToken = await result.user.getIdToken(true);
  // Immediately sign out client SDK persistence after exchanging for server HttpOnly cookie
  await firebaseSignOut(auth).catch(() => {});
  return idToken;
}

export async function logoutFirebase(): Promise<void> {
  if (!isFirebaseClientConfigured()) return;
  try {
    const auth = getClientAuth();
    await firebaseSignOut(auth);
  } catch {
    // Ignore client sign-out error; server session cookie revocation is authoritative
  }
}
