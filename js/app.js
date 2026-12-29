/**
 * Where I Was — Main Application Controller
 * Coordinates dataset loading, local draft editing, filters, Travel Journal drawer,
 * Map Engine controller, Pin Viewer, Pin Studio Editor, and Settings modal.
 */

import {
  APP_CONFIG,
  getStoredApiKey,
  setStoredApiKey,
  getStoredMapId,
  setStoredMapId,
  getEffectiveApiKey,
  getEffectiveMapId,
} from "./config.js";

import {
  loadDataset,
  hasLocalDraft,
  loadDraft,
  saveDraft,
  clearDraft,
  normalizeDataset,
  filterPins,
  getPinMediaTypes,
  exportDatasetJson,
} from "./data.js";

import { createMapController } from "./map-engine.js";
import { createPinViewer } from "./pin-viewer.js";
import { createPinEditor } from "./pin-editor.js";
import {
  DEFAULT_THEME_ID,
  THEMES,
  getThemeById,
  setStoredThemeId,
  getEffectiveThemeId,
  applyTheme,
} from "./themes.js";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function escapeHtml(str) {
  return String(str ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function safeMediaSrc(url) {
  const trimmed = String(url ?? "").trim();
  if (!trimmed) return "";
  if (/^(javascript|data|vbscript):/i.test(trimmed)) return "";
  return trimmed;
}

function cloneDataset(ds) {
  return normalizeDataset(JSON.parse(JSON.stringify(ds)));
}

function formatShortDate(isoDate) {
  if (!isoDate) return "";
  const match = String(isoDate).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return isoDate;
  const dt = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  if (Number.isNaN(dt.getTime())) return isoDate;
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(dt);
}

async function copyTextToClipboard(text) {
  if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to execCommand fallback
    }
  }
  const ta = document.createElement("textarea");
  ta.value = text;
  ta.setAttribute("readonly", "");
  ta.style.position = "fixed";
  ta.style.opacity = "0";
  document.body.appendChild(ta);
  ta.select();
  let ok = false;
  try {
    ok = document.execCommand("copy");
  } catch {
    ok = false;
  }
  ta.remove();
  return ok;
}

function buildConfigSnippet(apiKey = "", mapId = "") {
  const safeKey = String(apiKey || "YOUR_HTTP_REFERRER_RESTRICTED_KEY").replaceAll('"', '\\"');
  const safeMapId = String(mapId || "").replaceAll('"', '\\"');
  return `// js/config.js — commit with an HTTP-referrer-restricted Google Maps API key
export const APP_CONFIG = {
  siteTitle: "${APP_CONFIG.siteTitle}",
  siteSubtitle: "${APP_CONFIG.siteSubtitle}",
  googleMapsApiKey: "${safeKey}",
  googleMapsMapId: "${safeMapId}",
  defaultCenter: { lat: ${APP_CONFIG.defaultCenter.lat}, lng: ${APP_CONFIG.defaultCenter.lng} },
  defaultZoom: ${APP_CONFIG.defaultZoom},
  dataUrl: "${APP_CONFIG.dataUrl}",
};`;
}

// ---------------------------------------------------------------------------
// DOM References
// ---------------------------------------------------------------------------

const dom = {
  appMain: document.getElementById("app-main"),
  mapCanvas: document.getElementById("map-canvas"),
  topBar: document.getElementById("top-bar"),
  siteTitle: document.getElementById("site-title"),
  brandHome: document.getElementById("brand-home"),

  btnToggleDrawer: document.getElementById("btn-toggle-drawer"),
  btnCloseDrawer: document.getElementById("btn-close-drawer"),
  btnMobileFilters: document.getElementById("btn-mobile-filters"),
  mobileFilterDot: document.getElementById("mobile-filter-dot"),
  btnFitAll: document.getElementById("btn-fit-all"),
  btnAddPin: document.getElementById("btn-add-pin"),
  themeBtn: document.getElementById("theme-btn"),
  btnSettings: document.getElementById("btn-settings"),

  filterSearch: document.getElementById("filter-search"),
  btnClearSearch: document.getElementById("btn-clear-search"),
  filterTrip: document.getElementById("filter-trip"),
  filterAuthor: document.getElementById("filter-author"),
  filterMedia: document.getElementById("filter-media"),
  btnResetFilters: document.getElementById("btn-reset-filters"),

  mapStyleSwitcher: document.getElementById("map-style-switcher"),
  mapStatusBanner: document.getElementById("map-status-banner"),
  mapStatusText: document.getElementById("map-status-text"),

  pickLocationBanner: document.getElementById("pick-location-banner"),
  btnCancelPick: document.getElementById("btn-cancel-pick"),

  draftBar: document.getElementById("draft-bar"),
  btnExportJson: document.getElementById("btn-export-json"),
  btnCopyJson: document.getElementById("btn-copy-json"),
  btnResetDraft: document.getElementById("btn-reset-draft"),

  journalDrawer: document.getElementById("journal-drawer"),
  journalCount: document.getElementById("journal-count"),
  journalList: document.getElementById("journal-list"),
  journalTripRow: document.getElementById("journal-trip-row"),
  journalTripDot: document.getElementById("journal-trip-dot"),
  journalTripFilter: document.getElementById("journal-trip-filter"),
  btnGroupChronological: document.getElementById("btn-group-chronological"),
  btnGroupTrip: document.getElementById("btn-group-trip"),

  pinViewerBackdrop: document.getElementById("pin-viewer-backdrop"),
  pinViewerModal: document.getElementById("pin-viewer-modal"),
  photoLightbox: document.getElementById("photo-lightbox"),

  pinEditorBackdrop: document.getElementById("pin-editor-backdrop"),
  pinEditorModal: document.getElementById("pin-editor-modal"),

  settingsBackdrop: document.getElementById("settings-backdrop"),
  settingsModal: document.getElementById("settings-modal"),
  btnCloseSettings: document.getElementById("btn-close-settings"),
  themePickerSection: document.getElementById("theme-picker-section"),
  themeGrid: document.getElementById("theme-grid"),
  btnResetTheme: document.getElementById("btn-reset-theme"),
  settingsForm: document.getElementById("settings-form"),
  settingsCurrentMode: document.getElementById("settings-current-mode"),
  settingsModeDetail: document.getElementById("settings-mode-detail"),
  inputGmapsKey: document.getElementById("input-gmaps-key"),
  inputGmapsMapId: document.getElementById("input-gmaps-mapid"),
  btnSaveGmapsKey: document.getElementById("btn-save-gmaps-key"),
  btnClearGmapsKey: document.getElementById("btn-clear-gmaps-key"),
  btnCopyConfigSnippet: document.getElementById("btn-copy-config-snippet"),
  configSnippetCode: document.getElementById("config-snippet-code"),

  toastContainer: document.getElementById("toast-container"),
};

