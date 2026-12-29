/**
 * Where I Was — Privacy-Minimal Firebase Cloud Sync Store
 *
 * Lazy-loads Firebase v11 browser ES modules ONLY when initialized with a valid
 * Firebase config (or uses injected `callbacks.sdkLoader` / `window.__WIW_FIREBASE_SDK__`
 * for offline automated testing).
 *
 * Strict Zero-PII guarantees:
 *  - Auth state exposed to the UI is strictly `{ signedIn, isEmailVerified }` — never
 *    exposes, stores, logs, or renders email, uid, displayName, or photoURL.
 *  - All Firestore writes run through `sanitizePinForStorage()` / `sanitizeTripForStorage()`
 *    from `./data.js` before hitting the wire.
 *  - Maps `permission-denied` to a friendly non-leaking message.
 */

import {
  normalizeDataset,
  sanitizePinForStorage,
  sanitizeTripForStorage,
} from "./data.js";

const FIREBASE_SDK_VERSION = "11.6.0";
const FIREBASE_CDN_BASE = `https://www.gstatic.com/firebasejs/${FIREBASE_SDK_VERSION}`;
const MAX_BATCH_OPS = 400;

let appInstanceCounter = 0;

function todayIsoDate() {
  return new Date().toISOString().slice(0, 10);
}

function scrubEmailFromText(text) {
  return String(text || "").replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, "[redacted]");
}

function mapFirebaseError(err) {
  const rawCode = String(err?.code || "").trim().toLowerCase();
  const rawMessage = String(err?.message || "");

  if (rawCode === "permission-denied" || /permission[_-]?denied/i.test(rawMessage)) {
    const out = new Error("Sign in with an allowlisted Google account to edit this atlas.");
    out.code = "permission-denied";
    return out;
  }

  if (rawCode === "unauthenticated") {
    const out = new Error("Please sign in with Google to save changes.");
    out.code = "unauthenticated";
    return out;
  }

  if (rawCode === "auth/popup-blocked") {
    const out = new Error(
      "Google Sign-In popup was blocked by your browser — allow popups for this site and try again."
    );
    out.code = rawCode;
    return out;
  }

  if (rawCode === "auth/popup-closed-by-user" || rawCode === "auth/cancelled-popup-request") {
    const out = new Error("Sign-in was cancelled.");
    out.code = rawCode;
    return out;
  }

  if (rawCode === "auth/unauthorized-domain") {
    const out = new Error(
      "This domain is not authorized in Firebase Auth — add your site origin under Firebase Console → Authentication → Settings → Authorized domains."
    );
    out.code = rawCode;
    return out;
  }

  const out = new Error(scrubEmailFromText(rawMessage) || "Cloud sync request failed.");
  if (rawCode) out.code = rawCode;
  return out;
}

function normalizeSdkShape(rawSdk) {
  if (!rawSdk || typeof rawSdk !== "object") {
    throw new Error("Invalid Firebase SDK object.");
  }
  if (rawSdk.appMod && rawSdk.authMod && rawSdk.firestoreMod) {
    return rawSdk;
  }
  // Support both nested { app, auth, firestore } and flat SDK mocks
  const appMod = rawSdk.app || rawSdk;
  const authMod = rawSdk.auth || rawSdk;
  const firestoreMod = rawSdk.firestore || rawSdk;
  return { appMod, authMod, firestoreMod };
}

async function defaultLoadFirebaseSdk() {
  if (typeof window !== "undefined" && window.__WIW_FIREBASE_SDK__) {
    return normalizeSdkShape(window.__WIW_FIREBASE_SDK__);
  }
  const [appMod, authMod, firestoreMod] = await Promise.all([
    import(`${FIREBASE_CDN_BASE}/firebase-app.js`),
    import(`${FIREBASE_CDN_BASE}/firebase-auth.js`),
    import(`${FIREBASE_CDN_BASE}/firebase-firestore.js`),
  ]);
  return { appMod, authMod, firestoreMod };
}

function readSnapshotDocs(snapshot) {
  const docs = [];
  if (!snapshot) return docs;

  if (Array.isArray(snapshot.docs)) {
    for (const item of snapshot.docs) {
      const data = typeof item?.data === "function" ? item.data() : item;
      if (data && typeof data === "object") {
        docs.push({ id: item?.id ?? data.id, ...data });
      }
    }
    return docs;
  }

  if (typeof snapshot.forEach === "function") {
    snapshot.forEach((item) => {
      const data = typeof item?.data === "function" ? item.data() : item;
      if (data && typeof data === "object") {
        docs.push({ id: item?.id ?? data.id, ...data });
      }
    });
  }

  return docs;
}

function sanitizeFirebaseConfig(cfg) {
  const source = cfg && typeof cfg === "object" ? cfg : {};
  return {
    apiKey: String(source.apiKey || "").trim(),
    authDomain: String(source.authDomain || "").trim(),
    projectId: String(source.projectId || "").trim(),
    appId: String(source.appId || "").trim(),
  };
}

