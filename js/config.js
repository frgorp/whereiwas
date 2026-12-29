/**
 * Where I Was — Site configuration & Google Maps key resolution.
 *
 * Precedence for API key & Map ID:
 *   1. URL query parameter (?key=... / ?mapId=...)
 *   2. Browser localStorage (saved via Settings modal)
 *   3. Hardcoded APP_CONFIG defaults below (recommended for GitHub Pages with
 *      HTTP referrer restrictions enabled in Google Cloud Console)
 */

const STORAGE_KEYS = {
  apiKey: "whereiwas.googleMapsApiKey",
  mapId: "whereiwas.googleMapsMapId",
};

export const APP_CONFIG = {
  siteTitle: "Where I Was",
  siteSubtitle: "Shared travel atlas for friends & family",
  googleMapsApiKey: "",
  googleMapsMapId: "",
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