// ---------------------------------------------------------------------------
// Application State
// ---------------------------------------------------------------------------

const state = {
  repoDataset: normalizeDataset({ trips: [], pins: [] }),
  dataset: normalizeDataset({ trips: [], pins: [] }),
  filteredPins: [],
  filters: {
    query: "",
    tripId: "all",
    author: "all",
    mediaType: "all",
  },
  groupMode: "chronological",
  mapStyle: "roadmap",
  selectedPinId: null,
  drawerOpen: window.innerWidth > 860,
  mapStatus: { mode: "demo", reason: "no-api-key", error: "" },
  activeTheme: getThemeById(DEFAULT_THEME_ID),
  activePickSession: null,
};

let mapController = null;
let pinViewer = null;
let pinEditor = null;

// ---------------------------------------------------------------------------
// Toast Notifications
// ---------------------------------------------------------------------------

function showToast(message, variant = "info", durationMs = 4500, { replaceKey = "" } = {}) {
  if (replaceKey) {
    dom.toastContainer.querySelectorAll(`[data-toast-key="${replaceKey}"]`).forEach((el) => el.remove());
  }
  const toast = document.createElement("div");
  toast.className = `toast ${variant === "error" ? "toast--error" : variant === "success" ? "toast--success" : ""}`;
  toast.setAttribute("role", variant === "error" ? "alert" : "status");
  if (replaceKey) toast.setAttribute("data-toast-key", replaceKey);

  const textSpan = document.createElement("span");
  textSpan.textContent = message;

  const closeBtn = document.createElement("button");
  closeBtn.type = "button";
  closeBtn.className = "toast__close";
  closeBtn.setAttribute("aria-label", "Dismiss notification");
  closeBtn.textContent = "×";
  closeBtn.addEventListener("click", () => toast.remove());

  toast.append(textSpan, closeBtn);
  dom.toastContainer.appendChild(toast);

  if (durationMs > 0) {
    window.setTimeout(() => {
      toast.remove();
    }, durationMs);
  }
}

// ---------------------------------------------------------------------------
// Derived Data & UI Helpers
// ---------------------------------------------------------------------------

function buildTripColorMap(trips) {
  const colorMap = {};
  for (const trip of trips || []) {
    if (trip?.id && trip?.color) {
      colorMap[trip.id] = trip.color;
    }
  }
  return colorMap;
}

function getUniqueAuthors(pins) {
  const set = new Set();
  for (const pin of pins || []) {
    if (pin.author) set.add(pin.author);
  }
  return Array.from(set).sort((a, b) => a.localeCompare(b));
}

function hasActiveFilters() {
  return Boolean(
    state.filters.query.trim() ||
      state.filters.tripId !== "all" ||
      state.filters.author !== "all" ||
      state.filters.mediaType !== "all"
  );
}

function sortPinsChronologically(pins) {
  return [...pins].sort((a, b) => {
    const da = a.date || "";
    const db = b.date || "";
    if (da !== db) return db.localeCompare(da);
    return (a.title || "").localeCompare(b.title || "");
  });
}

function setDrawerOpen(open) {
  state.drawerOpen = Boolean(open);
  dom.journalDrawer.classList.toggle("is-open", state.drawerOpen);
  dom.appMain.classList.toggle("is-drawer-open", state.drawerOpen);
  dom.btnToggleDrawer.setAttribute("aria-expanded", state.drawerOpen ? "true" : "false");
}

function updateDraftBar() {
  const activeDraft = hasLocalDraft();
  dom.draftBar.hidden = !activeDraft;
}

// ---------------------------------------------------------------------------
// Map Status Banner & Settings Sync
// ---------------------------------------------------------------------------

