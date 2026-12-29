/**
 * Where I Was — Map-Provider-Agnostic Map Engine
 *
 * Supports:
 *  - Google Maps JavaScript API (with custom OverlayView HTML markers, Ghibli watercolor
 *    roadmap styling, plus optional AdvancedMarkerElement when a Cloud Map ID is configured)
 *  - Interactive Demo Map fallback using Leaflet + keyless Esri basemaps (World Street,
 *    World Imagery, Reference Labels, World Topo) loaded lazily from CDN (with a lightweight
 *    built-in fallback if offline)
 *  - Graceful fallback on missing API key, script load failure/timeout, or window.gm_authFailure
 *  - Fast Web-Mercator screen-space clustering + automatic spiderfy for coincident pins
 *  - Pick-location mode with crosshair cursor, temporary marker, and Escape cancellation
 *
 * Pure ES module, zero build step, zero internal dependencies.
 */

const DEFAULT_CENTER = Object.freeze({ lat: 24, lng: 12 });
const DEFAULT_ZOOM = 2.5;
const DEFAULT_ACCENT = "#D46A4C";
const DEFAULT_STYLE = "roadmap";

/**
 * Hand-painted Studio Ghibli–inspired watercolor palette for Google Maps roadmap mode.
 * Applied only when mapTypeId === "roadmap" and no custom Cloud Map ID is active.
 */
const GHIBLI_WATERCOLOR_MAP_STYLES = Object.freeze([
  {
    elementType: "geometry",
    stylers: [{ color: "#F5EEDB" }],
  },
  {
    elementType: "labels.text.fill",
    stylers: [{ color: "#2C433B" }],
  },
  {
    elementType: "labels.text.stroke",
    stylers: [{ color: "#FBF6EB" }, { weight: 2.5 }],
  },
  {
    featureType: "water",
    elementType: "geometry",
    stylers: [{ color: "#A5D3E6" }],
  },
  {
    featureType: "water",
    elementType: "labels.text.fill",
    stylers: [{ color: "#386375" }],
  },
  {
    featureType: "water",
    elementType: "labels.text.stroke",
    stylers: [{ color: "#EAF5FA" }, { weight: 2 }],
  },
  {
    featureType: "landscape.natural",
    elementType: "geometry",
    stylers: [{ color: "#F3ECD7" }],
  },
  {
    featureType: "landscape.natural.terrain",
    elementType: "geometry",
    stylers: [{ color: "#E2E6C5" }],
  },
  {
    featureType: "landscape.man_made",
    elementType: "geometry",
    stylers: [{ color: "#EFE6D0" }],
  },
  {
    featureType: "poi",
    elementType: "labels.icon",
    stylers: [{ visibility: "off" }],
  },
  {
    featureType: "poi.business",
    stylers: [{ visibility: "off" }],
  },
  {
    featureType: "poi.park",
    elementType: "geometry",
    stylers: [{ color: "#B7D5A3" }],
  },
  {
    featureType: "poi.park",
    elementType: "labels.text.fill",
    stylers: [{ color: "#35583D" }],
  },
  {
    featureType: "road.highway",
    elementType: "geometry.fill",
    stylers: [{ color: "#E8C784" }],
  },
  {
    featureType: "road.highway",
    elementType: "geometry.stroke",
    stylers: [{ color: "#D2AC62" }],
  },
  {
    featureType: "road.arterial",
    elementType: "geometry.fill",
    stylers: [{ color: "#E8C784" }],
  },
  {
    featureType: "road.arterial",
    elementType: "geometry.stroke",
    stylers: [{ color: "#DEC189" }],
  },
  {
    featureType: "road.local",
    elementType: "geometry.fill",
    stylers: [{ color: "#FFFBF0" }],
  },
  {
    featureType: "road.local",
    elementType: "geometry.stroke",
    stylers: [{ color: "#E8DFC8" }],
  },
  {
    featureType: "road",
    elementType: "labels.icon",
    stylers: [{ visibility: "off" }],
  },
  {
    featureType: "transit.line",
    elementType: "geometry",
    stylers: [{ color: "#C8BFA9" }],
  },
  {
    featureType: "transit.station",
    elementType: "labels.icon",
    stylers: [{ saturation: -45 }, { lightness: 10 }],
  },
  {
    featureType: "administrative.country",
    elementType: "geometry.stroke",
    stylers: [{ color: "#7E978B" }, { weight: 1.1 }],
  },
  {
    featureType: "administrative.province",
    elementType: "geometry.stroke",
    stylers: [{ color: "#A7B8AE" }, { weight: 0.7 }],
  },
  {
    featureType: "administrative.locality",
    elementType: "labels.text.fill",
    stylers: [{ color: "#22342E" }],
  },
]);

const MAX_FIT_ZOOM = 13;
const CLUSTER_DISABLE_ZOOM = 14;
const CLUSTER_RADIUS_PX = 52;
const COINCIDENT_PX_THRESHOLD = 22;
const COINCIDENT_DEG_THRESHOLD = 0.0005;
const TILE_SIZE = 256;

const GMAPS_LOAD_TIMEOUT_MS = 12000;
const LEAFLET_LOAD_TIMEOUT_MS = 12000;

const VALID_STYLES = new Set(["roadmap", "satellite", "hybrid", "terrain"]);

const LEAFLET_CDN_SOURCES = [
  {
    css: "https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.css",
    js: "https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.js",
  },
  {
    css: "https://unpkg.com/leaflet@1.9.4/dist/leaflet.css",
    js: "https://unpkg.com/leaflet@1.9.4/dist/leaflet.js",
  },
];

// Clean inline SVG icons (no external icon font dependency)
const SVG_LOCK =
  '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>';

const SVG_FILM =
  '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="4" width="20" height="16" rx="2.5"/><path d="m10 9 5 3-5 3V9Z" fill="currentColor" stroke="none"/></svg>';

const SVG_ALBUM =
  '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="8.5" cy="10" r="1.5" fill="currentColor" stroke="none"/><path d="m21 15-5-5-7 7"/></svg>';

const SVG_CAMERA =
  '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8a2 2 0 0 1 2-2h2l1.5-2h5L16 6h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8Z"/><circle cx="12" cy="12.5" r="3.2"/></svg>';

const SVG_BADGE_PLAY =
  '<svg viewBox="0 0 16 16" width="10" height="10" fill="currentColor" aria-hidden="true"><path d="M4.5 2.8a.75.75 0 0 1 1.13-.65l7.5 4.45a.75.75 0 0 1 0 1.3l-7.5 4.45A.75.75 0 0 1 4.5 11.7V2.8Z"/></svg>';

const SVG_BADGE_LOCK =
  '<svg viewBox="0 0 16 16" width="10" height="10" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3.5" y="7.5" width="9" height="6.5" rx="1.5"/><path d="M5.5 7.5V5.2a2.5 2.5 0 0 1 5 0v2.3"/></svg>';

// Shared module-level state
const brokenImageUrls = new Set();
const authFailureListeners = new Set();
let gmAuthHookDispatcher = null;
let previousGmAuthFailure = null;
let injectedGmapsKey = null;
let gmapsCallbackSeq = 0;
let leafletLoadPromise = null;
let stylesInjected = false;

// ---------------------------------------------------------------------------
// Base structural CSS (kept minimal so styles/main.css owns all visual design)
// ---------------------------------------------------------------------------

function ensureBaseStyles() {
  if (stylesInjected || typeof document === "undefined") return;
  if (document.getElementById("wiw-map-engine-styles")) {
    stylesInjected = true;
    return;
  }
  const style = document.createElement("style");
  style.id = "wiw-map-engine-styles";
  style.textContent = `
.wiw-map-canvas {
  position: relative;
  width: 100%;
  height: 100%;
  overflow: hidden;
}
.wiw-leaflet-icon {
  background: transparent !important;
  border: none !important;
  overflow: visible !important;
}
.wiw-marker-anchor {
  position: absolute;
  left: 0;
  top: 0;
  width: max-content;
  pointer-events: auto;
  will-change: transform;
  touch-action: manipulation;
}
.wiw-pin,
.wiw-cluster {
  touch-action: manipulation;
}
.wiw-marker-anchor--pin {
  transform: translate(-50%, calc(-100% - 8px));
}
.wiw-marker-anchor--cluster {
  transform: translate(-50%, -50%);
}
.wiw-marker-anchor--selected {
  z-index: 900 !important;
}
.wiw-marker-anchor:hover,
.wiw-marker-anchor:focus-within {
  z-index: 950 !important;
}
.wiw-map--picking,
.wiw-map--picking .wiw-map-canvas,
.wiw-map--picking .leaflet-container,
.wiw-map--picking .leaflet-interactive,
.wiw-map--picking .gm-style,
.wiw-map--picking .gm-style > div {
  cursor: crosshair !important;
}
.wiw-map--picking .wiw-marker-anchor,
.wiw-map--picking .wiw-pin,
.wiw-map--picking .wiw-cluster {
  pointer-events: none !important;
}
.wiw-pick-marker {
  width: 24px;
  height: 24px;
  border-radius: 999px;
  background: rgba(212, 106, 76, 0.24);
  border: 2.5px solid #D46A4C;
  box-shadow: 0 2px 10px rgba(34, 52, 46, 0.34);
  display: grid;
  place-items: center;
  pointer-events: none;
  animation: wiw-pick-pulse 1.4s ease-out infinite;
}
.wiw-pick-marker::after {
  content: "";
  width: 8px;
  height: 8px;
  border-radius: 999px;
  background: #D46A4C;
  border: 2px solid #FBF6EB;
}
@keyframes wiw-pick-pulse {
  0% { box-shadow: 0 0 0 0 rgba(212, 106, 76, 0.45), 0 2px 10px rgba(34, 52, 46, 0.28); }
  70% { box-shadow: 0 0 0 12px rgba(212, 106, 76, 0), 0 2px 10px rgba(34, 52, 46, 0.28); }
  100% { box-shadow: 0 0 0 0 rgba(212, 106, 76, 0), 0 2px 10px rgba(34, 52, 46, 0.28); }
}
.wiw-offline-map {
  position: relative;
  width: 100%;
  height: 100%;
  background:
    radial-gradient(circle at 24% 26%, rgba(165, 211, 230, 0.36), transparent 52%),
    radial-gradient(circle at 76% 70%, rgba(183, 213, 163, 0.32), transparent 50%),
    repeating-linear-gradient(0deg, rgba(34, 52, 46, 0.04) 0 1px, transparent 1px 64px),
    repeating-linear-gradient(90deg, rgba(34, 52, 46, 0.04) 0 1px, transparent 1px 64px),
    #F5EEDB;
  user-select: none;
  overflow: hidden;
  cursor: grab;
}
.wiw-offline-map:active {
  cursor: grabbing;
}
.wiw-offline-map[data-style="satellite"],
.wiw-offline-map[data-style="hybrid"] {
  background:
    repeating-linear-gradient(0deg, rgba(251, 246, 235, 0.05) 0 1px, transparent 1px 64px),
    repeating-linear-gradient(90deg, rgba(251, 246, 235, 0.05) 0 1px, transparent 1px 64px),
    #1E2E35;
}
.wiw-offline-map[data-style="terrain"] {
  background:
    radial-gradient(circle at 30% 35%, rgba(183, 213, 163, 0.34), transparent 55%),
    repeating-linear-gradient(0deg, rgba(44, 67, 59, 0.05) 0 1px, transparent 1px 64px),
    repeating-linear-gradient(90deg, rgba(44, 67, 59, 0.05) 0 1px, transparent 1px 64px),
    #E6EEDB;
}
.wiw-offline-map__layer {
  position: absolute;
  inset: 0;
  pointer-events: none;
}
.wiw-offline-map__layer > * {
  pointer-events: auto;
}
.wiw-offline-map__zoom {
  position: absolute;
  right: 12px;
  bottom: 12px;
  display: flex;
  flex-direction: column;
  gap: 2px;
  z-index: 400;
}
.wiw-offline-map__zoom button {
  width: 32px;
  height: 32px;
  border: 1px solid rgba(48, 72, 62, 0.22);
  border-radius: 8px;
  background: rgba(251, 246, 235, 0.94);
  color: #22342E;
  font-size: 16px;
  font-weight: 600;
  cursor: pointer;
}
`;
  document.head.appendChild(style);
  stylesInjected = true;
}

