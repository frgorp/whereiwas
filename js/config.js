/**
 * Where I Was — Site configuration & credential/endpoint resolution.
 *
 * Precedence:
 *   - Google Maps API Key / Map ID: URL ?key= / ?mapId= -> localStorage -> APP_CONFIG
 *   - Google Photos Picker Client ID: URL ?photosClientId= -> localStorage["wiw_photos_client_id"] -> APP_CONFIG.googlePhotosClientId
 *   - Firebase Web Config: localStorage["wiw_firebase_config"] merged over APP_CONFIG.firebase
 *
 * Note: All browser config fields here are public client identifiers (never secrets).
 * Security is enforced by GCP HTTP-referrer / OAuth origin restrictions and `firestore.rules`.
 */

const STORAGE_KEYS = {
  apiKey: "whereiwas.googleMapsApiKey",
  mapId: "whereiwas.googleMapsMapId",
  photosClientId: "wiw_photos_client_id",
  firebaseConfig: "wiw_firebase_config",
};

const FIREBASE_KEYS = ["apiKey", "authDomain", "projectId", "appId"];

export const APP_CONFIG = {
  siteTitle: "Where I Was",
  siteSubtitle: "Shared travel atlas for friends & family",
  googleMapsApiKey: "",
  googleMapsMapId: "",
  googlePhotosClientId: "",
  firebase: {
    apiKey: "",
    authDomain: "",
    projectId: "",
    appId: "",
  },
  defaultCenter: { lat: 24, lng: 12 },
  defaultZoom: 2.5,
  dataUrl: "data/pins.json",
};

function readStorage(key) {
  try {
    if (typeof window === "undefined" || !window.localStorage) {
      return "";
    }
    return (window.localStorage.getItem(key) || "").trim();
  } catch {
    return "";
  }
}

function writeStorage(key, value) {
  const normalized = String(value ?? "").trim();
  try {
    if (typeof window === "undefined" || !window.localStorage) {
      return normalized;
    }
    if (normalized) {
      window.localStorage.setItem(key, normalized);
    } else {
      window.localStorage.removeItem(key);
    }
  } catch {
    // Ignore storage quota / privacy mode errors gracefully.
  }
  return normalized;
}

function readQueryParam(name) {
  try {
    if (typeof window === "undefined" || !window.location) {
      return "";
    }
    const params = new URLSearchParams(window.location.search);
    return (params.get(name) || "").trim();
  } catch {
    return "";
  }
}

function normalizeFirebaseConfig(raw) {
  const source = raw && typeof raw === "object" ? raw : {};
  const result = {};
  for (const key of FIREBASE_KEYS) {
    result[key] = typeof source[key] === "string"
      ? source[key].trim()
      : source[key] == null
        ? ""
        : String(source[key]).trim();
  }
  return result;
}

export function getStoredApiKey() {
  return readStorage(STORAGE_KEYS.apiKey);
}

export function setStoredApiKey(key) {
  return writeStorage(STORAGE_KEYS.apiKey, key);
}

export function getStoredMapId() {
  return readStorage(STORAGE_KEYS.mapId);
}

export function setStoredMapId(mapId) {
  return writeStorage(STORAGE_KEYS.mapId, mapId);
}

export function getEffectiveApiKey() {
  const fromQuery = readQueryParam("key");
  if (fromQuery) return fromQuery;

  const fromStorage = getStoredApiKey();
  if (fromStorage) return fromStorage;

  return String(APP_CONFIG.googleMapsApiKey || "").trim();
}

export function getEffectiveMapId() {
  const fromQuery = readQueryParam("mapId");
  if (fromQuery) return fromQuery;

  const fromStorage = getStoredMapId();
  if (fromStorage) return fromStorage;

  return String(APP_CONFIG.googleMapsMapId || "").trim();
}

export function getStoredPhotosClientId() {
  return readStorage(STORAGE_KEYS.photosClientId);
}

export function setStoredPhotosClientId(id) {
  return writeStorage(STORAGE_KEYS.photosClientId, id);
}

export function getEffectivePhotosClientId() {
  const fromQuery = readQueryParam("photosClientId");
  if (fromQuery) return fromQuery;

  const fromStorage = getStoredPhotosClientId();
  if (fromStorage) return fromStorage;

  return String(APP_CONFIG.googlePhotosClientId || "").trim();
}

export function getStoredFirebaseConfig() {
  const raw = readStorage(STORAGE_KEYS.firebaseConfig);
  if (!raw) {
    return normalizeFirebaseConfig(null);
  }
  try {
    const parsed = JSON.parse(raw);
    return normalizeFirebaseConfig(parsed);
  } catch {
    return normalizeFirebaseConfig(null);
  }
}

export function setStoredFirebaseConfig(cfg) {
  const normalized = normalizeFirebaseConfig(cfg);
  const hasAny = FIREBASE_KEYS.some((key) => Boolean(normalized[key]));
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      if (hasAny) {
        window.localStorage.setItem(STORAGE_KEYS.firebaseConfig, JSON.stringify(normalized));
      } else {
        window.localStorage.removeItem(STORAGE_KEYS.firebaseConfig);
      }
    }
  } catch {
    // Ignore storage quota / privacy mode errors gracefully.
  }
  return normalized;
}

export function getEffectiveFirebaseConfig() {
  const defaults = normalizeFirebaseConfig(APP_CONFIG.firebase);
  const stored = getStoredFirebaseConfig();
  const merged = {};
  for (const key of FIREBASE_KEYS) {
    merged[key] = stored[key] || defaults[key] || "";
  }
  return merged;
}

export function isFirebaseConfigured(cfg = getEffectiveFirebaseConfig()) {
  if (!cfg || typeof cfg !== "object") return false;
  return Boolean(
    String(cfg.apiKey || "").trim() &&
      String(cfg.authDomain || "").trim() &&
      String(cfg.projectId || "").trim()
  );
}