function updateMapStatusUI(status) {
  const prevError = state.mapStatus?.error || "";
  state.mapStatus = {
    mode: status?.mode === "google-maps" ? "google-maps" : "demo",
    reason: status?.reason || "",
    error: status?.error || "",
  };

  if (state.mapStatus.mode === "google-maps") {
    dom.mapStatusBanner.hidden = true;
    dom.mapStatusBanner.classList.remove("is-error");
  } else {
    dom.mapStatusBanner.hidden = false;
    const isAuthOrLoadErr =
      state.mapStatus.reason === "auth-failure" || state.mapStatus.reason === "load-error";

    dom.mapStatusBanner.classList.toggle("is-error", isAuthOrLoadErr);

    if (isAuthOrLoadErr) {
      dom.mapStatusText.textContent = "Google Maps auth failed · Demo Map active";
      dom.mapStatusBanner.setAttribute(
        "aria-label",
        "Google Maps authentication failed. Click to update your API key."
      );
      if (state.mapStatus.error && state.mapStatus.error !== prevError) {
        showToast(state.mapStatus.error, "error", 7000);
      }
    } else if (state.mapStatus.reason === "offline-fallback") {
      dom.mapStatusText.textContent = "Demo Map (Offline) · Add Google Maps API key";
    } else {
      dom.mapStatusText.textContent = "Demo Map · Add Google Maps API key";
      dom.mapStatusBanner.setAttribute(
        "aria-label",
        "Demo Map active. Click to add Google Maps API key."
      );
    }
  }

  refreshSettingsModalStatus();
}

function refreshSettingsModalStatus() {
  if (state.mapStatus.mode === "google-maps") {
    dom.settingsCurrentMode.textContent = "Google Maps Active";
    dom.settingsCurrentMode.className = "badge badge--success";
    dom.settingsModeDetail.textContent =
      "Connected to Google Maps JavaScript API with custom HTML photo & ACL pins.";
  } else if (state.mapStatus.error) {
    dom.settingsCurrentMode.textContent = "Demo Map (Fallback)";
    dom.settingsCurrentMode.className = "badge badge--warm";
    dom.settingsModeDetail.textContent = state.mapStatus.error;
  } else {
    dom.settingsCurrentMode.textContent = "Demo Map";
    dom.settingsCurrentMode.className = "badge badge--warm";
    dom.settingsModeDetail.textContent =
      "Showing interactive Demo Map tiles. Paste an HTTP-referrer-restricted Google Maps API key below to switch live to Google Maps.";
  }
}

function updateConfigSnippetPreview() {
  const key = dom.inputGmapsKey.value.trim() || getEffectiveApiKey();
  const mapId = dom.inputGmapsMapId.value.trim() || getEffectiveMapId();
  dom.configSnippetCode.textContent = buildConfigSnippet(key, mapId);
}

function renderThemePicker() {
  if (!dom.themeGrid) return;
  const activeId = state.activeTheme?.id || DEFAULT_THEME_ID;
  dom.themeGrid.innerHTML = THEMES.map((theme) => {
    const isActive = theme.id === activeId;
    const swatches = (theme.swatches || [])
      .map((hex) => `<span class="theme-card__dot" style="--swatch: ${escapeHtml(hex)}"></span>`)
      .join("");
    return `
      <button
        type="button"
        class="theme-card ${isActive ? "is-active" : ""}"
        data-theme-id="${escapeHtml(theme.id)}"
        aria-pressed="${isActive ? "true" : "false"}"
      >
        <span class="theme-card__top">
          <span class="theme-card__swatches" aria-hidden="true">${swatches}</span>
          <span class="theme-card__check" aria-hidden="true">✓</span>
        </span>
        <span class="theme-card__name">${escapeHtml(theme.name)}</span>
        <span class="theme-card__tagline">${escapeHtml(theme.tagline)}</span>
      </button>
    `;
  }).join("");

  if (dom.btnResetTheme) {
    dom.btnResetTheme.disabled = activeId === DEFAULT_THEME_ID;
  }
}

function selectTheme(themeId, { persist = true, notify = false } = {}) {
  const theme = applyTheme(themeId);
  state.activeTheme = theme;
  if (persist) {
    setStoredThemeId(theme.id);
  }
  mapController?.setCustomMapStyles?.(theme.googleMapsStyles);
  renderThemePicker();
  if (notify) {
    showToast(`Theme switched to ${theme.name}.`, "success", 2400, { replaceKey: "theme-switch" });
  }
  return theme;
}

function openSettingsModal({ focusThemes = false } = {}) {
  dom.inputGmapsKey.value = getStoredApiKey();
  dom.inputGmapsMapId.value = getStoredMapId();
  renderThemePicker();
  refreshSettingsModalStatus();
  updateConfigSnippetPreview();
  dom.settingsBackdrop.hidden = false;
  dom.settingsBackdrop.setAttribute("aria-hidden", "false");

  const modalBody = dom.settingsModal.querySelector(".modal-body");
  if (focusThemes && dom.themePickerSection) {
    if (modalBody) modalBody.scrollTop = 0;
    const activeCard = dom.themeGrid?.querySelector(".theme-card.is-active") || dom.themeGrid?.querySelector(".theme-card");
    activeCard?.focus();
  } else {
    dom.inputGmapsKey.focus();
  }
}

function closeSettingsModal() {
  if (dom.settingsBackdrop.hidden) return;
  dom.settingsBackdrop.hidden = true;
  dom.settingsBackdrop.setAttribute("aria-hidden", "true");
}

// ---------------------------------------------------------------------------
// Filters & Dropdown Population
// ---------------------------------------------------------------------------

function populateFilterControls() {
  const currentTrip = state.filters.tripId;
  const currentAuthor = state.filters.author;

  // Trip dropdown
  const tripOptions = [
    '<option value="all">All trips</option>',
    ...state.dataset.trips.map(
      (t) => `<option value="${escapeHtml(t.id)}">${escapeHtml(t.name)}</option>`
    ),
  ];
  dom.filterTrip.innerHTML = tripOptions.join("");
  dom.filterTrip.value = state.dataset.trips.some((t) => t.id === currentTrip)
    ? currentTrip
    : "all";
  state.filters.tripId = dom.filterTrip.value;

  // Author dropdown
  const authors = getUniqueAuthors(state.dataset.pins);
  const authorOptions = [
    '<option value="all">All friends</option>',
    ...authors.map((a) => `<option value="${escapeHtml(a)}">${escapeHtml(a)}</option>`),
  ];
  dom.filterAuthor.innerHTML = authorOptions.join("");
  dom.filterAuthor.value = authors.includes(currentAuthor) ? currentAuthor : "all";
  state.filters.author = dom.filterAuthor.value;

  // Journal Trip Dropdown inside Drawer
  renderJournalTripFilter();
}

