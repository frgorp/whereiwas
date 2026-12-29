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
  getStoredPhotosClientId,
  setStoredPhotosClientId,
  getEffectivePhotosClientId,
  getStoredFirebaseConfig,
  setStoredFirebaseConfig,
  getEffectiveFirebaseConfig,
  isFirebaseConfigured,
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
  sanitizePinForStorage,
  sanitizeTripForStorage,
} from "./data.js";

import { createMapController } from "./map-engine.js";
import { createPinViewer } from "./pin-viewer.js";
import { createPinEditor } from "./pin-editor.js";
import { createFirebaseStore } from "./firebase-store.js";
import { createPhotosPickerClient } from "./photos-picker.js";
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
  const lower = trimmed.toLowerCase();
  if (lower.startsWith("javascript:") || lower.startsWith("vbscript:")) return "";
  if (lower.startsWith("data:")) {
    return lower.startsWith("data:image/") ? trimmed : "";
  }
  return trimmed;
}

function isDemoQueryEnabled() {
  try {
    return new URLSearchParams(window.location.search).get("demo") === "1";
  } catch {
    return false;
  }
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

function buildConfigSnippet({
  apiKey = "",
  mapId = "",
  photosClientId = "",
  firebase = {},
} = {}) {
  const esc = (val) => String(val || "").replaceAll('"', '\\"');
  const safeKey = esc(apiKey || "YOUR_HTTP_REFERRER_RESTRICTED_KEY");
  const safeMapId = esc(mapId || "");
  const safePhotosId = esc(photosClientId || "");
  const fb = {
    apiKey: esc(firebase?.apiKey || ""),
    authDomain: esc(firebase?.authDomain || ""),
    projectId: esc(firebase?.projectId || ""),
    appId: esc(firebase?.appId || ""),
  };
  return `// js/config.js — commit with HTTP-referrer-restricted browser keys (never secrets)
export const APP_CONFIG = {
  siteTitle: "${esc(APP_CONFIG.siteTitle)}",
  siteSubtitle: "${esc(APP_CONFIG.siteSubtitle)}",
  googleMapsApiKey: "${safeKey}",
  googleMapsMapId: "${safeMapId}",
  googlePhotosClientId: "${safePhotosId}",
  firebase: {
    apiKey: "${fb.apiKey}",
    authDomain: "${fb.authDomain}",
    projectId: "${fb.projectId}",
    appId: "${fb.appId}",
  },
  defaultCenter: { lat: ${APP_CONFIG.defaultCenter.lat}, lng: ${APP_CONFIG.defaultCenter.lng} },
  defaultZoom: ${APP_CONFIG.defaultZoom},
  dataUrl: "${esc(APP_CONFIG.dataUrl)}",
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
  filterTripMenu: document.getElementById("filter-trip-menu"),
  filterAuthor: document.getElementById("filter-author"),
  filterAuthorMenu: document.getElementById("filter-author-menu"),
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
  journalTripFilterMenu: document.getElementById("journal-trip-filter-menu"),
  cloudSyncBar: document.getElementById("cloud-sync-bar"),
  cloudSyncDot: document.getElementById("cloud-sync-dot"),
  cloudSyncLabel: document.getElementById("cloud-sync-label"),
  btnCloudAuth: document.getElementById("btn-cloud-auth"),
  cloudSigninPrompt: document.getElementById("cloud-signin-prompt"),
  btnPromptSignin: document.getElementById("btn-prompt-signin"),
  btnPromptSettings: document.getElementById("btn-prompt-settings"),
  btnPromptDismiss: document.getElementById("btn-prompt-dismiss"),
  demoContentBar: document.getElementById("demo-content-bar"),
  btnExitDemoContent: document.getElementById("btn-exit-demo-content"),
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

  firebaseSettingsSection: document.getElementById("firebase-settings-section"),
  firebaseStatusBadge: document.getElementById("firebase-status-badge"),
  firebaseStatusDesc: document.getElementById("firebase-status-desc"),
  btnSettingsSignin: document.getElementById("btn-settings-signin"),
  btnSettingsSignout: document.getElementById("btn-settings-signout"),
  btnExportBackup: document.getElementById("btn-export-backup"),
  btnImportFirebase: document.getElementById("btn-import-firebase"),
  inputImportFirebaseFile: document.getElementById("input-import-firebase-file"),
  firebaseConfigForm: document.getElementById("firebase-config-form"),
  inputFbApiKey: document.getElementById("input-fb-api-key"),
  inputFbAuthDomain: document.getElementById("input-fb-auth-domain"),
  inputFbProjectId: document.getElementById("input-fb-project-id"),
  inputFbAppId: document.getElementById("input-fb-app-id"),
  btnSaveFirebase: document.getElementById("btn-save-firebase"),
  btnDisconnectFirebase: document.getElementById("btn-disconnect-firebase"),

  photosPickerSettingsSection: document.getElementById("photos-picker-settings-section"),
  pickerConfigBadge: document.getElementById("picker-config-badge"),
  photosPickerForm: document.getElementById("photos-picker-form"),
  inputPhotosClientId: document.getElementById("input-photos-client-id"),
  btnSavePhotosClient: document.getElementById("btn-save-photos-client"),
  btnClearPhotosClient: document.getElementById("btn-clear-photos-client"),
  btnSettingsRevokePicker: document.getElementById("btn-settings-revoke-picker"),

  settingsForm: document.getElementById("settings-form"),
  settingsCurrentMode: document.getElementById("settings-current-mode"),
  settingsModeDetail: document.getElementById("settings-mode-detail"),
  inputGmapsKey: document.getElementById("input-gmaps-key"),
  inputGmapsMapId: document.getElementById("input-gmaps-mapid"),
  btnSaveGmapsKey: document.getElementById("btn-save-gmaps-key"),
  btnClearGmapsKey: document.getElementById("btn-clear-gmaps-key"),
  btnCopyConfigSnippet: document.getElementById("btn-copy-config-snippet"),
  configSnippetCode: document.getElementById("config-snippet-code"),
  demoContentCard: document.getElementById("demo-content-card"),
  demoContentBadge: document.getElementById("demo-content-badge"),
  demoContentDesc: document.getElementById("demo-content-desc"),
  btnToggleDemoContent: document.getElementById("btn-toggle-demo-content"),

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
    tripIds: new Set(),
    authors: new Set(),
    mediaType: "all",
  },
  groupMode: "chronological",
  mapStyle: "roadmap",
  selectedPinId: null,
  drawerOpen: window.innerWidth > 860,
  mapStatus: { mode: "demo", reason: "no-api-key", error: "" },
  activeTheme: getThemeById(DEFAULT_THEME_ID),
  cloudMode: false,
  cloudConnecting: false,
  cloudAuth: { signedIn: false, isEmailVerified: false },
  demoContentActive: false,
  savedRealDataset: null,
  activePickSession: null,
};

let mapController = null;
let pinViewer = null;
let pinEditor = null;
let firebaseStore = null;
let photosPicker = null;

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
      state.filters.tripIds.size > 0 ||
      state.filters.authors.size > 0 ||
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
  const activeDraft = !state.cloudMode && !state.demoContentActive && hasLocalDraft();
  dom.draftBar.hidden = !activeDraft;
}

function updateDemoContentUI() {
  const active = Boolean(state.demoContentActive);
  if (dom.demoContentBar) {
    dom.demoContentBar.hidden = !active;
  }
  if (dom.demoContentBadge) {
    dom.demoContentBadge.textContent = active ? "Active" : "Off";
    dom.demoContentBadge.className = active ? "badge badge--success" : "badge badge--warm";
  }
  if (dom.btnToggleDemoContent) {
    dom.btnToggleDemoContent.textContent = active ? "Exit Demo Mode" : "Preview Sample Content";
  }
  if (dom.demoContentDesc) {
    dom.demoContentDesc.textContent = active
      ? "Currently previewing 12 fictional memories in read-only mode. Exit Demo Mode anytime to return to your own atlas."
      : "Strictly read-only & in-memory — your real pins, local drafts, and Firebase cloud data stay completely untouched.";
  }
}

async function enterDemoContentMode({ closeSettings = true, silent = false } = {}) {
  if (state.demoContentActive) {
    if (closeSettings) closeSettingsModal();
    return;
  }

  if (dom.btnToggleDemoContent) {
    dom.btnToggleDemoContent.disabled = true;
    dom.btnToggleDemoContent.textContent = "Loading sample content…";
  }

  try {
    const { getDemoDataset } = await import("./demo-data.js");
    state.savedRealDataset = cloneDataset(state.dataset);
    state.demoContentActive = true;

    pinViewer?.close();
    pinEditor?.close();
    state.selectedPinId = null;
    if (dom.cloudSigninPrompt) dom.cloudSigninPrompt.hidden = true;

    state.filters = { query: "", tripIds: new Set(), authors: new Set(), mediaType: "all" };
    dom.filterSearch.value = "";
    dom.filterMedia.value = "all";
    closeAllMultiselects();

    state.dataset = normalizeDataset(getDemoDataset());

    updateDraftBar();
    updateDemoContentUI();
    populateFilterControls();
    applyFilters({ fitMap: true });

    if (closeSettings) closeSettingsModal();
    if (!silent) {
      showToast("Demo preview active — browsing read-only sample memories.", "info", 4200, {
        replaceKey: "demo-mode",
      });
    }
  } catch (err) {
    state.demoContentActive = false;
    state.savedRealDataset = null;
    updateDemoContentUI();
    showToast(`Could not load demo content: ${err?.message || "Unknown error"}`, "error");
  } finally {
    if (dom.btnToggleDemoContent) {
      dom.btnToggleDemoContent.disabled = false;
    }
    updateDemoContentUI();
  }
}

function exitDemoContentMode({ silent = false } = {}) {
  if (!state.demoContentActive) return;

  state.demoContentActive = false;
  pinViewer?.close();
  pinEditor?.close();
  state.selectedPinId = null;

  if (state.cloudMode) {
    state.dataset = state.savedRealDataset
      ? cloneDataset(state.savedRealDataset)
      : normalizeDataset({ trips: [], pins: [] });
  } else {
    const draft = hasLocalDraft() ? loadDraft() : null;
    state.dataset = draft ? cloneDataset(draft) : cloneDataset(state.repoDataset);
  }
  state.savedRealDataset = null;

  state.filters = { query: "", tripIds: new Set(), authors: new Set(), mediaType: "all" };
  dom.filterSearch.value = "";
  dom.filterMedia.value = "all";
  closeAllMultiselects();

  updateDraftBar();
  updateCloudSyncUI();
  updateDemoContentUI();
  populateFilterControls();
  applyFilters({ fitMap: true });

  if (!silent) {
    showToast("Exited Demo Mode — restored your atlas.", "info", 3200, {
      replaceKey: "demo-mode",
    });
  }
}

function updateCloudSyncUI() {
  if (!dom.cloudSyncBar) return;

  if (!state.cloudMode) {
    dom.cloudSyncBar.hidden = true;
    if (dom.cloudSigninPrompt) dom.cloudSigninPrompt.hidden = true;
  } else {
    dom.cloudSyncBar.hidden = false;
    dom.cloudSyncBar.classList.toggle("is-editor", Boolean(state.cloudAuth.signedIn));

    if (state.cloudConnecting) {
      dom.cloudSyncLabel.textContent = "Cloud Sync · Connecting…";
      dom.btnCloudAuth.textContent = "Sign In";
      dom.btnCloudAuth.disabled = true;
    } else if (state.cloudAuth.signedIn) {
      dom.cloudSyncLabel.textContent = "Cloud Sync · Editor";
      dom.btnCloudAuth.textContent = "Sign Out";
      dom.btnCloudAuth.disabled = false;
      if (dom.cloudSigninPrompt) dom.cloudSigninPrompt.hidden = true;
    } else {
      dom.cloudSyncLabel.textContent = "Cloud Sync · Read-Only";
      dom.btnCloudAuth.textContent = "Sign In";
      dom.btnCloudAuth.disabled = false;
    }
  }

  refreshSettingsCloudAndPickerUI();
}

function refreshSettingsCloudAndPickerUI() {
  if (dom.firebaseStatusBadge) {
    if (!state.cloudMode) {
      dom.firebaseStatusBadge.textContent = "Static Mode";
      dom.firebaseStatusBadge.className = "badge badge--warm";
      dom.firebaseStatusDesc.textContent =
        "Running in Static / Local Draft mode using data/pins.json. Configure Firebase below for live multi-friend cloud sync.";
      if (dom.btnSettingsSignin) dom.btnSettingsSignin.hidden = true;
      if (dom.btnSettingsSignout) dom.btnSettingsSignout.hidden = true;
      if (dom.btnImportFirebase) dom.btnImportFirebase.hidden = true;
    } else if (state.cloudAuth.signedIn) {
      dom.firebaseStatusBadge.textContent = "Cloud Sync · Editor";
      dom.firebaseStatusBadge.className = "badge badge--success";
      dom.firebaseStatusDesc.textContent =
        "Signed in for live Firestore editing. Changes sync instantly across all allowlisted friends (zero PII stored).";
      if (dom.btnSettingsSignin) dom.btnSettingsSignin.hidden = true;
      if (dom.btnSettingsSignout) dom.btnSettingsSignout.hidden = false;
      if (dom.btnImportFirebase) dom.btnImportFirebase.hidden = false;
    } else {
      dom.firebaseStatusBadge.textContent = "Cloud Sync · Read-Only";
      dom.firebaseStatusBadge.className = "badge badge--warm";
      dom.firebaseStatusDesc.textContent =
        "Connected to Firestore in read-only mode. Sign in with an allowlisted Google account to add or edit pins.";
      if (dom.btnSettingsSignin) dom.btnSettingsSignin.hidden = false;
      if (dom.btnSettingsSignout) dom.btnSettingsSignout.hidden = true;
      if (dom.btnImportFirebase) dom.btnImportFirebase.hidden = true;
    }
  }

  if (dom.pickerConfigBadge) {
    const hasClient = Boolean(getEffectivePhotosClientId());
    const hasToken = Boolean(photosPicker?.hasActiveToken?.());
    if (hasToken) {
      dom.pickerConfigBadge.textContent = "Token Active (Memory Only)";
      dom.pickerConfigBadge.className = "badge badge--success";
    } else if (hasClient) {
      dom.pickerConfigBadge.textContent = "Configured";
      dom.pickerConfigBadge.className = "badge badge--success";
    } else {
      dom.pickerConfigBadge.textContent = "Not Configured";
      dom.pickerConfigBadge.className = "badge badge--warm";
    }
    if (dom.btnSettingsRevokePicker) {
      dom.btnSettingsRevokePicker.hidden = !hasToken;
    }
  }
}

function showSignedOutEditPrompt() {
  if (dom.cloudSigninPrompt) {
    dom.cloudSigninPrompt.hidden = false;
    setDrawerOpen(true);
    dom.btnPromptSignin?.focus();
  }
  showToast("Sign in with an allowlisted Google account to add or edit pins.", "info", 5000, {
    replaceKey: "cloud-auth-required",
  });
}

async function triggerCloudSignIn() {
  if (!firebaseStore) return;
  try {
    await firebaseStore.signInWithGoogle();
    showToast("Signed in — Cloud Sync editor ready.", "success");
  } catch (err) {
    showToast(err?.message || "Google sign-in was cancelled.", "error", 6000);
  }
}

async function triggerCloudSignOut() {
  if (!firebaseStore) return;
  try {
    await firebaseStore.signOut();
    showToast("Signed out — Cloud Sync is now read-only.", "info");
  } catch (err) {
    showToast(err?.message || "Could not sign out.", "error");
  }
}

async function connectFirebaseStore(cfg, { fitAfterFirstLoad = false } = {}) {
  if (firebaseStore) {
    try {
      firebaseStore.destroy();
    } catch {
      // Ignore cleanup errors
    }
    firebaseStore = null;
  }

  state.cloudMode = true;
  state.cloudConnecting = true;
  state.cloudAuth = { signedIn: false, isEmailVerified: false };
  updateDraftBar();
  updateCloudSyncUI();

  let hasFitted = !fitAfterFirstLoad;
  firebaseStore = createFirebaseStore(cfg, {
    onDatasetChange: (nextDataset) => {
      state.cloudConnecting = false;
      const normalized = normalizeDataset(nextDataset);
      if (state.demoContentActive) {
        // Buffer latest real Firestore snapshot while user explores read-only Demo Mode
        state.savedRealDataset = normalized;
        updateCloudSyncUI();
        return;
      }
      state.dataset = normalized;
      populateFilterControls();
      const shouldFit = !hasFitted && state.dataset.pins.length > 0;
      if (shouldFit) hasFitted = true;
      applyFilters({ fitMap: shouldFit });
      updateCloudSyncUI();
    },
    onAuthChange: (authState) => {
      // Strictly PII-free auth state ({ signedIn, isEmailVerified })
      state.cloudAuth = {
        signedIn: Boolean(authState?.signedIn),
        isEmailVerified: Boolean(authState?.isEmailVerified),
      };
      updateCloudSyncUI();
    },
    onError: (err) => {
      state.cloudConnecting = false;
      updateCloudSyncUI();
      showToast(err?.message || "Cloud Sync error.", "error", 6500);
    },
  });

  try {
    await firebaseStore.init();
    state.cloudConnecting = false;
    state.cloudAuth = firebaseStore.getAuthState?.() || state.cloudAuth;
    updateCloudSyncUI();
  } catch (err) {
    state.cloudConnecting = false;
    updateCloudSyncUI();
    showToast(err?.message || "Could not connect to Firebase.", "error", 7000);
  }
}

async function disconnectFirebaseStore() {
  if (firebaseStore) {
    try {
      firebaseStore.destroy();
    } catch {
      // Ignore cleanup errors
    }
    firebaseStore = null;
  }
  state.cloudMode = false;
  state.cloudConnecting = false;
  state.cloudAuth = { signedIn: false, isEmailVerified: false };

  const draft = hasLocalDraft() ? loadDraft() : null;
  state.dataset = draft ? cloneDataset(draft) : cloneDataset(state.repoDataset);
  updateDraftBar();
  updateCloudSyncUI();
  populateFilterControls();
  applyFilters({ fitMap: state.dataset.pins.length > 0 });
}

function downloadDatasetBackup() {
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
  showToast("Downloaded pins.json backup.", "success");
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
  const key = dom.inputGmapsKey?.value.trim() || getEffectiveApiKey();
  const mapId = dom.inputGmapsMapId?.value.trim() || getEffectiveMapId();
  const photosClientId = dom.inputPhotosClientId?.value.trim() || getEffectivePhotosClientId();
  const effectiveFb = getEffectiveFirebaseConfig();
  const firebase = {
    apiKey: dom.inputFbApiKey?.value.trim() || effectiveFb.apiKey || "",
    authDomain: dom.inputFbAuthDomain?.value.trim() || effectiveFb.authDomain || "",
    projectId: dom.inputFbProjectId?.value.trim() || effectiveFb.projectId || "",
    appId: dom.inputFbAppId?.value.trim() || effectiveFb.appId || "",
  };
  dom.configSnippetCode.textContent = buildConfigSnippet({
    apiKey: key,
    mapId,
    photosClientId,
    firebase,
  });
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

function openSettingsModal({ focusSection = "" } = {}) {
  closeAllMultiselects();
  dom.inputGmapsKey.value = getStoredApiKey();
  dom.inputGmapsMapId.value = getStoredMapId();

  const storedFb = getStoredFirebaseConfig();
  if (dom.inputFbApiKey) dom.inputFbApiKey.value = storedFb.apiKey || "";
  if (dom.inputFbAuthDomain) dom.inputFbAuthDomain.value = storedFb.authDomain || "";
  if (dom.inputFbProjectId) dom.inputFbProjectId.value = storedFb.projectId || "";
  if (dom.inputFbAppId) dom.inputFbAppId.value = storedFb.appId || "";

  if (dom.inputPhotosClientId) {
    dom.inputPhotosClientId.value = getStoredPhotosClientId();
  }

  renderThemePicker();
  refreshSettingsCloudAndPickerUI();
  refreshSettingsModalStatus();
  updateDemoContentUI();
  updateConfigSnippetPreview();
  dom.settingsBackdrop.hidden = false;
  dom.settingsBackdrop.setAttribute("aria-hidden", "false");

  const modalBody = dom.settingsModal.querySelector(".modal-body");
  if (focusSection === "themes" && dom.themePickerSection) {
    if (modalBody) modalBody.scrollTop = 0;
    const activeCard = dom.themeGrid?.querySelector(".theme-card.is-active") || dom.themeGrid?.querySelector(".theme-card");
    activeCard?.focus();
  } else if (focusSection === "photos-picker" && dom.photosPickerSettingsSection) {
    dom.photosPickerSettingsSection.scrollIntoView({ behavior: "smooth", block: "start" });
    dom.inputPhotosClientId?.focus();
  } else if (focusSection === "firebase" && dom.firebaseSettingsSection) {
    dom.firebaseSettingsSection.scrollIntoView({ behavior: "smooth", block: "start" });
    dom.inputFbApiKey?.focus();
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

// ---------------------------------------------------------------------------
// Accessible Custom Multiselect Controls (Trips & Friends)
// ---------------------------------------------------------------------------

function getMultiselectContainers() {
  return [
    dom.filterTrip?.closest(".multiselect"),
    dom.filterAuthor?.closest(".multiselect"),
    dom.journalTripFilter?.closest(".multiselect"),
  ].filter(Boolean);
}

function closeAllMultiselects({ returnFocus = false } = {}) {
  for (const wrapper of getMultiselectContainers()) {
    const wasOpen = wrapper.classList.contains("is-open");
    wrapper.classList.remove("is-open");
    const trigger = wrapper.querySelector(".multiselect__trigger");
    const menu = wrapper.querySelector(".multiselect__menu");
    const listEl = menu?.querySelector(".multiselect__list");
    if (trigger) trigger.setAttribute("aria-expanded", "false");
    if (menu) {
      menu.hidden = true;
      menu.classList.remove("is-align-right", "is-dropup");
    }
    if (listEl) {
      listEl.style.maxHeight = "";
    }
    if (wasOpen && returnFocus) {
      trigger?.focus();
    }
  }
}

function hasOpenMultiselect() {
  return getMultiselectContainers().some((w) => w.classList.contains("is-open"));
}

function toggleMultiselect(wrapper) {
  if (!wrapper) return;
  const willOpen = !wrapper.classList.contains("is-open");
  closeAllMultiselects();
  if (!willOpen) return;

  const trigger = wrapper.querySelector(".multiselect__trigger");
  const menu = wrapper.querySelector(".multiselect__menu");
  const listEl = menu?.querySelector(".multiselect__list");
  if (!trigger || !menu) return;

  wrapper.classList.add("is-open");
  trigger.setAttribute("aria-expanded", "true");
  menu.hidden = false;
  menu.classList.remove("is-align-right", "is-dropup");

  // Keep menu cleanly inside container & viewport vertically (flip upward in tight landscape)
  if (listEl) {
    const triggerRect = trigger.getBoundingClientRect();
    const drawerEl = wrapper.closest(".journal-drawer");
    const containerTop = drawerEl ? Math.max(0, drawerEl.getBoundingClientRect().top) : 0;
    const containerBottom = drawerEl
      ? Math.min(window.innerHeight, drawerEl.getBoundingClientRect().bottom)
      : window.innerHeight;
    const availableBelow = containerBottom - triggerRect.bottom - 14;
    const availableAbove = triggerRect.top - containerTop - 14;
    const actionsH = menu.querySelector(".multiselect__actions")?.getBoundingClientRect().height || 42;

    let verticalBudget = availableBelow;
    if (availableBelow < 150 && availableAbove > availableBelow) {
      menu.classList.add("is-dropup");
      verticalBudget = availableAbove;
    }
    const clampedListH = Math.max(44, Math.min(256, Math.floor(verticalBudget - actionsH - 12)));
    listEl.style.maxHeight = `${clampedListH}px`;
  }

  // Keep desktop dropdown cleanly within viewport right edge
  if (window.innerWidth > 860 && !wrapper.classList.contains("multiselect--journal")) {
    const rect = menu.getBoundingClientRect();
    if (rect.right > window.innerWidth - 12) {
      menu.classList.add("is-align-right");
    }
  }
}

function renderMultiselectList(menuEl, items, selectedSet, { emptyText = "No options available" } = {}) {
  if (!menuEl) return;
  const listEl = menuEl.querySelector(".multiselect__list");
  const allBtn = menuEl.querySelector('[data-action="all"]');
  const clearBtn = menuEl.querySelector('[data-action="clear"]');
  if (!listEl) return;

  if (allBtn) allBtn.disabled = items.length === 0 || selectedSet.size === items.length;
  if (clearBtn) clearBtn.disabled = selectedSet.size === 0;

  if (!items.length) {
    listEl.innerHTML = `<div class="multiselect__empty">${escapeHtml(emptyText)}</div>`;
    return;
  }

  listEl.innerHTML = items
    .map((item) => {
      const checked = selectedSet.has(item.value);
      return `
        <label class="multiselect__option ${checked ? "is-checked" : ""}" role="option" aria-selected="${checked ? "true" : "false"}">
          <input type="checkbox" class="multiselect__checkbox" value="${escapeHtml(item.value)}" ${checked ? "checked" : ""} />
          ${item.color ? `<span class="multiselect__swatch" style="background: ${escapeHtml(item.color)}" aria-hidden="true"></span>` : ""}
          <span class="multiselect__option-label">${escapeHtml(item.label)}</span>
          <span class="multiselect__option-count">${item.count}</span>
        </label>
      `;
    })
    .join("");
}

function updateMultiselectTrigger(triggerEl, selectedLabels, { allLabel, pluralNoun }) {
  if (!triggerEl) return;
  const wrapper = triggerEl.closest(".multiselect");
  const labelEl = triggerEl.querySelector(".multiselect__label");
  const countEl = triggerEl.querySelector(".multiselect__count");
  const count = selectedLabels.length;

  wrapper?.classList.toggle("has-selection", count > 0);

  if (count === 0) {
    if (labelEl) labelEl.textContent = allLabel;
    if (countEl) {
      countEl.textContent = "0";
      countEl.hidden = true;
    }
    triggerEl.title = allLabel;
  } else if (count === 1) {
    if (labelEl) labelEl.textContent = selectedLabels[0];
    if (countEl) {
      countEl.textContent = "1";
      countEl.hidden = true;
    }
    triggerEl.title = selectedLabels[0];
  } else {
    if (labelEl) labelEl.textContent = `${count} ${pluralNoun}`;
    if (countEl) {
      countEl.textContent = String(count);
      countEl.hidden = false;
    }
    triggerEl.title = selectedLabels.join(", ");
  }
}

function populateFilterControls() {
  // Prune any selected trip/author no longer present in dataset
  const validTripIds = new Set(state.dataset.trips.map((t) => t.id));
  for (const id of [...state.filters.tripIds]) {
    if (!validTripIds.has(id)) state.filters.tripIds.delete(id);
  }

  const authors = getUniqueAuthors(state.dataset.pins);
  const validAuthors = new Set(authors);
  for (const a of [...state.filters.authors]) {
    if (!validAuthors.has(a)) state.filters.authors.delete(a);
  }

  // Compute pin counts per trip & per author
  const countsByTrip = new Map();
  const countsByAuthor = new Map();
  for (const pin of state.dataset.pins) {
    if (pin?.tripId) countsByTrip.set(pin.tripId, (countsByTrip.get(pin.tripId) || 0) + 1);
    if (pin?.author) countsByAuthor.set(pin.author, (countsByAuthor.get(pin.author) || 0) + 1);
  }

  const tripItems = state.dataset.trips.map((t) => ({
    value: t.id,
    label: t.name,
    color: t.color || "#D46A4C",
    count: countsByTrip.get(t.id) || 0,
  }));

  const authorItems = authors.map((a) => ({
    value: a,
    label: a,
    color: "",
    count: countsByAuthor.get(a) || 0,
  }));

  const selectedTripNames = state.dataset.trips
    .filter((t) => state.filters.tripIds.has(t.id))
    .map((t) => t.name);

  const selectedAuthorNames = authors.filter((a) => state.filters.authors.has(a));

  // Top Bar Trip multiselect
  renderMultiselectList(dom.filterTripMenu, tripItems, state.filters.tripIds, {
    emptyText: "No trips pinned yet",
  });
  updateMultiselectTrigger(dom.filterTrip, selectedTripNames, {
    allLabel: "All trips",
    pluralNoun: "trips",
  });

  // Top Bar Friend multiselect
  renderMultiselectList(dom.filterAuthorMenu, authorItems, state.filters.authors, {
    emptyText: "No friends pinned yet",
  });
  updateMultiselectTrigger(dom.filterAuthor, selectedAuthorNames, {
    allLabel: "All friends",
    pluralNoun: "friends",
  });

  // Synced Journal Drawer Trip multiselect
  renderJournalTripFilter(tripItems, selectedTripNames);
}

function renderJournalTripFilter(precomputedTripItems = null, precomputedSelectedNames = null) {
  if (!dom.journalTripRow || !dom.journalTripFilter) return;

  if (!state.dataset.trips.length) {
    dom.journalTripRow.hidden = true;
    closeAllMultiselects();
    if (dom.journalTripDot) {
      dom.journalTripDot.classList.add("is-neutral");
      dom.journalTripDot.style.removeProperty("--trip-color");
    }
    return;
  }

  dom.journalTripRow.hidden = false;

  let tripItems = precomputedTripItems;
  if (!tripItems) {
    const countsByTrip = new Map();
    for (const pin of state.dataset.pins) {
      if (pin?.tripId) countsByTrip.set(pin.tripId, (countsByTrip.get(pin.tripId) || 0) + 1);
    }
    tripItems = state.dataset.trips.map((t) => ({
      value: t.id,
      label: t.name,
      color: t.color || "#D46A4C",
      count: countsByTrip.get(t.id) || 0,
    }));
  }

  const selectedNames =
    precomputedSelectedNames ||
    state.dataset.trips.filter((t) => state.filters.tripIds.has(t.id)).map((t) => t.name);

  renderMultiselectList(dom.journalTripFilterMenu, tripItems, state.filters.tripIds, {
    emptyText: "No trips pinned yet",
  });
  updateMultiselectTrigger(dom.journalTripFilter, selectedNames, {
    allLabel: `All trips (${state.dataset.pins.length})`,
    pluralNoun: "trips",
  });

  if (dom.journalTripDot) {
    if (state.filters.tripIds.size === 1) {
      const onlyId = [...state.filters.tripIds][0];
      const activeTrip = state.dataset.trips.find((t) => t.id === onlyId);
      dom.journalTripDot.classList.remove("is-neutral");
      dom.journalTripDot.style.setProperty("--trip-color", activeTrip?.color || "#D46A4C");
    } else {
      dom.journalTripDot.classList.add("is-neutral");
      dom.journalTripDot.style.removeProperty("--trip-color");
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
  state.filteredPins = filterPins(state.dataset.pins, {
    query: state.filters.query,
    tripIds: state.filters.tripIds,
    authors: state.filters.authors,
    mediaType: state.filters.mediaType,
  });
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

  populateFilterControls();
  renderJournal();
}

function resetFilters() {
  state.filters = { query: "", tripIds: new Set(), authors: new Set(), mediaType: "all" };
  dom.filterSearch.value = "";
  dom.filterMedia.value = "all";
  closeAllMultiselects();
  applyFilters({ fitMap: true });
}

function openPinDetail(pin, { pan = true } = {}) {
  if (!pin) return;
  closeAllMultiselects();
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

  // Filters (search, media select, and custom Trip & Friend multiselects)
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
  dom.filterMedia.addEventListener("change", () => {
    state.filters.mediaType = dom.filterMedia.value;
    applyFilters();
  });
  dom.btnResetFilters.addEventListener("click", resetFilters);

  // Wire all 3 custom multiselect widgets (#filter-trip, #filter-author, #journal-trip-filter)
  for (const wrapper of getMultiselectContainers()) {
    const trigger = wrapper.querySelector(".multiselect__trigger");
    const menu = wrapper.querySelector(".multiselect__menu");
    const filterType = trigger?.getAttribute("data-filter-type");

    trigger?.addEventListener("click", (event) => {
      event.stopPropagation();
      toggleMultiselect(wrapper);
    });

    menu?.addEventListener("click", (event) => {
      const actionBtn = event.target.closest(".multiselect__action-btn");
      if (!actionBtn) return;
      const action = actionBtn.getAttribute("data-action");

      if (filterType === "trip") {
        if (action === "all") {
          state.filters.tripIds = new Set(state.dataset.trips.map((t) => t.id));
        } else if (action === "clear") {
          state.filters.tripIds.clear();
        }
        applyFilters({ fitMap: true });
      } else if (filterType === "author") {
        if (action === "all") {
          state.filters.authors = new Set(getUniqueAuthors(state.dataset.pins));
        } else if (action === "clear") {
          state.filters.authors.clear();
        }
        applyFilters();
      }
    });

    menu?.addEventListener("change", (event) => {
      const checkbox = event.target.closest(".multiselect__checkbox");
      if (!checkbox) return;
      const value = checkbox.value;

      if (filterType === "trip") {
        if (checkbox.checked) {
          state.filters.tripIds.add(value);
        } else {
          state.filters.tripIds.delete(value);
        }
        applyFilters({ fitMap: true });
      } else if (filterType === "author") {
        if (checkbox.checked) {
          state.filters.authors.add(value);
        } else {
          state.filters.authors.delete(value);
        }
        applyFilters();
      }
    });
  }

  // Close open multiselects when clicking anywhere outside
  document.addEventListener("click", (event) => {
    if (!event.target.closest(".multiselect") && hasOpenMultiselect()) {
      closeAllMultiselects();
    }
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
      requestOpenCreatePin();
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

  // Cloud Sync quick auth bar & signed-out prompt
  dom.btnCloudAuth?.addEventListener("click", () => {
    if (state.cloudAuth.signedIn) {
      triggerCloudSignOut();
    } else {
      triggerCloudSignIn();
    }
  });
  dom.btnPromptSignin?.addEventListener("click", triggerCloudSignIn);
  dom.btnPromptSettings?.addEventListener("click", () => openSettingsModal({ focusSection: "firebase" }));
  dom.btnPromptDismiss?.addEventListener("click", () => {
    if (dom.cloudSigninPrompt) dom.cloudSigninPrompt.hidden = true;
  });

  // Demo Content Mode toggle & exit buttons
  dom.btnToggleDemoContent?.addEventListener("click", () => {
    if (state.demoContentActive) {
      exitDemoContentMode();
      closeSettingsModal();
    } else {
      enterDemoContentMode({ closeSettings: true });
    }
  });
  dom.btnExitDemoContent?.addEventListener("click", () => {
    exitDemoContentMode();
  });

  // Fit All
  dom.btnFitAll.addEventListener("click", () => {
    mapController?.fitToPins(state.filteredPins);
  });

  // Add Pin
  dom.btnAddPin.addEventListener("click", requestOpenCreatePin);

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
  dom.mapStatusBanner.addEventListener("click", () => openSettingsModal());
  dom.themeBtn?.addEventListener("click", () => openSettingsModal({ focusSection: "themes" }));
  dom.btnSettings.addEventListener("click", () => openSettingsModal());
  dom.btnCloseSettings.addEventListener("click", closeSettingsModal);
  dom.settingsBackdrop.addEventListener("click", (event) => {
    if (event.target === dom.settingsBackdrop) closeSettingsModal();
  });

  // Settings — Cloud Sync (Firebase) & Google Photos Picker
  [dom.inputFbApiKey, dom.inputFbAuthDomain, dom.inputFbProjectId, dom.inputFbAppId, dom.inputPhotosClientId].forEach((el) => {
    el?.addEventListener("input", updateConfigSnippetPreview);
  });

  dom.btnSettingsSignin?.addEventListener("click", triggerCloudSignIn);
  dom.btnSettingsSignout?.addEventListener("click", triggerCloudSignOut);
  dom.btnExportBackup?.addEventListener("click", downloadDatasetBackup);

  dom.btnImportFirebase?.addEventListener("click", () => {
    if (state.demoContentActive) {
      showToast("Demo preview is read-only — exit Demo Mode to add your own memories.", "info", 4500, {
        replaceKey: "demo-readonly",
      });
      return;
    }
    dom.inputImportFirebaseFile?.click();
  });

  dom.inputImportFirebaseFile?.addEventListener("change", async () => {
    const file = dom.inputImportFirebaseFile.files?.[0];
    dom.inputImportFirebaseFile.value = "";
    if (!file || !firebaseStore) return;
    try {
      const text = await file.text();
      const parsed = normalizeDataset(JSON.parse(text));
      const sanitized = {
        ...parsed,
        trips: parsed.trips.map(sanitizeTripForStorage),
        pins: parsed.pins.map(sanitizePinForStorage),
      };
      await firebaseStore.importDataset(sanitized);
      showToast(`Imported ${sanitized.pins.length} pins and ${sanitized.trips.length} trips into Firebase.`, "success");
    } catch (err) {
      showToast(err?.message || "Could not import JSON into Firebase.", "error", 7000);
    }
  });

  dom.firebaseConfigForm?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const cfg = {
      apiKey: dom.inputFbApiKey?.value.trim() || "",
      authDomain: dom.inputFbAuthDomain?.value.trim() || "",
      projectId: dom.inputFbProjectId?.value.trim() || "",
      appId: dom.inputFbAppId?.value.trim() || "",
    };
    if (!isFirebaseConfigured(cfg)) {
      showToast("Enter Firebase API Key, Auth Domain, and Project ID to connect.", "error");
      return;
    }
    setStoredFirebaseConfig(cfg);
    updateConfigSnippetPreview();
    await connectFirebaseStore(getEffectiveFirebaseConfig(), { fitAfterFirstLoad: true });
    showToast("Connected to Firebase Cloud Sync.", "success");
  });

  dom.btnDisconnectFirebase?.addEventListener("click", async () => {
    setStoredFirebaseConfig(null);
    if (dom.inputFbApiKey) dom.inputFbApiKey.value = "";
    if (dom.inputFbAuthDomain) dom.inputFbAuthDomain.value = "";
    if (dom.inputFbProjectId) dom.inputFbProjectId.value = "";
    if (dom.inputFbAppId) dom.inputFbAppId.value = "";
    updateConfigSnippetPreview();
    if (isFirebaseConfigured(getEffectiveFirebaseConfig())) {
      showToast("Cleared local Firebase override (hardcoded APP_CONFIG.firebase is still active).", "info");
    } else {
      await disconnectFirebaseStore();
      showToast("Disconnected from Firebase — running in Static / Local Draft mode.", "info");
    }
  });

  dom.photosPickerForm?.addEventListener("submit", (event) => {
    event.preventDefault();
    const clientId = dom.inputPhotosClientId?.value.trim() || "";
    setStoredPhotosClientId(clientId);
    photosPicker?.setClientId?.(getEffectivePhotosClientId());
    refreshSettingsCloudAndPickerUI();
    updateConfigSnippetPreview();
    showToast(
      clientId ? "Saved Google Photos Picker OAuth Client ID." : "Cleared Google Photos Picker Client ID.",
      "success"
    );
  });

  dom.btnClearPhotosClient?.addEventListener("click", async () => {
    setStoredPhotosClientId("");
    if (dom.inputPhotosClientId) dom.inputPhotosClientId.value = "";
    try {
      await photosPicker?.revokeSession?.();
    } catch {
      // Ignore revoke error on clear
    }
    photosPicker?.setClientId?.(getEffectivePhotosClientId());
    refreshSettingsCloudAndPickerUI();
    updateConfigSnippetPreview();
    showToast("Cleared Google Photos Picker Client ID & revoked any memory token.", "info");
  });

  dom.btnSettingsRevokePicker?.addEventListener("click", async () => {
    try {
      await photosPicker?.revokeSession?.();
      refreshSettingsCloudAndPickerUI();
      showToast("Revoked Google Photos Picker access token from memory.", "success");
    } catch (err) {
      showToast(err?.message || "Could not revoke token.", "error");
    }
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
    if (hasOpenMultiselect()) {
      event.stopPropagation();
      closeAllMultiselects({ returnFocus: true });
    } else if (state.activePickSession) {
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

function requestOpenCreatePin() {
  closeAllMultiselects();
  if (state.demoContentActive) {
    showToast("Demo preview is read-only — exit Demo Mode to add your own memories.", "info", 4500, {
      replaceKey: "demo-readonly",
    });
    return;
  }
  if (state.cloudMode && !state.cloudAuth.signedIn) {
    showSignedOutEditPrompt();
    return;
  }
  pinViewer.close();
  pinEditor.openCreate({
    trips: state.dataset.trips,
    authors: getUniqueAuthors(state.dataset.pins),
    tripPalette: state.activeTheme?.tripPalette,
    cloudMode: state.cloudMode,
  });
}

function requestOpenEditPin(pin) {
  closeAllMultiselects();
  if (state.demoContentActive) {
    showToast("Demo preview is read-only — exit Demo Mode to add your own memories.", "info", 4500, {
      replaceKey: "demo-readonly",
    });
    return;
  }
  if (state.cloudMode && !state.cloudAuth.signedIn) {
    showSignedOutEditPrompt();
    return;
  }
  pinEditor.openEdit(pin, {
    trips: state.dataset.trips,
    authors: getUniqueAuthors(state.dataset.pins),
    tripPalette: state.activeTheme?.tripPalette,
    cloudMode: state.cloudMode,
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

  // Create lazy Google Photos Picker client (zero network calls until user clicks Pick)
  photosPicker = createPhotosPickerClient({
    clientId: getEffectivePhotosClientId(),
  });

  // Instantiate Pin Viewer & Pin Studio Editor
  pinViewer = createPinViewer({
    backdropEl: dom.pinViewerBackdrop,
    modalEl: dom.pinViewerModal,
    lightboxEl: dom.photoLightbox,
    onEdit: (pin) => {
      requestOpenEditPin(pin);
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
    photosPicker,
    onStartPickLocation: startPickLocation,
    onOpenPickerSettings: () => openSettingsModal({ focusSection: "photos-picker" }),
    onSave: async ({ pin, newTrip, isEdit }) => {
      if (state.demoContentActive) {
        throw new Error("Demo preview is read-only — exit Demo Mode to add your own memories.");
      }
      const cleanPin = sanitizePinForStorage(pin);
      const cleanTrip = newTrip ? sanitizeTripForStorage(newTrip) : null;

      if (state.cloudMode && firebaseStore) {
        if (cleanTrip) {
          await firebaseStore.saveTrip(cleanTrip);
        }
        await firebaseStore.savePin(cleanPin);
        state.selectedPinId = cleanPin.id;
        mapController?.selectPin(cleanPin.id);
        mapController?.panToPin(cleanPin, 11);
        showToast(
          isEdit
            ? `Updated "${cleanPin.title}" in Cloud Sync.`
            : `Saved "${cleanPin.title}" to Cloud Sync.`,
          "success"
        );
        return;
      }

      const nextTrips = cleanTrip
        ? [...state.dataset.trips, cleanTrip]
        : [...state.dataset.trips];

      const nextPins = isEdit
        ? state.dataset.pins.map((p) => (p.id === cleanPin.id ? cleanPin : p))
        : [cleanPin, ...state.dataset.pins];

      persistDraftAndRefresh(
        { ...state.dataset, trips: nextTrips, pins: nextPins },
        {
          focusPinId: cleanPin.id,
          toastMessage: isEdit
            ? `Updated "${cleanPin.title}" in local draft.`
            : `Pinned "${cleanPin.title}" to local draft.`,
        }
      );
    },
    onDelete: async (pinId, pinTitle) => {
      if (state.demoContentActive) {
        throw new Error("Demo preview is read-only — exit Demo Mode to edit your own memories.");
      }
      if (state.cloudMode && firebaseStore) {
        await firebaseStore.deletePin(pinId);
        state.selectedPinId = null;
        showToast(`Deleted "${pinTitle}" from Cloud Sync.`, "success");
        return;
      }

      const nextPins = state.dataset.pins.filter((p) => p.id !== pinId);
      state.selectedPinId = null;
      persistDraftAndRefresh(
        { ...state.dataset, pins: nextPins },
        { toastMessage: `Removed "${pinTitle}" from local draft.` }
      );
    },
  });

  bindEvents();

  // Load repository dataset (used in Static mode & as fallback if user disconnects Firebase)
  try {
    state.repoDataset = await loadDataset(APP_CONFIG.dataUrl);
  } catch (err) {
    showToast(`Could not load ${APP_CONFIG.dataUrl}: ${err.message}`, "error", 7000);
    state.repoDataset = normalizeDataset({ trips: [], pins: [] });
  }

  const fbConfig = getEffectiveFirebaseConfig();
  const useCloud = isFirebaseConfigured(fbConfig);

  if (!useCloud) {
    const draft = hasLocalDraft() ? loadDraft() : null;
    state.dataset = draft ? cloneDataset(draft) : cloneDataset(state.repoDataset);
    updateDraftBar();
    updateCloudSyncUI();
    populateFilterControls();
    state.filteredPins = filterPins(state.dataset.pins, {
      query: state.filters.query,
      tripIds: state.filters.tripIds,
      authors: state.filters.authors,
      mediaType: state.filters.mediaType,
    });
    renderJournal();
  }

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

  // Boot Firebase Cloud Sync ONLY when configured (0 Firebase network requests otherwise!)
  if (useCloud) {
    await connectFirebaseStore(fbConfig, { fitAfterFirstLoad: !isDemoQueryEnabled() });
  }

  // Opt-in Demo Content Mode via ?demo=1 (lazy-loads js/demo-data.js only when requested)
  if (isDemoQueryEnabled()) {
    await enterDemoContentMode({ closeSettings: false, silent: true });
  }
}

init();
