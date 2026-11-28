const env = import.meta.env;

/** True once extension/.env.local has a Firebase web config. Without it, FISHY runs fully offline. */
export const FIREBASE_READY = Boolean(env.VITE_FIREBASE_API_KEY && env.VITE_FIREBASE_PROJECT_ID && env.VITE_FIREBASE_APP_ID);

/** False when the panel is opened as a plain web page (design preview), where chrome.* APIs do not exist. */
export const IN_EXTENSION = typeof chrome !== 'undefined' && !!chrome.runtime?.id;

/**
 * The Firestore database FISHY keeps its data in. A named one, not "(default)", so FISHY can
 * share a Google Cloud project with another app without touching that app's rules or data.
 * Must match "database" in firebase.json and DATABASE_ID in scripts/seed.ts.
 */
export const DATABASE = 'fishy';

/** Cloud Functions region; must match functions/src/index.ts. */
export const REGION = 'asia-southeast2';