function renderJournalTripFilter() {
  if (!dom.journalTripRow || !dom.journalTripFilter) return;

  if (!state.dataset.trips.length) {
    dom.journalTripRow.hidden = true;
    dom.journalTripFilter.innerHTML = '<option value="all">All trips</option>';
    dom.journalTripFilter.value = "all";
    if (dom.journalTripDot) {
      dom.journalTripDot.classList.add("is-neutral");
      dom.journalTripDot.style.removeProperty("--trip-color");
    }
    return;
  }

  dom.journalTripRow.hidden = false;

  const countsByTrip = new Map();
  for (const pin of state.dataset.pins) {
    if (!pin?.tripId) continue;
    countsByTrip.set(pin.tripId, (countsByTrip.get(pin.tripId) || 0) + 1);
  }

  const options = [
    `<option value="all">All trips (${state.dataset.pins.length})</option>`,
    ...state.dataset.trips.map((trip) => {
      const count = countsByTrip.get(trip.id) || 0;
      return `<option value="${escapeHtml(trip.id)}">${escapeHtml(trip.name)} (${count})</option>`;
    }),
  ];
  dom.journalTripFilter.innerHTML = options.join("");

  const hasCurrent = state.dataset.trips.some((t) => t.id === state.filters.tripId);
  const effectiveTripId = hasCurrent ? state.filters.tripId : "all";
  dom.journalTripFilter.value = effectiveTripId;

  if (dom.journalTripDot) {
    if (effectiveTripId === "all") {
      dom.journalTripDot.classList.add("is-neutral");
      dom.journalTripDot.style.removeProperty("--trip-color");
    } else {
      const activeTrip = state.dataset.trips.find((t) => t.id === effectiveTripId);
      dom.journalTripDot.classList.remove("is-neutral");
      dom.journalTripDot.style.setProperty("--trip-color", activeTrip?.color || "#D46A4C");
    }
  }
}

// ---------------------------------------------------------------------------
// Journal Rendering
// ---------------------------------------------------------------------------

function buildAclThumbHtml(media, tripColor) {
  const isPrivate = media.hasPrivateVideo || media.isAclOnly;
  let svg;
  let label;

  if (media.hasPrivateVideo) {
    svg = `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="11" width="18" height="11" rx="2"></rect><path d="M7 11V7a5 5 0 0 1 10 0v4"></path></svg>`;
    label = "Private";
  } else if (media.hasVideos) {
    svg = `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2.5" y="4.5" width="19" height="15" rx="2.5"></rect><polygon points="10,9 15,12 10,15" fill="currentColor" stroke="none"></polygon></svg>`;
    label = "Video";
  } else if (media.hasAlbums) {
    svg = `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2.5"></rect><circle cx="9" cy="10.5" r="1.5" fill="currentColor" stroke="none"></circle><path d="M21 16l-5-4.5L9 19"></path></svg>`;
    label = "Album";
  } else {
    svg = `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"></path><circle cx="12" cy="10" r="3"></circle></svg>`;
    label = "ACL";
  }

  return `
    <div class="journal-card__acl-thumb ${isPrivate ? "journal-card__acl-thumb--private" : ""}" style="--trip-color: ${escapeHtml(tripColor)}">
      ${svg}
      <span class="journal-card__acl-tag">${label}</span>
    </div>
  `;
}

function renderJournalCard(pin, tripMap) {
  const trip = tripMap.get(pin.tripId);
  const tripColor = trip?.color || "#D46A4C";
  const media = getPinMediaTypes(pin);
  const isSelected = state.selectedPinId === pin.id;
  const thumbSrc = safeMediaSrc(pin.thumbnail);

  const badges = [];
  if (media.hasPrivateVideo) {
    badges.push(`<span class="media-chip media-chip--private" title="Private YouTube video">Private</span>`);
  } else if (media.isAclOnly) {
    badges.push(`<span class="media-chip media-chip--private" title="ACL-protected pin">ACL</span>`);
  }
  if (media.hasUnlistedVideo || (media.hasVideos && !media.hasPrivateVideo)) {
    badges.push(`<span class="media-chip media-chip--video" title="Includes video">Video</span>`);
  }
  if (media.hasAlbums) {
    badges.push(`<span class="media-chip media-chip--album" title="Linked shared album">Album</span>`);
  }
  if (media.hasPhotos && badges.length < 2) {
    badges.push(`<span class="media-chip" title="Photo previews">${pin.photos.length} photo${pin.photos.length === 1 ? "" : "s"}</span>`);
  }

  const bylineParts = [pin.author, formatShortDate(pin.date)].filter(Boolean).join(" · ");

  return `
    <button
      type="button"
      class="journal-card ${isSelected ? "is-selected" : ""}"
      data-pin-id="${escapeHtml(pin.id)}"
      role="listitem"
      style="--trip-color: ${escapeHtml(tripColor)}"
    >
      <div class="journal-card__thumb-wrap">
        ${
          thumbSrc
            ? `<img class="journal-card__thumb" src="${escapeHtml(thumbSrc)}" alt="" loading="lazy" data-fallback-acl="true" />`
            : buildAclThumbHtml(media, tripColor)
        }
      </div>
      <div class="journal-card__body">
        <div>
          <h3 class="journal-card__title">${escapeHtml(pin.title)}</h3>
          <p class="journal-card__location">${escapeHtml(pin.location || "Pinned location")}</p>
        </div>
        <div class="journal-card__footer">
          <span class="journal-card__byline">
            <span class="journal-card__trip-dot" aria-hidden="true"></span>
            <span class="journal-card__byline-text" title="${escapeHtml(bylineParts || trip?.name || "Travel memory")}">${escapeHtml(bylineParts || trip?.name || "Travel memory")}</span>
          </span>
          <span class="journal-card__badges">${badges.slice(0, 2).join("")}</span>
        </div>
      </div>
    </button>
  `;
}