/**
 * Create a Firestore + Google Auth Cloud Sync store.
 *
 * @param {{ apiKey: string, authDomain: string, projectId: string, appId?: string }} firebaseConfig
 * @param {{
 *   onDatasetChange?: (dataset: object) => void,
 *   onAuthChange?: (authState: { signedIn: boolean, isEmailVerified: boolean }) => void,
 *   onError?: (error: Error) => void,
 *   sdkLoader?: () => Promise<object>
 * }} [callbacks]
 */
export function createFirebaseStore(firebaseConfig, callbacks = {}) {
  const config = sanitizeFirebaseConfig(firebaseConfig);
  const onDatasetChange =
    typeof callbacks.onDatasetChange === "function" ? callbacks.onDatasetChange : null;
  const onAuthChange =
    typeof callbacks.onAuthChange === "function" ? callbacks.onAuthChange : null;
  const onError = typeof callbacks.onError === "function" ? callbacks.onError : null;
  const sdkLoader =
    typeof callbacks.sdkLoader === "function" ? callbacks.sdkLoader : defaultLoadFirebaseSdk;

  let sdk = null;
  let firebaseApp = null;
  let auth = null;
  let db = null;
  let initialized = false;
  let destroyed = false;

  let unsubAuth = null;
  let unsubTrips = null;
  let unsubPins = null;

  let latestTrips = [];
  let latestPins = [];
  let authState = { signedIn: false, isEmailVerified: false };

  function emitAuth(user) {
    if (destroyed) return;
    // STRICT ZERO-PII: only boolean flags leave the auth boundary
    authState = {
      signedIn: Boolean(user),
      isEmailVerified: Boolean(user?.emailVerified),
    };
    if (onAuthChange) {
      try {
        onAuthChange({ ...authState });
      } catch (err) {
        console.error("[firebase-store] onAuthChange callback threw:", err);
      }
    }
  }

  function emitDataset() {
    if (destroyed || !onDatasetChange) return;
    const dataset = normalizeDataset({
      version: 1,
      updatedAt: todayIsoDate(),
      trips: latestTrips,
      pins: latestPins,
    });
    try {
      onDatasetChange(dataset);
    } catch (err) {
      console.error("[firebase-store] onDatasetChange callback threw:", err);
    }
  }

  function reportError(err) {
    if (destroyed) return;
    const mapped = mapFirebaseError(err);
    if (onError) {
      try {
        onError(mapped);
      } catch {
        // Ignore handler error
      }
    }
    return mapped;
  }

  function ensureReady() {
    if (destroyed) {
      throw new Error("Cloud sync store has been disconnected.");
    }
    if (!initialized || !db || !sdk) {
      throw new Error("Cloud sync store is not initialized yet.");
    }
  }

  async function init() {
    if (destroyed) return;
    if (initialized) return;

    if (!config.apiKey || !config.authDomain || !config.projectId) {
      throw new Error("Firebase configuration requires apiKey, authDomain, and projectId.");
    }

    const loaded = await sdkLoader();
    if (destroyed) return;
    sdk = normalizeSdkShape(loaded);

    const { appMod, authMod, firestoreMod } = sdk;
    const appName = `wiw-atlas-${++appInstanceCounter}`;
    firebaseApp = appMod.initializeApp(config, appName);
    auth = authMod.getAuth(firebaseApp);
    db = firestoreMod.getFirestore(firebaseApp);
    initialized = true;

    if (typeof authMod.onAuthStateChanged === "function") {
      unsubAuth = authMod.onAuthStateChanged(
        auth,
        (user) => {
          emitAuth(user);
        },
        (err) => {
          reportError(err);
        }
      );
    } else {
      emitAuth(auth?.currentUser || null);
    }

    const tripsCol = firestoreMod.collection(db, "trips");
    const pinsCol = firestoreMod.collection(db, "pins");

    unsubTrips = firestoreMod.onSnapshot(
      tripsCol,
      (snapshot) => {
        if (destroyed) return;
        latestTrips = readSnapshotDocs(snapshot);
        emitDataset();
      },
      (err) => {
        reportError(err);
      }
    );

    unsubPins = firestoreMod.onSnapshot(
      pinsCol,
      (snapshot) => {
        if (destroyed) return;
        latestPins = readSnapshotDocs(snapshot);
        emitDataset();
      },
      (err) => {
        reportError(err);
      }
    );
  }

  async function signInWithGoogle() {
    ensureReady();
    const { authMod } = sdk;
    try {
      const provider = new authMod.GoogleAuthProvider();
      provider.setCustomParameters?.({ prompt: "select_account" });
      const result = await authMod.signInWithPopup(auth, provider);
      emitAuth(result?.user || auth?.currentUser || null);
      return getAuthState();
    } catch (err) {
      throw mapFirebaseError(err);
    }
  }

  async function signOut() {
    ensureReady();
    const { authMod } = sdk;
    try {
      await authMod.signOut(auth);
      emitAuth(null);
      return getAuthState();
    } catch (err) {
      throw mapFirebaseError(err);
    }
  }

  async function savePin(pin) {
    ensureReady();
    const { firestoreMod } = sdk;
    const clean = sanitizePinForStorage({
      ...pin,
      updatedAt: todayIsoDate(),
    });
    if (!clean.id) {
      throw new Error("Pin must have a valid id before saving to Cloud Sync.");
    }
    try {
      const ref = firestoreMod.doc(db, "pins", clean.id);
      await firestoreMod.setDoc(ref, clean);
      return clean;
    } catch (err) {
      throw mapFirebaseError(err);
    }
  }

  async function deletePin(pinId) {
    ensureReady();
    const id = String(pinId || "").trim();
    if (!id) throw new Error("Pin id is required for deletion.");
    const { firestoreMod } = sdk;
    try {
      const ref = firestoreMod.doc(db, "pins", id);
      await firestoreMod.deleteDoc(ref);
    } catch (err) {
      throw mapFirebaseError(err);
    }
  }

  async function saveTrip(trip) {
    ensureReady();
    const { firestoreMod } = sdk;
    const clean = sanitizeTripForStorage(trip);
    if (!clean.id) {
      throw new Error("Trip must have a valid id before saving to Cloud Sync.");
    }
    try {
      const ref = firestoreMod.doc(db, "trips", clean.id);
      await firestoreMod.setDoc(ref, clean);
      return clean;
    } catch (err) {
      throw mapFirebaseError(err);
    }
  }

  async function deleteTrip(tripId) {
    ensureReady();
    const id = String(tripId || "").trim();
    if (!id) throw new Error("Trip id is required for deletion.");
    const { firestoreMod } = sdk;
    try {
      const ref = firestoreMod.doc(db, "trips", id);
      await firestoreMod.deleteDoc(ref);
    } catch (err) {
      throw mapFirebaseError(err);
    }
  }

  async function importDataset(dataset) {
    ensureReady();
    const { firestoreMod } = sdk;
    const normalized = normalizeDataset(dataset);
    const updatedAt = todayIsoDate();

    const ops = [];
    for (const trip of normalized.trips) {
      const cleanTrip = sanitizeTripForStorage(trip);
      if (cleanTrip.id) {
        ops.push({ collection: "trips", id: cleanTrip.id, data: cleanTrip });
      }
    }
    for (const pin of normalized.pins) {
      const cleanPin = sanitizePinForStorage({ ...pin, updatedAt });
      if (cleanPin.id) {
        ops.push({ collection: "pins", id: cleanPin.id, data: cleanPin });
      }
    }

    try {
      if (typeof firestoreMod.writeBatch === "function") {
        for (let i = 0; i < ops.length; i += MAX_BATCH_OPS) {
          const chunk = ops.slice(i, i + MAX_BATCH_OPS);
          const batch = firestoreMod.writeBatch(db);
          for (const op of chunk) {
            batch.set(firestoreMod.doc(db, op.collection, op.id), op.data);
          }
          await batch.commit();
        }
      } else {
        for (const op of ops) {
          await firestoreMod.setDoc(firestoreMod.doc(db, op.collection, op.id), op.data);
        }
      }

      return {
        tripCount: normalized.trips.length,
        pinCount: normalized.pins.length,
      };
    } catch (err) {
      throw mapFirebaseError(err);
    }
  }

  function getAuthState() {
    return {
      signedIn: authState.signedIn,
      isEmailVerified: authState.isEmailVerified,
    };
  }

  function destroy() {
    if (destroyed) return;
    destroyed = true;
    initialized = false;

    for (const unsub of [unsubAuth, unsubTrips, unsubPins]) {
      if (typeof unsub === "function") {
        try {
          unsub();
        } catch {
          // Ignore unsubscribe errors
        }
      }
    }
    unsubAuth = null;
    unsubTrips = null;
    unsubPins = null;

    if (firebaseApp && typeof sdk?.appMod?.deleteApp === "function") {
      try {
        Promise.resolve(sdk.appMod.deleteApp(firebaseApp)).catch(() => {});
      } catch {
        // Ignore app deletion errors
      }
    }
    firebaseApp = null;
    auth = null;
    db = null;
    latestTrips = [];
    latestPins = [];
    authState = { signedIn: false, isEmailVerified: false };
  }

  return {
    init,
    signInWithGoogle,
    signOut,
    savePin,
    deletePin,
    saveTrip,
    deleteTrip,
    importDataset,
    getAuthState,
    destroy,
  };
}