// ---------------------------------------------------------------------------
// Global Google Maps auth failure dispatcher
// ---------------------------------------------------------------------------

function ensureGmAuthFailureHook() {
  if (typeof window === "undefined") return;
  if (gmAuthHookDispatcher && window.gm_authFailure === gmAuthHookDispatcher) {
    return;
  }
  const existing = typeof window.gm_authFailure === "function" ? window.gm_authFailure : null;
  if (existing && existing !== gmAuthHookDispatcher) {
    previousGmAuthFailure = existing;
  }
  gmAuthHookDispatcher = function wiwGmAuthFailureDispatcher(...args) {
    if (typeof previousGmAuthFailure === "function") {
      try {
        previousGmAuthFailure.apply(this, args);
      } catch {
        // Ignore third-party handler errors
      }
    }
    for (const listener of [...authFailureListeners]) {
      try {
        listener();
      } catch {
        // Ignore individual listener errors
      }
    }
  };
  window.gm_authFailure = gmAuthHookDispatcher;
}

// ---------------------------------------------------------------------------
// Math & coordinate helpers
// ---------------------------------------------------------------------------

function roundCoord(value) {
  return Math.round(value * 1e6) / 1e6;
}

function clampLat(lat) {
  return Math.max(-85.05112878, Math.min(85.05112878, lat));
}

function wrapLng(lng) {
  if (!Number.isFinite(lng)) return 0;
  let wrapped = ((((lng + 180) % 360) + 360) % 360) - 180;
  if (wrapped === -180 && lng > 0) wrapped = 180;
  return wrapped;
}

function normalizeCenter(center) {
  const lat = Number(center?.lat);
  const lng = Number(center?.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    return { ...DEFAULT_CENTER };
  }
  return { lat: clampLat(lat), lng: wrapLng(lng) };
}

function normalizeZoom(zoom, fallback = DEFAULT_ZOOM) {
  const z = Number(zoom);
  return Number.isFinite(z) ? Math.max(0.5, Math.min(20, z)) : fallback;
}

function computeMinZoom(containerEl, isGoogleMaps = false) {
  const width = containerEl?.clientWidth || containerEl?.getBoundingClientRect?.().width || 0;
  if (width > 0 && width < 500) {
    return isGoogleMaps ? 1 : 0.5;
  }
  if (width > 0 && width < 860) {
    return 1;
  }
  return isGoogleMaps ? 2 : 1.5;
}

function normalizeStyle(style) {
  const key = typeof style === "string" ? style.trim().toLowerCase() : "";
  return VALID_STYLES.has(key) ? key : DEFAULT_STYLE;
}

function normalizeCustomMapStyles(styles) {
  if (Array.isArray(styles)) return styles;
  if (styles === null) return null;
  return GHIBLI_WATERCOLOR_MAP_STYLES;
}