function renderJournal() {
  const totalCount = state.dataset.pins.length;
  const shownCount = state.filteredPins.length;
  const tripCount = state.dataset.trips.length;
  const filtered = hasActiveFilters();

  if (totalCount === 0) {
    dom.journalCount.textContent = "No memories pinned yet";
  } else if (filtered) {
    dom.journalCount.textContent = `${shownCount} of ${totalCount} ${totalCount === 1 ? "memory" : "memories"}`;
  } else {
    dom.journalCount.textContent = `${totalCount} ${totalCount === 1 ? "memory" : "memories"} · ${tripCount} ${tripCount === 1 ? "trip" : "trips"}`;
  }

  dom.btnResetFilters.hidden = !filtered;
  dom.mobileFilterDot.hidden = !filtered;
  dom.btnClearSearch.hidden = !state.filters.query;

  if (totalCount === 0) {
    dom.journalList.innerHTML = `
      <div class="empty-state empty-state--welcome">
        <div class="empty-state__icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">
            <circle cx="12" cy="12" r="9.2"></circle>
            <path d="M12 2.8v2.2M12 19v2.2M2.8 12H5M19 12h2.2" stroke-opacity="0.65"></path>
            <polygon points="15.8,8.2 13.7,13.7 8.2,15.8 10.3,10.3" fill="currentColor" fill-opacity="0.2"></polygon>
            <circle cx="12" cy="12" r="1.25" fill="currentColor"></circle>
          </svg>
        </div>
        <h3 class="empty-state__title">Your travel atlas is ready</h3>
        <p class="empty-state__desc">
          Start pinning places you’ve explored — drop a geotagged JPEG to auto-fill GPS &amp; date, pick spots right on the map, or link shared Google Photos albums and YouTube clips.
        </p>
        <button type="button" id="empty-add-pin-btn" class="btn btn--primary">
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true">
            <line x1="12" y1="5" x2="12" y2="19"></line>
            <line x1="5" y1="12" x2="19" y2="12"></line>
          </svg>
          Add Your First Pin
        </button>
        <p class="empty-state__hint">
          Importing a folder of photos? Run <code>python3 scripts/import_photos.py</code> locally to populate <code>data/pins.json</code>.
        </p>
      </div>
    `;
    return;
  }

  if (shownCount === 0) {
    dom.journalList.innerHTML = `
      <div class="journal-empty">
        <h3 class="journal-empty__title">No memories match these filters</h3>
        <p class="journal-empty__text">Try clearing a filter or pin a brand new spot on the atlas.</p>
        ${
          filtered
            ? `<button type="button" class="btn btn--secondary btn--sm" data-action="empty-reset-filters">Reset all filters</button>`
            : ""
        }
      </div>
    `;
    return;
  }

  const tripMap = new Map(state.dataset.trips.map((t) => [t.id, t]));
  const sorted = sortPinsChronologically(state.filteredPins);

  if (state.groupMode === "trip") {
    const groups = new Map();
    for (const trip of state.dataset.trips) {
      groups.set(trip.id, { trip, pins: [] });
    }
    const unassigned = [];

    for (const pin of sorted) {
      if (groups.has(pin.tripId)) {
        groups.get(pin.tripId).pins.push(pin);
      } else {
        unassigned.push(pin);
      }
    }

    const parts = [];
    for (const { trip, pins } of groups.values()) {
      if (!pins.length) continue;
      parts.push(`
        <div class="journal-group-heading" style="--trip-color: ${escapeHtml(trip.color || "#D46A4C")}">
          <span class="journal-group-heading__dot" aria-hidden="true"></span>
          <span>${escapeHtml(trip.name)} (${pins.length})</span>
        </div>
      `);
      parts.push(...pins.map((p) => renderJournalCard(p, tripMap)));
    }

    if (unassigned.length) {
      parts.push(`
        <div class="journal-group-heading">
          <span class="journal-group-heading__dot" aria-hidden="true"></span>
          <span>Other Memories (${unassigned.length})</span>
        </div>
      `);
      parts.push(...unassigned.map((p) => renderJournalCard(p, tripMap)));
    }

    dom.journalList.innerHTML = parts.join("");
  } else {
    dom.journalList.innerHTML = sorted.map((p) => renderJournalCard(p, tripMap)).join("");
  }

  // Safely fall back broken thumbnails in cards to ACL emblem
  dom.journalList.querySelectorAll('img[data-fallback-acl="true"]').forEach((img) => {
    img.addEventListener(
      "error",
      () => {
        const card = img.closest(".journal-card");
        const pinId = card?.getAttribute("data-pin-id");
        const pin = state.filteredPins.find((p) => p.id === pinId);
        const wrap = img.closest(".journal-card__thumb-wrap");
        if (wrap && pin) {
          const tripColor = tripMap.get(pin.tripId)?.color || "#D46A4C";
          wrap.innerHTML = buildAclThumbHtml(getPinMediaTypes(pin), tripColor);
        }
      },
      { once: true }
    );
  });
}

