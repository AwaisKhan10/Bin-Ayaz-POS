/** Firebase web config is public (secured by Auth + Firestore rules). Env vars override defaults. */
const FIREBASE_DEFAULTS = {
  apiKey: "AIzaSyCsyqkxPNRMSnL6rDUHMZKr1G09yrQoeII",
  authDomain: "bin-ayaz.firebaseapp.com",
  projectId: "bin-ayaz",
  storageBucket: "bin-ayaz.firebasestorage.app",
  messagingSenderId: "699811239626",
  appId: "1:699811239626:web:f383caf3b7ec7b441b8633",
  measurementId: "G-P60LSMWYK7",
};

export const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY || FIREBASE_DEFAULTS.apiKey,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN || FIREBASE_DEFAULTS.authDomain,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID || FIREBASE_DEFAULTS.projectId,
  storageBucket:
    process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET || FIREBASE_DEFAULTS.storageBucket,
  messagingSenderId:
    process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID || FIREBASE_DEFAULTS.messagingSenderId,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID || FIREBASE_DEFAULTS.appId,
  measurementId: process.env.NEXT_PUBLIC_FIREBASE_MEASUREMENT_ID || FIREBASE_DEFAULTS.measurementId,
};

export function isFirebaseConfigured() {
  return Boolean(
    firebaseConfig.apiKey &&
      firebaseConfig.authDomain &&
      firebaseConfig.projectId &&
      firebaseConfig.appId
  );
}