function getPinCoords(pin) {
  if (!pin || typeof pin !== "object") return null;
  const lat = Number(pin.lat);
  const lng = Number(pin.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return null;
  return { lat, lng };
}

function latLngToWorldPixel(lat, lng, zoom) {
  const scale = TILE_SIZE * Math.pow(2, zoom);
  const clamped = clampLat(lat);
  const sinLat = Math.sin((clamped * Math.PI) / 180);
  const x = ((wrapLng(lng) + 180) / 360) * scale;
  const y = (0.5 - Math.log((1 + sinLat) / (1 - sinLat)) / (4 * Math.PI)) * scale;
  return { x, y };
}

function worldPixelToLatLng(x, y, zoom) {
  const scale = TILE_SIZE * Math.pow(2, zoom);
  const lng = (x / scale) * 360 - 180;
  const n = Math.PI - (2 * Math.PI * y) / scale;
  const lat = (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
  return { lat: clampLat(lat), lng: wrapLng(lng) };
}

function pixelDistanceWrapped(a, b, worldWidth) {
  let dx = Math.abs(a.x - b.x);
  if (dx > worldWidth / 2) {
    dx = worldWidth - dx;
  }
  const dy = a.y - b.y;
  return Math.hypot(dx, dy);
}

/**
 * Computes unobstructed viewport padding for fitBounds across desktop, small
 * mobile portrait (360-390px), and short mobile landscape (<=500px height):
 * - Measures visible #top-bar and (on narrow screens) #map-floating-controls.
 * - Uses slimmer horizontal margins on narrow viewports (<=600px -> 28px).
 * - Accounts for desktop left .journal-drawer.is-open, mobile bottom-sheet
 *   .journal-drawer.is-open, and visible #draft-bar.
 * - Strictly clamps padding so fitBounds never collapses the map viewport.
 */
function computeFitPadding(containerEl) {
  let top = 96;
  let right = 64;
  let bottom = 64;
  let left = 64;

  if (typeof document === "undefined" || typeof window === "undefined" || !containerEl) {
    return { top, right, bottom, left };
  }

  const mapRect = containerEl.getBoundingClientRect();
  if (mapRect.width <= 0 || mapRect.height <= 0) {
    return { top, right, bottom, left };
  }

  const isNarrow = mapRect.width <= 600;
  const isShortLandscape = mapRect.height <= 500;

  if (isNarrow) {
    left = 28;
    right = 28;
    top = 72;
    bottom = 44;
  } else if (isShortLandscape) {
    left = 36;
    right = 36;
    top = 64;
    bottom = 32;
  }

  const isElementVisible = (el) => {
    if (!el || el.hidden) return false;
    const style = window.getComputedStyle(el);
    if (style.display === "none" || style.visibility === "hidden" || parseFloat(style.opacity) === 0) {
      return false;
    }
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  };

  // Top floating chrome: always clear #top-bar; on narrow portrait viewports also clear #map-floating-controls
  const topBar = document.getElementById("top-bar");
  let topChromeBottom = 0;
  if (isElementVisible(topBar)) {
    const r = topBar.getBoundingClientRect();
    topChromeBottom = Math.max(topChromeBottom, Math.max(0, r.bottom - mapRect.top));
  }

  const floatingControls = document.getElementById("map-floating-controls") || document.querySelector(".map-floating-controls");
  if (floatingControls && !isShortLandscape && isElementVisible(floatingControls)) {
    const r = floatingControls.getBoundingClientRect();
    if (isNarrow || r.width >= mapRect.width * 0.5) {
      topChromeBottom = Math.max(topChromeBottom, Math.max(0, r.bottom - mapRect.top));
    }
  }

  if (topChromeBottom > 0) {
    const clearance = isShortLandscape ? 16 : isNarrow ? 24 : 28;
    top = Math.max(top, Math.round(topChromeBottom + clearance));
  }

  // Open Travel Journal drawer (desktop left panel vs mobile bottom sheet)
  let isLeftSideDrawer = false;
  const drawer = document.querySelector(".journal-drawer.is-open");
  if (drawer) {
    const style = window.getComputedStyle(drawer);
    const drawerRect = drawer.getBoundingClientRect();
    const leftPx = parseFloat(style.left) || 0;
    const widthPx = drawer.offsetWidth || drawerRect.width || 0;
    const heightPx = drawer.offsetHeight || drawerRect.height || 0;

    if (style.display !== "none" && widthPx > 0 && heightPx > 0) {
      isLeftSideDrawer =
        widthPx < mapRect.width * 0.6 &&
        leftPx <= mapRect.left + 48 &&
        heightPx > mapRect.height * 0.5;

      if (isLeftSideDrawer) {
        const restingRight = Math.max(drawerRect.right, leftPx + widthPx);
        const overlap = Math.max(0, restingRight - mapRect.left);
        left = Math.round(overlap + 40);
      } else if (widthPx >= mapRect.width * 0.6) {
        // Mobile bottom sheet overlapping bottom of viewport
        bottom = Math.max(bottom, Math.round(heightPx + 20));
      }
    }
  }

  // Visible unsaved draft bar at bottom of viewport
  const draftBar = document.getElementById("draft-bar");
  if (isElementVisible(draftBar)) {
    const r = draftBar.getBoundingClientRect();
    if (r.top < mapRect.bottom && r.bottom > mapRect.bottom - 180) {
      const overlap = Math.max(0, mapRect.bottom - r.top);
      bottom = Math.max(bottom, Math.round(overlap + 18));
    }
  }

  // Safety clamps: never let padding collapse the usable fitBounds viewport
  if (isLeftSideDrawer) {
    const maxLeft = Math.floor(mapRect.width * 0.55);
    left = Math.min(left, maxLeft);
    const maxHorizWithDrawer = Math.floor(mapRect.width * 0.65);
    if (left + right > maxHorizWithDrawer) {
      right = Math.max(24, maxHorizWithDrawer - left);
    }
  } else {
    const maxHoriz = Math.floor(mapRect.width * 0.5);
    if (left + right > maxHoriz) {
      const scale = maxHoriz / (left + right);
      left = Math.floor(left * scale);
      right = Math.floor(right * scale);
    }
  }

  const maxVert = Math.floor(mapRect.height * 0.6);
  if (top + bottom > maxVert) {
    const scale = maxVert / (top + bottom);
    top = Math.floor(top * scale);
    bottom = Math.floor(bottom * scale);
  }

  return { top, right, bottom, left };
}

// ---------------------------------------------------------------------------
// Screen-space / Mercator clustering & coincident spiderfying
// ---------------------------------------------------------------------------

/**
 * Computes renderable markers (individual pins and clusters) for the given zoom.
 * - Below CLUSTER_DISABLE_ZOOM (14): groups pins within CLUSTER_RADIUS_PX.
 * - At or above CLUSTER_DISABLE_ZOOM: disables clustering and gently spiderfies
 *   coincident/near-identical pins so every pin remains visible and clickable.
 */
function computeRenderItems(entries, zoom) {
  if (!entries.length) return [];

  const safeZoom = normalizeZoom(zoom, DEFAULT_ZOOM);
  const worldWidth = TILE_SIZE * Math.pow(2, safeZoom);

  // At high zoom, disable clustering and spiderfy coincident pins
  if (safeZoom >= CLUSTER_DISABLE_ZOOM) {
    const projected = entries.map((entry) => ({
      entry,
      px: latLngToWorldPixel(entry.lat, entry.lng, safeZoom),
      visited: false,
    }));

    const items = [];
    for (let i = 0; i < projected.length; i += 1) {
      if (projected[i].visited) continue;
      projected[i].visited = true;
      const group = [projected[i]];

      for (let j = i + 1; j < projected.length; j += 1) {
        if (projected[j].visited) continue;
        if (pixelDistanceWrapped(projected[i].px, projected[j].px, worldWidth) < COINCIDENT_PX_THRESHOLD) {
          projected[j].visited = true;
          group.push(projected[j]);
        }
      }

      if (group.length === 1) {
        items.push({
          type: "pin",
          pin: group[0].entry.pin,
          lat: group[0].entry.lat,
          lng: group[0].entry.lng,
        });
      } else {
        const avgX = group.reduce((sum, g) => sum + g.px.x, 0) / group.length;
        const avgY = group.reduce((sum, g) => sum + g.px.y, 0) / group.length;
        const radiusPx = Math.min(46, 22 + group.length * 4);
        const angleStep = (Math.PI * 2) / group.length;

        group.forEach((member, idx) => {
          const angle = -Math.PI / 2 + idx * angleStep;
          const offsetPos = worldPixelToLatLng(
            avgX + Math.cos(angle) * radiusPx,
            avgY + Math.sin(angle) * radiusPx,
            safeZoom
          );
          items.push({
            type: "pin",
            pin: member.entry.pin,
            lat: offsetPos.lat,
            lng: offsetPos.lng,
          });
        });
      }
    }
    return items;
  }

  // Spatial-hash accelerated greedy clustering in Mercator pixel space
  const cellSize = CLUSTER_RADIUS_PX;
  const grid = new Map();
  const clusters = [];

  for (const entry of entries) {
    const px = latLngToWorldPixel(entry.lat, entry.lng, safeZoom);
    const cellX = Math.floor(px.x / cellSize);
    const cellY = Math.floor(px.y / cellSize);

    let bestCluster = null;
    let bestDist = CLUSTER_RADIUS_PX;

    for (let dx = -1; dx <= 1; dx += 1) {
      for (let dy = -1; dy <= 1; dy += 1) {
        const key = `${cellX + dx}:${cellY + dy}`;
        const bucket = grid.get(key);
        if (!bucket) continue;
        for (const cluster of bucket) {
          const dist = pixelDistanceWrapped(px, cluster.centerPx, worldWidth);
          if (dist < bestDist) {
            bestDist = dist;
            bestCluster = cluster;
          }
        }
      }
    }

    if (bestCluster) {
      bestCluster.entries.push(entry);
      const count = bestCluster.entries.length;
      // Incremental pixel centroid (unwrap near antimeridian relative to seed)
      let relX = px.x;
      if (relX - bestCluster.seedPx.x > worldWidth / 2) relX -= worldWidth;
      if (bestCluster.seedPx.x - relX > worldWidth / 2) relX += worldWidth;
      bestCluster.sumX += relX;
      bestCluster.sumY += px.y;
      const meanX = ((bestCluster.sumX / count) % worldWidth + worldWidth) % worldWidth;
      const meanY = bestCluster.sumY / count;
      bestCluster.centerPx = { x: meanX, y: meanY };
    } else {
      const cluster = {
        entries: [entry],
        seedPx: px,
        centerPx: { x: px.x, y: px.y },
        sumX: px.x,
        sumY: px.y,
      };
      clusters.push(cluster);
      const key = `${cellX}:${cellY}`;
      const bucket = grid.get(key);
      if (bucket) {
        bucket.push(cluster);
      } else {
        grid.set(key, [cluster]);
      }
    }
  }

  return clusters.map((cluster) => {
    if (cluster.entries.length === 1) {
      const only = cluster.entries[0];
      return {
        type: "pin",
        pin: only.pin,
        lat: only.lat,
        lng: only.lng,
      };
    }
    const center = worldPixelToLatLng(cluster.centerPx.x, cluster.centerPx.y, safeZoom);
    return {
      type: "cluster",
      pins: cluster.entries.map((e) => e.pin),
      entries: cluster.entries,
      lat: center.lat,
      lng: center.lng,
    };
  });
}

function isPinClusteredAtZoom(targetEntry, entries, zoom) {
  if (zoom >= CLUSTER_DISABLE_ZOOM || entries.length <= 1) return false;
  const worldWidth = TILE_SIZE * Math.pow(2, zoom);
  const targetPx = latLngToWorldPixel(targetEntry.lat, targetEntry.lng, zoom);
  for (const other of entries) {
    if (other.pin === targetEntry.pin || String(other.pin.id) === String(targetEntry.pin.id)) {
      continue;
    }
    const otherPx = latLngToWorldPixel(other.lat, other.lng, zoom);
    if (pixelDistanceWrapped(targetPx, otherPx, worldWidth) < CLUSTER_RADIUS_PX) {
      return true;
    }
  }
  return false;
}

// ---------------------------------------------------------------------------
// Marker & Cluster DOM builders (exact CSS contract)
// ---------------------------------------------------------------------------

function resolvePinAccent(pin, tripColorMap) {
  if (pin?.tripId && tripColorMap && typeof tripColorMap[pin.tripId] === "string" && tripColorMap[pin.tripId].trim()) {
    return tripColorMap[pin.tripId].trim();
  }
  return DEFAULT_ACCENT;
}

function resolveClusterAccent(pins, tripColorMap) {
  const counts = new Map();
  let topColor = DEFAULT_ACCENT;
  let topCount = 0;

  for (const pin of pins) {
    const color = resolvePinAccent(pin, tripColorMap);
    const next = (counts.get(color) || 0) + 1;
    counts.set(color, next);
    if (next > topCount) {
      topCount = next;
      topColor = color;
    }
  }
  return topColor;
}

function selectAclIconSvg({ hasPrivateVideo, hasVideos, hasAlbums }) {
  if (hasPrivateVideo) return SVG_LOCK;
  if (hasVideos) return SVG_FILM;
  if (hasAlbums) return SVG_ALBUM;
  return SVG_CAMERA;
}

function buildPinElement(pin, { accentColor, selected, onClick }) {
  const rawThumb = typeof pin.thumbnail === "string" ? pin.thumbnail.trim() : "";
  const hasThumbnail = Boolean(rawThumb) && !brokenImageUrls.has(rawThumb);
  const rawPhotos = Array.isArray(pin.photos) ? pin.photos : [];
  const rawVideos = Array.isArray(pin.videos) ? pin.videos : [];
  const rawAlbums = Array.isArray(pin.albums) ? pin.albums : [];

  const validPhotos = rawPhotos.filter((p) => {
    if (typeof p === "string") return Boolean(p.trim());
    return Boolean(p && typeof p === "object" && typeof p.url === "string" && p.url.trim());
  });
  const validAlbums = rawAlbums.filter(
    (a) => Boolean(a && typeof a === "object" && typeof a.url === "string" && a.url.trim())
  );
  const validVideos = rawVideos.filter(
    (v) =>
      Boolean(
        v &&
          typeof v === "object" &&
          ((typeof v.videoId === "string" && v.videoId.trim()) ||
            (typeof v.url === "string" && v.url.trim()))
      )
  );

  const hasPhotos = validPhotos.length > 0;
  const hasVideos = validVideos.length > 0;
  const hasAlbums = validAlbums.length > 0;
  const hasPrivateVideo = validVideos.some(
    (v) => typeof v.visibility === "string" && v.visibility.trim().toLowerCase() === "private"
  );
  const isAclOnly = !rawThumb && !hasPhotos;
  const isPrivate = hasPrivateVideo || isAclOnly;

  const btn = document.createElement("button");
  btn.type = "button";

  const classes = ["wiw-pin", hasThumbnail ? "wiw-pin--photo" : "wiw-pin--acl"];
  if (selected) classes.push("wiw-pin--selected");
  if (hasVideos) classes.push("wiw-pin--video");
  if (isPrivate) classes.push("wiw-pin--private");
  btn.className = classes.join(" ");

  const pinId = pin.id != null ? String(pin.id) : "";
  btn.dataset.pinId = pinId;
  btn.setAttribute("aria-pressed", selected ? "true" : "false");

  const titleText = typeof pin.title === "string" && pin.title.trim() ? pin.title.trim() : "Memory";
  const locationText = typeof pin.location === "string" && pin.location.trim() ? pin.location.trim() : "";
  btn.setAttribute("aria-label", locationText ? `${titleText} — ${locationText}` : titleText);
  btn.style.setProperty("--pin-accent", accentColor);

  const frame = document.createElement("span");
  frame.className = hasThumbnail ? "wiw-pin__frame" : "wiw-pin__frame wiw-pin__frame--icon";

  const renderAclIconIntoFrame = () => {
    frame.classList.add("wiw-pin__frame--icon");
    frame.textContent = "";
    const iconSpan = document.createElement("span");
    iconSpan.className = "wiw-pin__icon";
    iconSpan.setAttribute("aria-hidden", "true");
    iconSpan.innerHTML = selectAclIconSvg({ hasPrivateVideo, hasVideos, hasAlbums });
    frame.appendChild(iconSpan);
  };

  if (hasThumbnail) {
    const img = document.createElement("img");
    img.className = "wiw-pin__thumb";
    img.src = rawThumb;
    img.alt = "";
    img.loading = "lazy";
    img.decoding = "async";
    img.addEventListener(
      "error",
      () => {
        brokenImageUrls.add(rawThumb);
        btn.classList.remove("wiw-pin--photo");
        btn.classList.add("wiw-pin--acl");
        renderAclIconIntoFrame();
      },
      { once: true }
    );
    frame.appendChild(img);
  } else {
    renderAclIconIntoFrame();
  }
  btn.appendChild(frame);

  // Media badge when relevant
  if (hasPrivateVideo) {
    const badge = document.createElement("span");
    badge.className = "wiw-pin__badge";
    badge.title = "Private video (sign-in required)";
    badge.setAttribute("aria-hidden", "true");
    badge.innerHTML = SVG_BADGE_LOCK;
    btn.appendChild(badge);
  } else if (hasVideos) {
    const badge = document.createElement("span");
    badge.className = "wiw-pin__badge";
    badge.title = "Video memory";
    badge.setAttribute("aria-hidden", "true");
    badge.innerHTML = SVG_BADGE_PLAY;
    btn.appendChild(badge);
  } else if (validPhotos.length > 1) {
    const badge = document.createElement("span");
    badge.className = "wiw-pin__badge";
    badge.title = `${validPhotos.length} photos`;
    badge.setAttribute("aria-hidden", "true");
    badge.textContent = String(validPhotos.length);
    btn.appendChild(badge);
  } else if (isAclOnly) {
    const badge = document.createElement("span");
    badge.className = "wiw-pin__badge";
    badge.title = "Access controlled by provider";
    badge.setAttribute("aria-hidden", "true");
    badge.innerHTML = SVG_BADGE_LOCK;
    btn.appendChild(badge);
  }

  // Hover caption
  const label = document.createElement("span");
  label.className = "wiw-pin__label";
  label.textContent = titleText;
  btn.appendChild(label);

  btn.addEventListener("click", (event) => {
    event.stopPropagation();
    onClick(pin, event);
  });
  btn.addEventListener("dblclick", (event) => {
    event.stopPropagation();
  });

  return btn;
}

function buildClusterElement(cluster, { accentColor, onClick }) {
  const count = cluster.pins.length;
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "wiw-cluster";
  btn.dataset.clusterCount = String(count);
  btn.setAttribute("aria-label", `${count} memories in this area`);
  btn.style.setProperty("--pin-accent", accentColor);

  const thumbPin = cluster.pins.find((p) => {
    const t = typeof p?.thumbnail === "string" ? p.thumbnail.trim() : "";
    return Boolean(t) && !brokenImageUrls.has(t);
  });

  if (thumbPin) {
    const thumbUrl = thumbPin.thumbnail.trim();
    const img = document.createElement("img");
    img.className = "wiw-cluster__thumb";
    img.src = thumbUrl;
    img.alt = "";
    img.loading = "lazy";
    img.decoding = "async";
    img.addEventListener(
      "error",
      () => {
        brokenImageUrls.add(thumbUrl);
        img.remove();
      },
      { once: true }
    );
    btn.appendChild(img);
  }

  const countSpan = document.createElement("span");
  countSpan.className = "wiw-cluster__count";
  countSpan.textContent = String(count);
  btn.appendChild(countSpan);

  btn.addEventListener("click", (event) => {
    event.stopPropagation();
    onClick(cluster, event);
  });
  btn.addEventListener("dblclick", (event) => {
    event.stopPropagation();
  });

  return btn;
}

function buildPickMarkerElement() {
  const el = document.createElement("div");
  el.className = "wiw-pick-marker";
  el.setAttribute("aria-hidden", "true");
  return el;
}

// ---------------------------------------------------------------------------
// External script loaders (Google Maps JS API & Leaflet)
// ---------------------------------------------------------------------------

function removeInjectedGmapsScripts() {
  const scripts = document.querySelectorAll('script[data-wiw-gmaps="1"]');
  scripts.forEach((el) => el.remove());
}

function loadGoogleMapsApi(apiKey) {
  ensureGmAuthFailureHook();

  const existingMaps = window.google?.maps;
  if (typeof existingMaps?.Map === "function") {
    // Preserve externally loaded or test-mocked window.google.maps, or matching injected key
    if (injectedGmapsKey === null || injectedGmapsKey === apiKey) {
      return Promise.resolve(existingMaps);
    }
    // User switched to a different API key after we previously injected a script
    removeInjectedGmapsScripts();
    try {
      delete window.google.maps;
    } catch {
      window.google.maps = undefined;
    }
    injectedGmapsKey = null;
  }

  return new Promise((resolve, reject) => {
    let settled = false;
    const callbackName = `__wiwGoogleMapsInit_${++gmapsCallbackSeq}`;
    const script = document.createElement("script");

    const cleanup = () => {
      clearTimeout(timer);
      authFailureListeners.delete(onAuthFailure);
      try {
        delete window[callbackName];
      } catch {
        window[callbackName] = undefined;
      }
    };

    const fail = (err) => {
      if (settled) return;
      settled = true;
      cleanup();
      script.remove();
      reject(err instanceof Error ? err : new Error(String(err)));
    };

    const onAuthFailure = () => {
      const err = new Error(
        "Google Maps API key authentication failed (gm_authFailure). Switched to Demo Map mode — check your API key, billing, or HTTP referrer restrictions in Settings."
      );
      err.code = "auth-failure";
      fail(err);
    };

    authFailureListeners.add(onAuthFailure);

    const timer = setTimeout(() => {
      const err = new Error("Google Maps JavaScript API timed out while loading.");
      err.code = "load-timeout";
      fail(err);
    }, GMAPS_LOAD_TIMEOUT_MS);

    window[callbackName] = async () => {
      if (settled) return;
      try {
        const gmaps = window.google?.maps;
        if (!gmaps) {
          throw new Error("Google Maps API callback fired without window.google.maps.");
        }
        if (typeof gmaps.Map !== "function" && typeof gmaps.importLibrary === "function") {
          await gmaps.importLibrary("maps");
        }
        if (typeof window.google?.maps?.Map !== "function") {
          throw new Error("Google Maps API loaded without a valid Map constructor.");
        }
        if (settled) return;
        settled = true;
        cleanup();
        injectedGmapsKey = apiKey;
        resolve(window.google.maps);
      } catch (err) {
        fail(err);
      }
    };

    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(
      apiKey
    )}&v=weekly&callback=${encodeURIComponent(callbackName)}`;
    script.async = true;
    script.defer = true;
    script.dataset.wiwGmaps = "1";
    script.dataset.wiwGmapsKey = apiKey;
    script.onerror = () => {
      const err = new Error("Failed to load Google Maps JavaScript API script.");
      err.code = "load-error";
      fail(err);
    };

    document.head.appendChild(script);
  });
}

function loadLeafletFromSource(source) {
  return new Promise((resolve, reject) => {
    let settled = false;

    const existingCss = document.querySelector(`link[data-wiw-leaflet-css="${source.css}"]`);
    let cssLink = existingCss;
    if (!cssLink) {
      cssLink = document.createElement("link");
      cssLink.rel = "stylesheet";
      cssLink.href = source.css;
      cssLink.dataset.wiwLeafletCss = source.css;
      document.head.appendChild(cssLink);
    }

    const script = document.createElement("script");
    script.src = source.js;
    script.async = true;
    script.dataset.wiwLeafletJs = source.js;

    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      script.remove();
      reject(new Error(`Timed out loading Leaflet from ${source.js}`));
    }, LEAFLET_LOAD_TIMEOUT_MS);

    script.onload = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (window.L && typeof window.L.map === "function") {
        resolve(window.L);
      } else {
        script.remove();
        reject(new Error(`Leaflet script loaded from ${source.js} without window.L.map`));
      }
    };

    script.onerror = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      script.remove();
      reject(new Error(`Failed to load Leaflet from ${source.js}`));
    };

    document.head.appendChild(script);
  });
}

function loadLeaflet() {
  if (typeof window !== "undefined" && window.L && typeof window.L.map === "function") {
    return Promise.resolve(window.L);
  }
  if (leafletLoadPromise) {
    return leafletLoadPromise;
  }

  leafletLoadPromise = (async () => {
    let lastError = null;
    for (const source of LEAFLET_CDN_SOURCES) {
      try {
        return await loadLeafletFromSource(source);
      } catch (err) {
        lastError = err;
      }
    }
    leafletLoadPromise = null;
    throw lastError || new Error("Unable to load Leaflet from CDN.");
  })();

  return leafletLoadPromise;
}

// ---------------------------------------------------------------------------
// Google Maps helpers & adapter
// ---------------------------------------------------------------------------

function makeGMapLatLng(gmaps, lat, lng) {
  if (typeof gmaps?.LatLng === "function") {
    return new gmaps.LatLng(lat, lng);
  }
  return { lat: () => lat, lng: () => lng };
}

function readGMapLatLng(latLng) {
  if (!latLng) return null;
  const rawLat = typeof latLng.lat === "function" ? latLng.lat() : latLng.lat;
  const rawLng = typeof latLng.lng === "function" ? latLng.lng() : latLng.lng;
  const lat = Number(rawLat);
  const lng = Number(rawLng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  return { lat: roundCoord(clampLat(lat)), lng: roundCoord(wrapLng(lng)) };
}

function addGMapListener(gmaps, target, eventName, handler) {
  if (typeof target?.addListener === "function") {
    return target.addListener(eventName, handler);
  }
  if (typeof gmaps?.event?.addListener === "function") {
    return gmaps.event.addListener(target, eventName, handler);
  }
  return null;
}

function addGMapListenerOnce(gmaps, target, eventName, handler) {
  if (typeof gmaps?.event?.addListenerOnce === "function") {
    return gmaps.event.addListenerOnce(target, eventName, handler);
  }
  let handle = null;
  const wrapped = (...args) => {
    removeGMapListener(gmaps, handle);
    handler(...args);
  };
  handle = addGMapListener(gmaps, target, eventName, wrapped);
  return handle;
}

function removeGMapListener(gmaps, handle) {
  if (!handle) return;
  if (typeof handle.remove === "function") {
    handle.remove();
  } else if (typeof gmaps?.event?.removeListener === "function") {
    gmaps.event.removeListener(handle);
  }
}

function resolveGMapTypeId(gmaps, style) {
  const key = normalizeStyle(style);
  const ids = gmaps?.MapTypeId || {};
  switch (key) {
    case "satellite":
      return ids.SATELLITE || "satellite";
    case "hybrid":
      return ids.HYBRID || "hybrid";
    case "terrain":
      return ids.TERRAIN || "terrain";
    case "roadmap":
    default:
      return ids.ROADMAP || "roadmap";
  }
}

function createHtmlOverlayClass(gmaps, fallbackHostEl) {
  const BaseOverlay = typeof gmaps?.OverlayView === "function" ? gmaps.OverlayView : null;

  if (!BaseOverlay) {
    // Minimal defensive fallback if a partial mock lacks OverlayView
    return class FallbackHtmlOverlay {
      constructor(position, element, { kind = "pin", zIndex = 10, selected = false } = {}) {
        this.position = position;
        this.element = element;
        this.kind = kind;
        this.baseZIndex = zIndex;
        this.selected = Boolean(selected);
        this.zIndex = this.selected ? 900 : zIndex;
        this.wrapper = null;
      }
      setMap(map) {
        if (map) {
          if (!this.wrapper) {
            this.wrapper = document.createElement("div");
            this.wrapper.className = `wiw-marker-anchor wiw-marker-anchor--${this.kind}`;
            if (this.selected) this.wrapper.classList.add("wiw-marker-anchor--selected");
            this.wrapper.style.zIndex = String(this.zIndex);
            this.wrapper.appendChild(this.element);
            fallbackHostEl.appendChild(this.wrapper);
          }
        } else if (this.wrapper) {
          this.wrapper.remove();
          this.wrapper = null;
        }
      }
      setZIndex(z) {
        this.zIndex = z;
        if (this.wrapper) this.wrapper.style.zIndex = String(z);
      }
      setSelected(isSelected) {
        this.selected = Boolean(isSelected);
        this.zIndex = this.selected ? 900 : this.baseZIndex;
        if (this.wrapper) {
          this.wrapper.classList.toggle("wiw-marker-anchor--selected", this.selected);
          this.wrapper.style.zIndex = String(this.zIndex);
        }
      }
      setPosition(pos) {
        this.position = pos;
      }
      getWrapper() {
        return this.wrapper;
      }
    };
  }

  return class WiwHtmlOverlay extends BaseOverlay {
    constructor(position, element, { kind = "pin", zIndex = 10, selected = false } = {}) {
      super();
      this.position = position;
      this.element = element;
      this.kind = kind;
      this.baseZIndex = zIndex;
      this.selected = Boolean(selected);
      this.zIndex = this.selected ? 900 : zIndex;
      this.wrapper = null;
    }

    onAdd() {
      if (!this.wrapper) {
        this.wrapper = document.createElement("div");
        this.wrapper.className = `wiw-marker-anchor wiw-marker-anchor--${this.kind}`;
        if (this.selected) {
          this.wrapper.classList.add("wiw-marker-anchor--selected");
        }
        this.wrapper.style.zIndex = String(this.zIndex);
        this.wrapper.appendChild(this.element);
      }
      if (typeof BaseOverlay.preventMapHitsFrom === "function") {
        try {
          BaseOverlay.preventMapHitsFrom(this.element);
        } catch {
          // Ignore if mock does not accept element
        }
      }
      const panes = typeof this.getPanes === "function" ? this.getPanes() : null;
      const pane = panes?.overlayMouseTarget || panes?.floatPane || panes?.overlayLayer || fallbackHostEl;
      if (pane && this.wrapper.parentNode !== pane) {
        pane.appendChild(this.wrapper);
      }
    }

    draw() {
      if (!this.wrapper) return;
      const projection = typeof this.getProjection === "function" ? this.getProjection() : null;
      const point = projection && typeof projection.fromLatLngToDivPixel === "function"
        ? projection.fromLatLngToDivPixel(this.position)
        : null;
      if (point && Number.isFinite(point.x) && Number.isFinite(point.y)) {
        this.wrapper.style.left = `${Math.round(point.x)}px`;
        this.wrapper.style.top = `${Math.round(point.y)}px`;
      }
      this.wrapper.style.zIndex = String(this.zIndex);
    }

    onRemove() {
      if (this.wrapper) {
        this.wrapper.remove();
        this.wrapper = null;
      }
    }

    setZIndex(z) {
      this.zIndex = z;
      if (this.wrapper) {
        this.wrapper.style.zIndex = String(z);
      }
    }

    setSelected(isSelected) {
      this.selected = Boolean(isSelected);
      this.zIndex = this.selected ? 900 : this.baseZIndex;
      if (this.wrapper) {
        this.wrapper.classList.toggle("wiw-marker-anchor--selected", this.selected);
        this.wrapper.style.zIndex = String(this.zIndex);
      }
    }

    setPosition(pos) {
      this.position = pos;
      this.draw();
    }

    getWrapper() {
      return this.wrapper;
    }
  };
}

async function createGoogleMapsAdapter(
  containerEl,
  gmaps,
  { center, zoom, mapId, style, customMapStyles, onZoomOrIdle, onClick }
) {
  const canvasEl = document.createElement("div");
  canvasEl.className = "wiw-map-canvas wiw-map-canvas--google";
  containerEl.appendChild(canvasEl);

  const trimmedMapId = typeof mapId === "string" ? mapId.trim() : "";

  // Optionally resolve AdvancedMarkerElement ONLY when a Cloud Map ID is provided
  let AdvancedMarkerElement = null;
  if (trimmedMapId) {
    if (typeof gmaps.marker?.AdvancedMarkerElement === "function") {
      AdvancedMarkerElement = gmaps.marker.AdvancedMarkerElement;
    } else if (typeof gmaps.importLibrary === "function") {
      try {
        const markerLib = await gmaps.importLibrary("marker");
        if (typeof markerLib?.AdvancedMarkerElement === "function") {
          AdvancedMarkerElement = markerLib.AdvancedMarkerElement;
        }
      } catch {
        AdvancedMarkerElement = null;
      }
    }
  }

  let activeStyleKey = normalizeStyle(style);
  let activeCustomStyles = normalizeCustomMapStyles(customMapStyles);

  const mapOptions = {
    center: { lat: center.lat, lng: center.lng },
    zoom,
    mapTypeId: resolveGMapTypeId(gmaps, activeStyleKey),
    mapTypeControl: false,
    streetViewControl: false,
    fullscreenControl: false,
    clickableIcons: false,
    gestureHandling: "greedy",
    zoomControl: true,
    minZoom: computeMinZoom(containerEl, true),
  };
  if (gmaps.ControlPosition?.RIGHT_BOTTOM != null) {
    mapOptions.zoomControlOptions = { position: gmaps.ControlPosition.RIGHT_BOTTOM };
  }
  if (trimmedMapId) {
    mapOptions.mapId = trimmedMapId;
  } else if (activeStyleKey === "roadmap" && activeCustomStyles) {
    mapOptions.styles = activeCustomStyles;
  }

  const map = new gmaps.Map(canvasEl, mapOptions);
  const HtmlOverlay = createHtmlOverlayClass(gmaps, canvasEl);

  const activeMarkers = [];
  let pickOverlay = null;
  let lastKnownCenter = { ...center };
  let lastKnownZoom = zoom;
  let fitClampHandle = null;
  const listeners = [];

  const trackViewport = () => {
    const c = readGMapLatLng(map.getCenter?.());
    if (c) lastKnownCenter = c;
    const z = Number(map.getZoom?.());
    if (Number.isFinite(z)) lastKnownZoom = z;
  };

  let rafZoomTimer = null;
  const scheduleRecluster = () => {
    trackViewport();
    if (rafZoomTimer != null) return;
    rafZoomTimer = requestAnimationFrame(() => {
      rafZoomTimer = null;
      onZoomOrIdle?.();
    });
  };

  listeners.push(addGMapListener(gmaps, map, "idle", scheduleRecluster));
  listeners.push(addGMapListener(gmaps, map, "zoom_changed", scheduleRecluster));
  listeners.push(
    addGMapListener(gmaps, map, "click", (event) => {
      const coords = readGMapLatLng(event?.latLng);
      if (coords) {
        onClick?.(coords);
      }
    })
  );

  const clearMarkers = () => {
    while (activeMarkers.length > 0) {
      const item = activeMarkers.pop();
      try {
        item.remove();
      } catch {
        // Ignore cleanup errors
      }
    }
  };

  const addMarker = ({ lat, lng, element, kind, zIndex, selected = false }) => {
    const position = makeGMapLatLng(gmaps, lat, lng);

    if (AdvancedMarkerElement && trimmedMapId) {
      let content = element;
      if (kind === "cluster") {
        const wrap = document.createElement("div");
        wrap.style.transform = "translateY(50%)";
        wrap.appendChild(element);
        content = wrap;
      }
      const adv = new AdvancedMarkerElement({
        map,
        position: { lat, lng },
        content,
        zIndex: selected ? 900 : zIndex,
      });
      const handle = {
        setSelected(isSelected) {
          adv.zIndex = isSelected ? 900 : zIndex;
        },
        remove() {
          adv.map = null;
        },
      };
      activeMarkers.push(handle);
      return handle;
    }

    const overlay = new HtmlOverlay(position, element, {
      kind,
      zIndex,
      selected,
    });
    overlay.setMap(map);
    const handle = {
      setSelected(isSelected) {
        overlay.setSelected(isSelected);
      },
      remove() {
        overlay.setMap(null);
      },
    };
    activeMarkers.push(handle);
    return handle;
  };

  const setPickMarker = (lat, lng) => {
    const pos = makeGMapLatLng(gmaps, lat, lng);
    if (pickOverlay) {
      pickOverlay.setPosition(pos);
      return;
    }
    pickOverlay = new HtmlOverlay(pos, buildPickMarkerElement(), {
      kind: "cluster",
      zIndex: 980,
    });
    pickOverlay.setMap(map);
  };

  const clearPickMarker = () => {
    if (pickOverlay) {
      try {
        pickOverlay.setMap(null);
      } catch {
        // Ignore cleanup errors
      }
      pickOverlay = null;
    }
  };

  const getZoom = () => {
    const z = Number(map.getZoom?.());
    if (Number.isFinite(z)) {
      lastKnownZoom = z;
      return z;
    }
    return lastKnownZoom;
  };

  const getViewport = () => {
    trackViewport();
    return { center: { ...lastKnownCenter }, zoom: lastKnownZoom };
  };

  const panTo = (lat, lng, targetZoom) => {
    const pos = makeGMapLatLng(gmaps, lat, lng);
    if (typeof map.panTo === "function") {
      map.panTo(pos);
    } else if (typeof map.setCenter === "function") {
      map.setCenter(pos);
    }
    lastKnownCenter = { lat, lng };
    if (Number.isFinite(targetZoom) && typeof map.setZoom === "function") {
      map.setZoom(targetZoom);
      lastKnownZoom = targetZoom;
    }
  };

  const fitBounds = (coordsList, maxZoom = MAX_FIT_ZOOM) => {
    if (!coordsList.length) return;
    if (typeof gmaps.LatLngBounds === "function" && typeof map.fitBounds === "function") {
      const bounds = new gmaps.LatLngBounds();
      for (const c of coordsList) {
        bounds.extend(makeGMapLatLng(gmaps, c.lat, c.lng));
      }
      if (fitClampHandle) {
        removeGMapListener(gmaps, fitClampHandle);
        fitClampHandle = null;
      }
      map.fitBounds(bounds, computeFitPadding(containerEl));
      const immediateZoom = Number(map.getZoom?.());
      if (Number.isFinite(immediateZoom) && immediateZoom > maxZoom && typeof map.setZoom === "function") {
        map.setZoom(maxZoom);
      }
      fitClampHandle = addGMapListenerOnce(gmaps, map, "idle", () => {
        fitClampHandle = null;
        const z = Number(map.getZoom?.());
        if (Number.isFinite(z) && z > maxZoom && typeof map.setZoom === "function") {
          map.setZoom(maxZoom);
        }
      });
      trackViewport();
    } else {
      const avgLat = coordsList.reduce((s, c) => s + c.lat, 0) / coordsList.length;
      const avgLng = coordsList.reduce((s, c) => s + c.lng, 0) / coordsList.length;
      panTo(avgLat, avgLng, Math.min(maxZoom, 6));
    }
  };

  const setMapStyle = (nextStyle) => {
    activeStyleKey = normalizeStyle(nextStyle);
    map.setMapTypeId?.(resolveGMapTypeId(gmaps, activeStyleKey));
    if (!trimmedMapId) {
      map.setOptions?.({
        styles: activeStyleKey === "roadmap" ? activeCustomStyles : null,
      });
    }
  };

  const setCustomMapStyles = (nextStyles) => {
    activeCustomStyles = normalizeCustomMapStyles(nextStyles);
    if (!trimmedMapId && activeStyleKey === "roadmap") {
      map.setOptions?.({ styles: activeCustomStyles });
    }
  };

  const setPickCursor = (enabled) => {
    map.setOptions?.({ draggableCursor: enabled ? "crosshair" : null });
  };

  const destroy = () => {
    if (rafZoomTimer != null) {
      cancelAnimationFrame(rafZoomTimer);
      rafZoomTimer = null;
    }
    if (fitClampHandle) {
      removeGMapListener(gmaps, fitClampHandle);
      fitClampHandle = null;
    }
    clearMarkers();
    clearPickMarker();
    while (listeners.length > 0) {
      removeGMapListener(gmaps, listeners.pop());
    }
    try {
      gmaps.event?.clearInstanceListeners?.(map);
    } catch {
      // Ignore cleanup errors
    }
    canvasEl.remove();
  };

  return {
    mode: "google-maps",
    clearMarkers,
    addMarker,
    setPickMarker,
    clearPickMarker,
    getZoom,
    getViewport,
    panTo,
    fitBounds,
    setMapStyle,
    setCustomMapStyles,
    setPickCursor,
    destroy,
  };
}

// ---------------------------------------------------------------------------
// Leaflet Demo Mode adapter
// ---------------------------------------------------------------------------

function createLeafletTileLayer(L, style) {
  const key = normalizeStyle(style);
  switch (key) {
    case "satellite":
      return L.tileLayer(
        "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
        {
          attribution: "Tiles &copy; Esri &mdash; Esri, Maxar, Earthstar Geographics",
          maxZoom: 19,
        }
      );
    case "hybrid":
      return L.layerGroup([
        L.tileLayer(
          "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
          {
            attribution: "Tiles &copy; Esri",
            maxZoom: 19,
            zIndex: 1,
          }
        ),
        L.tileLayer(
          "https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}",
          {
            attribution: "Labels &copy; Esri",
            maxZoom: 19,
            zIndex: 2,
          }
        ),
      ]);
    case "terrain":
      return L.tileLayer(
        "https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}",
        {
          attribution: "Tiles &copy; Esri &mdash; Esri, USGS, NOAA",
          maxZoom: 19,
        }
      );
    case "roadmap":
    default:
      return L.tileLayer(
        "https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}",
        {
          attribution: "Tiles &copy; Esri",
          maxZoom: 19,
        }
      );
  }
}

function createLeafletAdapter(containerEl, L, { center, zoom, style, onZoomOrIdle, onClick }) {
  const canvasEl = document.createElement("div");
  canvasEl.className = "wiw-map-canvas wiw-map-canvas--demo";
  containerEl.appendChild(canvasEl);

  const map = L.map(canvasEl, {
    center: [center.lat, center.lng],
    zoom,
    zoomSnap: 0.5,
    zoomDelta: 0.5,
    minZoom: computeMinZoom(containerEl, false),
    maxZoom: 19,
    zoomControl: false,
    worldCopyJump: true,
    maxBounds: [
      [-85, -Infinity],
      [85, Infinity],
    ],
    maxBoundsViscosity: 0.8,
  });

  L.control.zoom({ position: "bottomright" }).addTo(map);

  let baseLayer = createLeafletTileLayer(L, style);
  baseLayer.addTo(map);

  const markerLayer = L.layerGroup().addTo(map);
  let pickMarker = null;
  const onZoomEnd = () => {
    onZoomOrIdle?.();
  };

  const onMapClick = (event) => {
    if (!event?.latlng) return;
    const lat = roundCoord(clampLat(event.latlng.lat));
    const lng = roundCoord(wrapLng(event.latlng.lng));
    onClick?.({ lat, lng });
  };

  map.on("zoomend", onZoomEnd);
  map.on("click", onMapClick);

  let resizeObserver = null;
  if (typeof ResizeObserver === "function") {
    resizeObserver = new ResizeObserver(() => {
      try {
        map.setMinZoom(computeMinZoom(containerEl, false));
        map.invalidateSize({ animate: false });
      } catch {
        // Ignore if map is already tearing down
      }
    });
    resizeObserver.observe(containerEl);
  }

  const clearMarkers = () => {
    markerLayer.clearLayers();
  };

  const addMarker = ({ lat, lng, element, kind, zIndex, selected = false }) => {
    const anchor = document.createElement("div");
    anchor.className = `wiw-marker-anchor wiw-marker-anchor--${kind}`;
    if (selected) anchor.classList.add("wiw-marker-anchor--selected");
    anchor.appendChild(element);

    const icon = L.divIcon({
      className: "wiw-leaflet-icon",
      html: anchor,
      iconSize: [0, 0],
      iconAnchor: [0, 0],
    });

    const marker = L.marker([lat, lng], {
      icon,
      interactive: true,
      keyboard: false,
      zIndexOffset: selected ? 1000 : zIndex,
      riseOnHover: true,
      riseOffset: 1500,
    });
    marker.addTo(markerLayer);

    return {
      setSelected(isSelected) {
        anchor.classList.toggle("wiw-marker-anchor--selected", isSelected);
        marker.setZIndexOffset(isSelected ? 1000 : zIndex);
      },
      remove() {
        markerLayer.removeLayer(marker);
      },
    };
  };

  const setPickMarker = (lat, lng) => {
    if (pickMarker) {
      pickMarker.setLatLng([lat, lng]);
      return;
    }
    const anchor = document.createElement("div");
    anchor.className = "wiw-marker-anchor wiw-marker-anchor--cluster";
    anchor.appendChild(buildPickMarkerElement());
    const icon = L.divIcon({
      className: "wiw-leaflet-icon",
      html: anchor,
      iconSize: [0, 0],
      iconAnchor: [0, 0],
    });
    pickMarker = L.marker([lat, lng], {
      icon,
      interactive: false,
      keyboard: false,
      zIndexOffset: 2000,
    }).addTo(map);
  };

  const clearPickMarker = () => {
    if (pickMarker) {
      map.removeLayer(pickMarker);
      pickMarker = null;
    }
  };

  const getZoom = () => map.getZoom();

  const getViewport = () => {
    const c = map.getCenter();
    return {
      center: { lat: roundCoord(clampLat(c.lat)), lng: roundCoord(wrapLng(c.lng)) },
      zoom: map.getZoom(),
    };
  };

  const panTo = (lat, lng, targetZoom) => {
    const currentZoom = map.getZoom();
    const currentCenter = map.getCenter();
    const nextZoom = Number.isFinite(targetZoom) ? targetZoom : currentZoom;
    const isShortPan =
      nextZoom === currentZoom &&
      Math.abs(lat - currentCenter.lat) < 10 &&
      Math.abs(lng - currentCenter.lng) < 10;
    map.stop();
    map.setView([lat, lng], nextZoom, {
      animate: isShortPan,
      duration: 0.35,
    });
  };

  const fitBounds = (coordsList, maxZoom = MAX_FIT_ZOOM) => {
    if (!coordsList.length) return;
    map.stop();
    const bounds = L.latLngBounds(coordsList.map((c) => [c.lat, c.lng]));
    const pad = computeFitPadding(containerEl);
    map.fitBounds(bounds, {
      paddingTopLeft: [pad.left, pad.top],
      paddingBottomRight: [pad.right, pad.bottom],
      maxZoom,
      animate: false,
    });
  };

  const setMapStyle = (nextStyle) => {
    if (baseLayer) {
      map.removeLayer(baseLayer);
    }
    baseLayer = createLeafletTileLayer(L, nextStyle);
    baseLayer.addTo(map);
  };

  const setPickCursor = () => {
    // Cursor styling is handled via .wiw-map--picking CSS class
  };

  const destroy = () => {
    if (resizeObserver) {
      resizeObserver.disconnect();
      resizeObserver = null;
    }
    try {
      map.stop();
    } catch {
      // Ignore if map already stopped
    }
    map.off("zoomend", onZoomEnd);
    map.off("click", onMapClick);
    clearPickMarker();
    clearMarkers();
    if (baseLayer) {
      map.removeLayer(baseLayer);
      baseLayer = null;
    }
    map.remove();
    canvasEl.remove();
  };

  return {
    mode: "demo",
    clearMarkers,
    addMarker,
    setPickMarker,
    clearPickMarker,
    getZoom,
    getViewport,
    panTo,
    fitBounds,
    setMapStyle,
    setCustomMapStyles: () => {},
    setPickCursor,
    destroy,
  };
}

// ---------------------------------------------------------------------------
// Offline fallback Demo adapter (used ONLY if Leaflet CDNs are completely unreachable)
// ---------------------------------------------------------------------------

function createOfflineDemoAdapter(containerEl, { center, zoom, style, onZoomOrIdle, onClick }) {
  const canvasEl = document.createElement("div");
  canvasEl.className = "wiw-map-canvas wiw-offline-map";
  canvasEl.dataset.style = normalizeStyle(style);
  containerEl.appendChild(canvasEl);

  const markerLayer = document.createElement("div");
  markerLayer.className = "wiw-offline-map__layer";
  canvasEl.appendChild(markerLayer);

  const zoomControls = document.createElement("div");
  zoomControls.className = "wiw-offline-map__zoom";
  const zoomInBtn = document.createElement("button");
  zoomInBtn.type = "button";
  zoomInBtn.textContent = "+";
  zoomInBtn.setAttribute("aria-label", "Zoom in");
  const zoomOutBtn = document.createElement("button");
  zoomOutBtn.type = "button";
  zoomOutBtn.textContent = "−";
  zoomOutBtn.setAttribute("aria-label", "Zoom out");
  zoomControls.append(zoomInBtn, zoomOutBtn);
  canvasEl.appendChild(zoomControls);

  let currentCenter = { ...center };
  let currentZoom = normalizeZoom(zoom, DEFAULT_ZOOM);
  const renderedItems = [];
  let pickItem = null;

  const projectToScreen = (lat, lng) => {
    const rect = canvasEl.getBoundingClientRect();
    const width = rect.width || 800;
    const height = rect.height || 600;
    const centerPx = latLngToWorldPixel(currentCenter.lat, currentCenter.lng, currentZoom);
    const ptPx = latLngToWorldPixel(lat, lng, currentZoom);
    const worldWidth = TILE_SIZE * Math.pow(2, currentZoom);
    let dx = ptPx.x - centerPx.x;
    if (dx > worldWidth / 2) dx -= worldWidth;
    if (dx < -worldWidth / 2) dx += worldWidth;
    return {
      x: width / 2 + dx,
      y: height / 2 + (ptPx.y - centerPx.y),
    };
  };

  const screenToLatLng = (clientX, clientY) => {
    const rect = canvasEl.getBoundingClientRect();
    const xOffset = clientX - rect.left - rect.width / 2;
    const yOffset = clientY - rect.top - rect.height / 2;
    const centerPx = latLngToWorldPixel(currentCenter.lat, currentCenter.lng, currentZoom);
    const pos = worldPixelToLatLng(centerPx.x + xOffset, centerPx.y + yOffset, currentZoom);
    return { lat: roundCoord(pos.lat), lng: roundCoord(pos.lng) };
  };

  const repositionAll = () => {
    for (const item of renderedItems) {
      const pt = projectToScreen(item.lat, item.lng);
      item.anchor.style.left = `${Math.round(pt.x)}px`;
      item.anchor.style.top = `${Math.round(pt.y)}px`;
    }
    if (pickItem) {
      const pt = projectToScreen(pickItem.lat, pickItem.lng);
      pickItem.anchor.style.left = `${Math.round(pt.x)}px`;
      pickItem.anchor.style.top = `${Math.round(pt.y)}px`;
    }
  };

  let dragStart = null;
  let dragged = false;

  const onPointerDown = (e) => {
    if (e.target.closest(".wiw-offline-map__zoom")) return;
    dragStart = {
      x: e.clientX,
      y: e.clientY,
      centerPx: latLngToWorldPixel(currentCenter.lat, currentCenter.lng, currentZoom),
    };
    dragged = false;
  };

  const onPointerMove = (e) => {
    if (!dragStart) return;
    const dx = e.clientX - dragStart.x;
    const dy = e.clientY - dragStart.y;
    if (Math.hypot(dx, dy) > 4) dragged = true;
    if (!dragged) return;
    currentCenter = worldPixelToLatLng(dragStart.centerPx.x - dx, dragStart.centerPx.y - dy, currentZoom);
    repositionAll();
  };

  const onPointerUp = () => {
    dragStart = null;
  };

  const onCanvasClick = (e) => {
    if (dragged || e.target.closest(".wiw-offline-map__zoom")) {
      dragged = false;
      return;
    }
    onClick?.(screenToLatLng(e.clientX, e.clientY));
  };

  const onWheel = (e) => {
    e.preventDefault();
    const delta = e.deltaY < 0 ? 1 : -1;
    const next = normalizeZoom(currentZoom + delta, currentZoom);
    if (next !== currentZoom) {
      currentZoom = next;
      repositionAll();
      onZoomOrIdle?.();
    }
  };

  zoomInBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    currentZoom = normalizeZoom(currentZoom + 1, currentZoom);
    repositionAll();
    onZoomOrIdle?.();
  });
  zoomOutBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    currentZoom = normalizeZoom(currentZoom - 1, currentZoom);
    repositionAll();
    onZoomOrIdle?.();
  });

  canvasEl.addEventListener("pointerdown", onPointerDown);
  window.addEventListener("pointermove", onPointerMove);
  window.addEventListener("pointerup", onPointerUp);
  canvasEl.addEventListener("click", onCanvasClick);
  canvasEl.addEventListener("wheel", onWheel, { passive: false });

  let resizeObserver = null;
  if (typeof ResizeObserver === "function") {
    resizeObserver = new ResizeObserver(repositionAll);
    resizeObserver.observe(canvasEl);
  }

  const clearMarkers = () => {
    renderedItems.length = 0;
    markerLayer.textContent = "";
  };

  const addMarker = ({ lat, lng, element, kind, zIndex, selected = false }) => {
    const anchor = document.createElement("div");
    anchor.className = `wiw-marker-anchor wiw-marker-anchor--${kind}`;
    if (selected) anchor.classList.add("wiw-marker-anchor--selected");
    anchor.style.zIndex = String(selected ? 900 : zIndex);
    anchor.appendChild(element);
    markerLayer.appendChild(anchor);
    const entry = { lat, lng, anchor };
    renderedItems.push(entry);
    const pt = projectToScreen(lat, lng);
    anchor.style.left = `${Math.round(pt.x)}px`;
    anchor.style.top = `${Math.round(pt.y)}px`;

    return {
      setSelected(isSelected) {
        anchor.classList.toggle("wiw-marker-anchor--selected", isSelected);
        anchor.style.zIndex = String(isSelected ? 900 : zIndex);
      },
      remove() {
        anchor.remove();
      },
    };
  };

  const setPickMarker = (lat, lng) => {
    if (!pickItem) {
      const anchor = document.createElement("div");
      anchor.className = "wiw-marker-anchor wiw-marker-anchor--cluster";
      anchor.style.zIndex = "980";
      anchor.appendChild(buildPickMarkerElement());
      canvasEl.appendChild(anchor);
      pickItem = { lat, lng, anchor };
    } else {
      pickItem.lat = lat;
      pickItem.lng = lng;
    }
    repositionAll();
  };

  const clearPickMarker = () => {
    if (pickItem) {
      pickItem.anchor.remove();
      pickItem = null;
    }
  };

  const panTo = (lat, lng, targetZoom) => {
    currentCenter = { lat: clampLat(lat), lng: wrapLng(lng) };
    if (Number.isFinite(targetZoom)) {
      currentZoom = normalizeZoom(targetZoom, currentZoom);
    }
    repositionAll();
    onZoomOrIdle?.();
  };

  const fitBounds = (coordsList, maxZoom = MAX_FIT_ZOOM) => {
    if (!coordsList.length) return;
    const lats = coordsList.map((c) => c.lat);
    const lngs = coordsList.map((c) => c.lng);
    const minLat = Math.min(...lats);
    const maxLat = Math.max(...lats);
    const minLng = Math.min(...lngs);
    const maxLng = Math.max(...lngs);
    currentCenter = { lat: (minLat + maxLat) / 2, lng: (minLng + maxLng) / 2 };

    const pad = computeFitPadding(containerEl);
    const rect = canvasEl.getBoundingClientRect();
    const width = Math.max(200, (rect.width || 800) - pad.left - pad.right);
    const height = Math.max(200, (rect.height || 600) - pad.top - pad.bottom);
    const lngFrac = Math.max(0.0001, (maxLng - minLng) / 360);
    const latFrac = Math.max(0.0001, (maxLat - minLat) / 170);
    const zoomX = Math.log2(width / (TILE_SIZE * lngFrac));
    const zoomY = Math.log2(height / (TILE_SIZE * latFrac));
    currentZoom = Math.max(2, Math.min(maxZoom, Math.floor(Math.min(zoomX, zoomY) * 2) / 2));
    repositionAll();
    onZoomOrIdle?.();
  };

  const destroy = () => {
    if (resizeObserver) resizeObserver.disconnect();
    canvasEl.removeEventListener("pointerdown", onPointerDown);
    window.removeEventListener("pointermove", onPointerMove);
    window.removeEventListener("pointerup", onPointerUp);
    canvasEl.removeEventListener("click", onCanvasClick);
    canvasEl.removeEventListener("wheel", onWheel);
    clearPickMarker();
    clearMarkers();
    canvasEl.remove();
  };

  return {
    mode: "demo",
    clearMarkers,
    addMarker,
    setPickMarker,
    clearPickMarker,
    getZoom: () => currentZoom,
    getViewport: () => ({ center: { ...currentCenter }, zoom: currentZoom }),
    panTo,
    fitBounds,
    setMapStyle: (nextStyle) => {
      canvasEl.dataset.style = normalizeStyle(nextStyle);
    },
    setCustomMapStyles: () => {},
    setPickCursor: () => {},
    destroy,
  };
}

// ---------------------------------------------------------------------------
// Public Map Controller Factory
// ---------------------------------------------------------------------------

/**
 * Create a map-provider-agnostic controller.
 *
 * @param {HTMLElement|string} containerEl
 * @param {object} [options]
 * @returns {Promise<object>} Map controller API
 */
export async function createMapController(containerEl, options = {}) {
  const container =
    typeof containerEl === "string" ? document.querySelector(containerEl) : containerEl;
  if (!container || !(container instanceof HTMLElement)) {
    throw new Error("createMapController requires a valid container HTMLElement.");
  }

  ensureBaseStyles();
  ensureGmAuthFailureHook();

  const initialCenter = normalizeCenter(options.center);
  const initialZoom = normalizeZoom(options.zoom, DEFAULT_ZOOM);

  const onPinClick = typeof options.onPinClick === "function" ? options.onPinClick : null;
  const onMapClick = typeof options.onMapClick === "function" ? options.onMapClick : null;
  const onStatusChange =
    typeof options.onStatusChange === "function" ? options.onStatusChange : null;

  let currentApiKey = typeof options.apiKey === "string" ? options.apiKey.trim() : "";
  let currentMapId = typeof options.mapId === "string" ? options.mapId.trim() : "";
  let currentTripColorMap =
    options.tripColorMap && typeof options.tripColorMap === "object"
      ? { ...options.tripColorMap }
      : {};
  let currentStyle = DEFAULT_STYLE;
  let currentCustomMapStyles = normalizeCustomMapStyles(options.customMapStyles);
  let currentPins = [];
  let validPinEntries = [];
  let selectedPinId = null;

  let pickMode = false;
  let pickCallback = null;
  let destroyed = false;
  let initToken = 0;

  let adapter = null;
  let currentMode = "demo";
  let lastClickedClusterKey = null;

  // Map<pinId, { button: HTMLButtonElement, markerHandle: { setSelected } }>
  const renderedPinHandles = new Map();

  const emitStatus = (status) => {
    if (destroyed || !onStatusChange) return;
    try {
      onStatusChange(status);
    } catch (err) {
      console.error("[map-engine] onStatusChange callback threw:", err);
    }
  };

  const handleEscapeKey = (event) => {
    if (event.key === "Escape" && pickMode) {
      setPickLocationMode(false);
    }
  };

  const handleMapClick = (coords) => {
    if (destroyed || !coords) return;
    if (pickMode) {
      adapter?.setPickMarker(coords.lat, coords.lng);
      if (pickCallback) {
        try {
          pickCallback({ lat: coords.lat, lng: coords.lng });
        } catch (err) {
          console.error("[map-engine] onPick callback threw:", err);
        }
      }
      return;
    }
    if (onMapClick) {
      try {
        onMapClick({ lat: coords.lat, lng: coords.lng });
      } catch (err) {
        console.error("[map-engine] onMapClick callback threw:", err);
      }
    }
  };

  const handlePinMarkerClick = (pin) => {
    if (destroyed || pickMode) return;
    lastClickedClusterKey = null;
    if (onPinClick) {
      try {
        onPinClick(pin);
      } catch (err) {
        console.error("[map-engine] onPinClick callback threw:", err);
      }
    }
  };

  const handleClusterMarkerClick = (cluster) => {
    if (destroyed || pickMode || !adapter) return;
    const entries = cluster.entries || [];
    if (!entries.length) return;

    const clusterKey = entries
      .map((e) => String(e.pin.id ?? `${e.lat},${e.lng}`))
      .sort()
      .join("|");

    const lats = entries.map((e) => e.lat);
    const lngs = entries.map((e) => e.lng);
    const latSpan = Math.max(...lats) - Math.min(...lats);
    const lngSpan = Math.max(...lngs) - Math.min(...lngs);
    const prevZoom = adapter.getZoom();

    // If pins share identical/near-identical coordinates, zoom into spiderfy threshold (or open first pin)
    if (latSpan < COINCIDENT_DEG_THRESHOLD && lngSpan < COINCIDENT_DEG_THRESHOLD) {
      if (prevZoom >= CLUSTER_DISABLE_ZOOM || lastClickedClusterKey === clusterKey) {
        lastClickedClusterKey = null;
        handlePinMarkerClick(cluster.pins[0]);
        return;
      }
      lastClickedClusterKey = clusterKey;
      adapter.panTo(cluster.lat, cluster.lng, Math.max(prevZoom + 2, CLUSTER_DISABLE_ZOOM + 1));
      renderMarkers();
      return;
    }

    lastClickedClusterKey = clusterKey;
    adapter.fitBounds(entries, 16);

    // Ensure zoom progresses enough to expand the cluster (helpful for mocks or tight clusters)
    const afterZoom = adapter.getZoom();
    if (Number.isFinite(prevZoom) && Number.isFinite(afterZoom) && afterZoom <= prevZoom) {
      adapter.panTo(cluster.lat, cluster.lng, Math.min(16, prevZoom + 2));
    }
    renderMarkers();
  };

  function renderMarkers() {
    if (destroyed || !adapter) return;
    adapter.clearMarkers();
    renderedPinHandles.clear();

    if (!validPinEntries.length) return;

    const zoom = adapter.getZoom();
    const items = computeRenderItems(validPinEntries, zoom);

    for (let i = 0; i < items.length; i += 1) {
      const item = items[i];
      if (item.type === "pin") {
        const pin = item.pin;
        const pinId = pin.id != null ? String(pin.id) : "";
        const isSelected = Boolean(selectedPinId && pinId === selectedPinId);
        const accentColor = resolvePinAccent(pin, currentTripColorMap);

        const button = buildPinElement(pin, {
          accentColor,
          selected: isSelected,
          onClick: handlePinMarkerClick,
        });

        const markerHandle = adapter.addMarker({
          lat: item.lat,
          lng: item.lng,
          element: button,
          kind: "pin",
          zIndex: 100 + i,
          selected: isSelected,
        });

        if (pinId) {
          renderedPinHandles.set(pinId, { button, markerHandle });
        }
      } else {
        const accentColor = resolveClusterAccent(item.pins, currentTripColorMap);
        const button = buildClusterElement(item, {
          accentColor,
          onClick: handleClusterMarkerClick,
        });

        adapter.addMarker({
          lat: item.lat,
          lng: item.lng,
          element: button,
          kind: "cluster",
          zIndex: 300 + i,
          selected: false,
        });
      }
    }
  }

  function teardownAdapter() {
    if (pickMode) {
      setPickLocationMode(false);
    }
    renderedPinHandles.clear();
    if (adapter) {
      try {
        adapter.destroy();
      } catch (err) {
        console.error("[map-engine] Error tearing down adapter:", err);
      }
      adapter = null;
    }
  }

  // Runtime Google Maps authentication failure handler (fires even after Map construction)
  const onRuntimeAuthFailure = () => {
    if (destroyed || currentMode !== "google-maps") return;
    // Clear our own injected script if Google Maps failed auth so retrying with another key loads cleanly
    if (injectedGmapsKey !== null) {
      removeInjectedGmapsScripts();
      injectedGmapsKey = null;
      if (window.google) {
        try {
          delete window.google.maps;
        } catch {
          window.google.maps = undefined;
        }
      }
    }
    const errorMsg =
      "Google Maps API key authentication failed (gm_authFailure). Switched to Demo Map mode — verify your API key, billing, and HTTP referrer restrictions in Settings.";
    void switchToDemoMode({
      reason: "auth-failure",
      error: errorMsg,
      preserveViewport: true,
    });
  };
  authFailureListeners.add(onRuntimeAuthFailure);

  async function switchToDemoMode({
    reason = "no-api-key",
    error,
    preserveViewport = true,
    viewport: explicitViewport = null,
  } = {}) {
    if (destroyed) return { mode: "demo", reason, error };
    const token = ++initToken;

    const viewport =
      explicitViewport ||
      (preserveViewport && adapter
        ? adapter.getViewport()
        : { center: { ...initialCenter }, zoom: initialZoom });

    teardownAdapter();
    currentMode = "demo";

    let nextAdapter = null;
    let effectiveReason = reason;
    let effectiveError = error;

    try {
      const L = await loadLeaflet();
      if (destroyed || token !== initToken) return { mode: currentMode };
      nextAdapter = createLeafletAdapter(container, L, {
        center: viewport.center,
        zoom: viewport.zoom,
        style: currentStyle,
        onZoomOrIdle: renderMarkers,
        onClick: handleMapClick,
      });
    } catch (leafletErr) {
      if (destroyed || token !== initToken) return { mode: currentMode };
      nextAdapter = createOfflineDemoAdapter(container, {
        center: viewport.center,
        zoom: viewport.zoom,
        style: currentStyle,
        onZoomOrIdle: renderMarkers,
        onClick: handleMapClick,
      });
      if (!effectiveError) {
        effectiveReason = "offline-fallback";
        effectiveError = `Leaflet CDN unavailable (${leafletErr.message}); using built-in interactive canvas map.`;
      }
    }

    if (destroyed || token !== initToken) {
      nextAdapter.destroy();
      return { mode: currentMode };
    }

    adapter = nextAdapter;
    currentMode = "demo";
    renderMarkers();

    const status = { mode: "demo", reason: effectiveReason };
    if (effectiveError) status.error = effectiveError;
    emitStatus(status);
    return status;
  }

  async function initializeEngine({ apiKey, mapId = "", preserveViewport = false } = {}) {
    if (destroyed) return { mode: currentMode };
    const token = ++initToken;

    currentApiKey = typeof apiKey === "string" ? apiKey.trim() : "";
    currentMapId = typeof mapId === "string" ? mapId.trim() : "";

    const viewport =
      preserveViewport && adapter
        ? adapter.getViewport()
        : { center: { ...initialCenter }, zoom: initialZoom };

    teardownAdapter();

    if (!currentApiKey) {
      return switchToDemoMode({ reason: "no-api-key", viewport });
    }

    try {
      const gmaps = await loadGoogleMapsApi(currentApiKey);
      if (destroyed || token !== initToken) return { mode: currentMode };

      const gmapsAdapter = await createGoogleMapsAdapter(container, gmaps, {
        center: viewport.center,
        zoom: viewport.zoom,
        mapId: currentMapId,
        style: currentStyle,
        customMapStyles: currentCustomMapStyles,
        onZoomOrIdle: renderMarkers,
        onClick: handleMapClick,
      });

      if (destroyed || token !== initToken) {
        gmapsAdapter.destroy();
        return { mode: currentMode };
      }

      adapter = gmapsAdapter;
      currentMode = "google-maps";
      renderMarkers();

      const status = { mode: "google-maps", reason: "initialized" };
      emitStatus(status);
      return status;
    } catch (err) {
      if (destroyed || token !== initToken) return { mode: currentMode };
      const reason = err?.code === "auth-failure" ? "auth-failure" : "load-error";
      const message =
        err?.message ||
        "Google Maps failed to initialize. Switched to Demo Map mode.";
      return switchToDemoMode({
        reason,
        error: message,
        viewport,
      });
    }
  }

  // -------------------------------------------------------------------------
  // Returned controller methods
  // -------------------------------------------------------------------------

  function setPins(pins, tripColorMap) {
    if (destroyed) return;
    currentPins = Array.isArray(pins) ? pins : [];
    if (tripColorMap && typeof tripColorMap === "object") {
      currentTripColorMap = { ...tripColorMap };
    }
    validPinEntries = [];
    for (const pin of currentPins) {
      const coords = getPinCoords(pin);
      if (coords) {
        validPinEntries.push({ pin, lat: coords.lat, lng: coords.lng });
      }
    }
    lastClickedClusterKey = null;
    if (validPinEntries.length === 0) {
      selectedPinId = null;
    }
    renderMarkers();
  }

  function selectPin(pinId) {
    if (destroyed) return;
    selectedPinId = pinId == null || pinId === "" ? null : String(pinId);

    for (const [id, handle] of renderedPinHandles.entries()) {
      const isSelected = Boolean(selectedPinId && id === selectedPinId);
      handle.button.classList.toggle("wiw-pin--selected", isSelected);
      handle.button.setAttribute("aria-pressed", isSelected ? "true" : "false");
      handle.markerHandle?.setSelected?.(isSelected);
    }
  }

  function panToPin(pinOrId, zoom = 11) {
    if (destroyed || !adapter) return;
    let targetPin = pinOrId;
    if (typeof pinOrId === "string") {
      targetPin = currentPins.find((p) => String(p?.id) === pinOrId) || null;
    }
    const coords = getPinCoords(targetPin);
    if (!coords) return;

    const currentZoom = adapter.getZoom();
    let targetZoom = normalizeZoom(zoom, 11);
    if (Number.isFinite(currentZoom) && currentZoom > targetZoom) {
      targetZoom = currentZoom;
    }

    // Ensure the focused pin is not hidden inside a cluster at targetZoom
    const targetEntry = { pin: targetPin, lat: coords.lat, lng: coords.lng };
    if (isPinClusteredAtZoom(targetEntry, validPinEntries, targetZoom)) {
      targetZoom = Math.max(targetZoom, CLUSTER_DISABLE_ZOOM + 0.5);
    }

    adapter.panTo(coords.lat, coords.lng, targetZoom);
    renderMarkers();
  }

  function fitToPins(pins) {
    if (destroyed || !adapter) return;
    const sourcePins = Array.isArray(pins) ? pins : currentPins;
    const coordsList = [];
    for (const pin of sourcePins) {
      const coords = getPinCoords(pin);
      if (coords) coordsList.push(coords);
    }

    if (coordsList.length === 0) {
      adapter.panTo(initialCenter.lat, initialCenter.lng, initialZoom);
      renderMarkers();
      return;
    }

    if (coordsList.length === 1) {
      adapter.panTo(coordsList[0].lat, coordsList[0].lng, Math.min(11, MAX_FIT_ZOOM));
      renderMarkers();
      return;
    }

    const lats = coordsList.map((c) => c.lat);
    const lngs = coordsList.map((c) => c.lng);
    if (
      Math.max(...lats) - Math.min(...lats) < COINCIDENT_DEG_THRESHOLD &&
      Math.max(...lngs) - Math.min(...lngs) < COINCIDENT_DEG_THRESHOLD
    ) {
      adapter.panTo(coordsList[0].lat, coordsList[0].lng, Math.min(12, MAX_FIT_ZOOM));
      renderMarkers();
      return;
    }

    adapter.fitBounds(coordsList, MAX_FIT_ZOOM);
    renderMarkers();
  }

  function setMapStyle(style) {
    if (destroyed) return;
    currentStyle = normalizeStyle(style);
    container.dataset.mapStyle = currentStyle;
    adapter?.setMapStyle(currentStyle);
  }

  function setCustomMapStyles(stylesArray) {
    if (destroyed) return;
    currentCustomMapStyles = normalizeCustomMapStyles(stylesArray);
    adapter?.setCustomMapStyles?.(currentCustomMapStyles);
  }

  function setPickLocationMode(enabled, onPick) {
    if (destroyed) return;
    const nextEnabled = Boolean(enabled);
    pickMode = nextEnabled;
    pickCallback = nextEnabled && typeof onPick === "function" ? onPick : null;

    container.classList.toggle("wiw-map--picking", nextEnabled);
    adapter?.setPickCursor(nextEnabled);

    if (nextEnabled) {
      document.addEventListener("keydown", handleEscapeKey);
    } else {
      document.removeEventListener("keydown", handleEscapeKey);
      adapter?.clearPickMarker();
    }
  }

  async function reloadWithApiKey(apiKey, mapId = "") {
    if (destroyed) return { mode: currentMode };
    return initializeEngine({
      apiKey,
      mapId,
      preserveViewport: true,
    });
  }

  function getMode() {
    return currentMode;
  }

  function destroy() {
    if (destroyed) return;
    destroyed = true;
    initToken += 1;
    authFailureListeners.delete(onRuntimeAuthFailure);
    document.removeEventListener("keydown", handleEscapeKey);
    container.classList.remove("wiw-map--picking");
    delete container.dataset.mapStyle;
    teardownAdapter();
    currentPins = [];
    validPinEntries = [];
    selectedPinId = null;
  }

  container.dataset.mapStyle = currentStyle;

  await initializeEngine({
    apiKey: currentApiKey,
    mapId: currentMapId,
    preserveViewport: false,
  });

  return {
    setPins,
    selectPin,
    panToPin,
    fitToPins,
    setMapStyle,
    setCustomMapStyles,
    setPickLocationMode,
    reloadWithApiKey,
    getMode,
    destroy,
  };
}