// ---------------------------------------------------------------------------
// Core Filter / Selection / Mutation Orchestration
// ---------------------------------------------------------------------------

function applyFilters({ fitMap = false } = {}) {
  state.filteredPins = filterPins(state.dataset.pins, state.filters);
  const tripColorMap = buildTripColorMap(state.dataset.trips);

  if (mapController) {
    mapController.setPins(state.filteredPins, tripColorMap);
    if (state.selectedPinId) {
      const stillVisible = state.filteredPins.some((p) => p.id === state.selectedPinId);
      mapController.selectPin(stillVisible ? state.selectedPinId : null);
    }
    if (fitMap) {
      mapController.fitToPins(state.filteredPins);
    }
  }

  renderJournalTripFilter();
  renderJournal();
}

function resetFilters() {
  state.filters = { query: "", tripId: "all", author: "all", mediaType: "all" };
  dom.filterSearch.value = "";
  dom.filterTrip.value = "all";
  dom.filterAuthor.value = "all";
  dom.filterMedia.value = "all";
  applyFilters({ fitMap: true });
}

function openPinDetail(pin, { pan = true } = {}) {
  if (!pin) return;
  state.selectedPinId = pin.id;
  mapController?.selectPin(pin.id);
  if (pan) {
    mapController?.panToPin(pin, 11);
  }

  // Highlight selected card in journal
  dom.journalList.querySelectorAll(".journal-card").forEach((card) => {
    card.classList.toggle("is-selected", card.getAttribute("data-pin-id") === pin.id);
  });

  if (window.innerWidth <= 860 && state.drawerOpen) {
    setDrawerOpen(false);
  }

  const orderedList = sortPinsChronologically(state.filteredPins);
  pinViewer.open(pin, {
    pins: orderedList,
    trips: state.dataset.trips,
  });
}

function persistDraftAndRefresh(nextDataset, { focusPinId = null, toastMessage = "" } = {}) {
  state.dataset = normalizeDataset({
    ...nextDataset,
    updatedAt: new Date().toISOString().slice(0, 10),
  });
  saveDraft(state.dataset);
  updateDraftBar();
  populateFilterControls();
  applyFilters();

  if (focusPinId) {
    const saved = state.dataset.pins.find((p) => p.id === focusPinId);
    if (saved) {
      state.selectedPinId = saved.id;
      mapController?.selectPin(saved.id);
      mapController?.panToPin(saved, 11);
    }
  }

  if (toastMessage) {
    showToast(toastMessage, "success");
  }
}

// ---------------------------------------------------------------------------
// Pick-Location Mode Coordination
// ---------------------------------------------------------------------------

function startPickLocation(session) {
  state.activePickSession = session;
  dom.appMain.classList.add("is-picking");
  dom.pickLocationBanner.hidden = false;
  mapController?.setPickLocationMode(true, (coords) => {
    completePickLocation(coords);
  });
}

function completePickLocation(coords) {
  const session = state.activePickSession;
  state.activePickSession = null;
  dom.appMain.classList.remove("is-picking");
  dom.pickLocationBanner.hidden = true;
  mapController?.setPickLocationMode(false);
  session?.onPicked?.(coords);
}

function cancelPickLocation() {
  const session = state.activePickSession;
  if (!session) return;
  state.activePickSession = null;
  dom.appMain.classList.remove("is-picking");
  dom.pickLocationBanner.hidden = true;
  mapController?.setPickLocationMode(false);
  session.onCancelled?.();
}

// ---------------------------------------------------------------------------
// Event Wiring
// ---------------------------------------------------------------------------

function bindEvents() {
  // Brand reset
  dom.brandHome.addEventListener("click", (event) => {
    event.preventDefault();
    resetFilters();
  });

  // Drawer toggle
  dom.btnToggleDrawer.addEventListener("click", () => {
    setDrawerOpen(!state.drawerOpen);
  });
  dom.btnCloseDrawer.addEventListener("click", () => {
    setDrawerOpen(false);
  });

  // Mobile filter panel toggle
  dom.btnMobileFilters.addEventListener("click", () => {
    const isOpen = dom.topBar.classList.toggle("is-filters-open");
    dom.appMain.classList.toggle("is-mobile-filters-open", isOpen);
    dom.btnMobileFilters.setAttribute("aria-expanded", isOpen ? "true" : "false");
  });

  // Filters
  dom.filterSearch.addEventListener("input", () => {
    state.filters.query = dom.filterSearch.value;
    applyFilters();
  });
  dom.btnClearSearch.addEventListener("click", () => {
    dom.filterSearch.value = "";
    state.filters.query = "";
    applyFilters();
    dom.filterSearch.focus();
  });
  dom.filterTrip.addEventListener("change", () => {
    state.filters.tripId = dom.filterTrip.value;
    applyFilters({ fitMap: true });
  });
  dom.filterAuthor.addEventListener("change", () => {
    state.filters.author = dom.filterAuthor.value;
    applyFilters({ fitMap: true });
  });
  dom.filterMedia.addEventListener("change", () => {
    state.filters.mediaType = dom.filterMedia.value;
    applyFilters();
  });
  dom.btnResetFilters.addEventListener("click", resetFilters);

  // Journal Trip Dropdown in Drawer (bidirectionally synced with #filter-trip)
  dom.journalTripFilter?.addEventListener("change", () => {
    const tripId = dom.journalTripFilter.value || "all";
    state.filters.tripId = tripId;
    dom.filterTrip.value = tripId;
    applyFilters({ fitMap: true });
  });

  // Journal Group Mode (Chronological vs By Trip)
  [dom.btnGroupChronological, dom.btnGroupTrip].forEach((btn) => {
    btn.addEventListener("click", () => {
      const mode = btn.getAttribute("data-group-mode") || "chronological";
      state.groupMode = mode;
      dom.btnGroupChronological.classList.toggle("is-active", mode === "chronological");
      dom.btnGroupChronological.setAttribute("aria-pressed", mode === "chronological" ? "true" : "false");
      dom.btnGroupTrip.classList.toggle("is-active", mode === "trip");
      dom.btnGroupTrip.setAttribute("aria-pressed", mode === "trip" ? "true" : "false");
      renderJournal();
    });
  });

  // Journal card clicks, welcome CTA, & empty reset button
  dom.journalList.addEventListener("click", (event) => {
    if (event.target.closest("#empty-add-pin-btn")) {
      pinViewer.close();
      pinEditor.openCreate({
        trips: state.dataset.trips,
        authors: getUniqueAuthors(state.dataset.pins),
        tripPalette: state.activeTheme?.tripPalette,
      });
      return;
    }
    if (event.target.closest('[data-action="empty-reset-filters"]')) {
      resetFilters();
      return;
    }
    const card = event.target.closest(".journal-card");
    if (!card) return;
    const pinId = card.getAttribute("data-pin-id");
    const pin = state.filteredPins.find((p) => p.id === pinId);
    if (pin) {
      openPinDetail(pin, { pan: true });
    }
  });

  // Fit All
  dom.btnFitAll.addEventListener("click", () => {
    mapController?.fitToPins(state.filteredPins);
  });

  // Add Pin
  dom.btnAddPin.addEventListener("click", () => {
    pinViewer.close();
    pinEditor.openCreate({
      trips: state.dataset.trips,
      authors: getUniqueAuthors(state.dataset.pins),
      tripPalette: state.activeTheme?.tripPalette,
    });
  });

  // Map Style Switcher
  dom.mapStyleSwitcher.addEventListener("click", (event) => {
    const btn = event.target.closest("[data-map-style]");
    if (!btn) return;
    const style = btn.getAttribute("data-map-style") || "roadmap";
    state.mapStyle = style;
    dom.mapStyleSwitcher.querySelectorAll("[data-map-style]").forEach((el) => {
      const active = el === btn;
      el.classList.toggle("is-active", active);
      el.setAttribute("aria-pressed", active ? "true" : "false");
    });
    mapController?.setMapStyle(style);
  });

  // Demo Map Status Pill, Quick Theme Button, & Settings Button
  dom.mapStatusBanner.addEventListener("click", () => openSettingsModal({ focusThemes: false }));
  dom.themeBtn?.addEventListener("click", () => openSettingsModal({ focusThemes: true }));
  dom.btnSettings.addEventListener("click", () => openSettingsModal({ focusThemes: false }));
  dom.btnCloseSettings.addEventListener("click", closeSettingsModal);
  dom.settingsBackdrop.addEventListener("click", (event) => {
    if (event.target === dom.settingsBackdrop) closeSettingsModal();
  });

  // Watercolor Theme Picker inside Settings Modal
  dom.themeGrid?.addEventListener("click", (event) => {
    const card = event.target.closest(".theme-card[data-theme-id]");
    if (!card) return;
    const themeId = card.getAttribute("data-theme-id");
    if (themeId) {
      selectTheme(themeId, { persist: true, notify: true });
    }
  });

  dom.btnResetTheme?.addEventListener("click", () => {
    selectTheme(DEFAULT_THEME_ID, { persist: true, notify: true });
  });

  dom.inputGmapsKey.addEventListener("input", updateConfigSnippetPreview);
  dom.inputGmapsMapId.addEventListener("input", updateConfigSnippetPreview);

  dom.settingsForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const key = dom.inputGmapsKey.value.trim();
    const mapId = dom.inputGmapsMapId.value.trim();

    setStoredApiKey(key);
    setStoredMapId(mapId);
    updateConfigSnippetPreview();

    if (!key) {
      await mapController?.reloadWithApiKey("", "");
      showToast("Switched to Demo Map mode.", "info");
      closeSettingsModal();
      return;
    }

    dom.btnSaveGmapsKey.disabled = true;
    dom.btnSaveGmapsKey.textContent = "Activating Google Maps…";
    try {
      const result = await mapController?.reloadWithApiKey(key, mapId);
      if (result?.mode === "google-maps") {
        showToast("Google Maps activated!", "success");
        closeSettingsModal();
      } else {
        refreshSettingsModalStatus();
      }
    } finally {
      dom.btnSaveGmapsKey.disabled = false;
      dom.btnSaveGmapsKey.textContent = "Save & Activate Google Maps";
    }
  });

  dom.btnClearGmapsKey.addEventListener("click", async () => {
    setStoredApiKey("");
    setStoredMapId("");
    dom.inputGmapsKey.value = "";
    dom.inputGmapsMapId.value = "";
    updateConfigSnippetPreview();
    await mapController?.reloadWithApiKey("", "");
    refreshSettingsModalStatus();
    showToast("API key cleared — running in Demo Map mode.", "info");
  });

  dom.btnCopyConfigSnippet.addEventListener("click", async () => {
    const ok = await copyTextToClipboard(dom.configSnippetCode.textContent || "");
    showToast(ok ? "Copied js/config.js snippet to clipboard." : "Could not access clipboard.", ok ? "success" : "error");
  });

  // Pick Location cancel button & Escape
  dom.btnCancelPick.addEventListener("click", cancelPickLocation);
  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    if (state.activePickSession) {
      cancelPickLocation();
    } else if (!dom.settingsBackdrop.hidden) {
      closeSettingsModal();
    }
  });

  // Draft Bar Actions
  dom.btnExportJson.addEventListener("click", () => {
    const json = exportDatasetJson(state.dataset);
    const blob = new Blob([json], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "pins.json";
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast("Downloaded pins.json — commit it to data/pins.json for GitHub Pages.", "success");
  });

  dom.btnCopyJson.addEventListener("click", async () => {
    const json = exportDatasetJson(state.dataset);
    const ok = await copyTextToClipboard(json);
    showToast(ok ? "Copied updated pins.json to clipboard." : "Clipboard copy failed.", ok ? "success" : "error");
  });

  dom.btnResetDraft.addEventListener("click", () => {
    clearDraft();
    state.dataset = cloneDataset(state.repoDataset);
    state.selectedPinId = null;
    pinViewer.close();
    updateDraftBar();
    populateFilterControls();
    applyFilters({ fitMap: true });
    showToast("Local draft discarded — restored repository dataset.", "info");
  });
}

// ---------------------------------------------------------------------------
// Bootstrap
// ---------------------------------------------------------------------------

async function init() {
  if (APP_CONFIG.siteTitle) {
    dom.siteTitle.textContent = APP_CONFIG.siteTitle;
  }

  // Apply active watercolor theme immediately on startup (?theme= -> localStorage -> totoro-meadow)
  state.activeTheme = applyTheme(getEffectiveThemeId());
  renderThemePicker();

  // Initial drawer state & default watercolor map-style hook
  dom.mapCanvas.dataset.mapStyle = state.mapStyle;
  setDrawerOpen(state.drawerOpen);

  // Instantiate Pin Viewer & Pin Studio Editor
  pinViewer = createPinViewer({
    backdropEl: dom.pinViewerBackdrop,
    modalEl: dom.pinViewerModal,
    lightboxEl: dom.photoLightbox,
    onEdit: (pin) => {
      pinEditor.openEdit(pin, {
        trips: state.dataset.trips,
        authors: getUniqueAuthors(state.dataset.pins),
        tripPalette: state.activeTheme?.tripPalette,
      });
    },
    onNavigate: (nextPin) => {
      openPinDetail(nextPin, { pan: true });
    },
    onClose: () => {
      state.selectedPinId = null;
      mapController?.selectPin(null);
      dom.journalList.querySelectorAll(".journal-card.is-selected").forEach((el) => {
        el.classList.remove("is-selected");
      });
    },
  });

  pinEditor = createPinEditor({
    backdropEl: dom.pinEditorBackdrop,
    modalEl: dom.pinEditorModal,
    onStartPickLocation: startPickLocation,
    onSave: ({ pin, newTrip, isEdit }) => {
      const nextTrips = newTrip
        ? [...state.dataset.trips, newTrip]
        : [...state.dataset.trips];

      const nextPins = isEdit
        ? state.dataset.pins.map((p) => (p.id === pin.id ? pin : p))
        : [pin, ...state.dataset.pins];

      persistDraftAndRefresh(
        { ...state.dataset, trips: nextTrips, pins: nextPins },
        {
          focusPinId: pin.id,
          toastMessage: isEdit
            ? `Updated "${pin.title}" in local draft.`
            : `Pinned "${pin.title}" to local draft.`,
        }
      );
    },
    onDelete: (pinId, pinTitle) => {
      const nextPins = state.dataset.pins.filter((p) => p.id !== pinId);
      state.selectedPinId = null;
      persistDraftAndRefresh(
        { ...state.dataset, pins: nextPins },
        { toastMessage: `Removed "${pinTitle}" from local draft.` }
      );
    },
  });

  bindEvents();

  // Load repository dataset (and apply local draft if present)
  try {
    state.repoDataset = await loadDataset(APP_CONFIG.dataUrl);
  } catch (err) {
    showToast(`Could not load ${APP_CONFIG.dataUrl}: ${err.message}`, "error", 7000);
    state.repoDataset = normalizeDataset({ trips: [], pins: [] });
  }

  const draft = hasLocalDraft() ? loadDraft() : null;
  state.dataset = draft ? cloneDataset(draft) : cloneDataset(state.repoDataset);
  updateDraftBar();
  populateFilterControls();
  state.filteredPins = filterPins(state.dataset.pins, state.filters);
  renderJournal();

  // Initialize Map Engine
  try {
    mapController = await createMapController(dom.mapCanvas, {
      apiKey: getEffectiveApiKey(),
      mapId: getEffectiveMapId(),
      center: APP_CONFIG.defaultCenter,
      zoom: APP_CONFIG.defaultZoom,
      tripColorMap: buildTripColorMap(state.dataset.trips),
      customMapStyles: state.activeTheme?.googleMapsStyles,
      onPinClick: (pin) => {
        openPinDetail(pin, { pan: false });
      },
      onStatusChange: (status) => {
        updateMapStatusUI(status);
      },
    });

    mapController.setPins(state.filteredPins, buildTripColorMap(state.dataset.trips));
    if (state.filteredPins.length > 0) {
      mapController.fitToPins(state.filteredPins);
    }
  } catch (err) {
    showToast(`Map failed to initialize: ${err.message}`, "error", 8000);
  }
}

init();
