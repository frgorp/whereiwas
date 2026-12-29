/**
 * Pin Studio Modal — Create & Edit Travel Pins in the Browser
 * Features client-side JPEG EXIF extraction, Google Photos Picker integration
 * (ACL-only default + opt-in canvas-scrubbed thumbnail, zero PII), interactive
 * "Pick on Map" coordinate mode, trip selector + new trip creation, dynamic
 * albums & dual-mode YouTube video builders, and strict storage sanitization.
 */

import { extractPhotoExif } from "./exif.js";
import { getEffectivePhotosClientId } from "./config.js";
import {
  validatePin,
  extractYouTubeId,
  detectAlbumProvider,
  isExpiringGooglePhotosUrl,
  sanitizePinForStorage,
  sanitizeTripForStorage,
} from "./data.js";

const TRIP_COLOR_PALETTE = [
  "#D46A4C", // Terracotta Roof / Sunset Coral
  "#588E68", // Meadow Sage / Totoro Forest
  "#4B8FB2", // Coastal Sky Cerulean
  "#D4953B", // Sunlit Golden Ochre
  "#8D5B6B", // Pressed Rose Plum
  "#69894C", // Sunlit Moss
  "#4D6F8E", // Harbor Indigo
  "#C17A42", // Warm Cedar
];

const PROVIDER_NAMES = {
  "google-photos": "Google Photos",
  icloud: "iCloud",
  "google-drive": "Google Drive",
  flickr: "Flickr",
  link: "External Link",
};

function escapeHtml(str) {
  return String(str ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function slugify(str) {
  return String(str || "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40);
}

function generateId(prefix, title) {
  const base = slugify(title) || prefix;
  const suffix = Math.random().toString(36).slice(2, 6);
  return `${base}-${suffix}`;
}

export function createPinEditor({
  backdropEl,
  modalEl,
  photosPicker = null,
  onStartPickLocation,
  onOpenPickerSettings,
  onSave,
  onDelete,
}) {
  let editingPin = null;
  let availableTrips = [];
  let availableAuthors = [];
  let activeTripPalette = TRIP_COLOR_PALETTE;
  let preservedPhotos = [];
  let isCloudMode = false;
  let isTemporarilyHiddenForPick = false;
  let isPickingPhotos = false;
  let dateWasUserEdited = false;

  function buildSwatchPalette(themePalette) {
    const merged = [];
    const seen = new Set();
    for (const hex of [...(Array.isArray(themePalette) ? themePalette : []), ...TRIP_COLOR_PALETTE]) {
      const normalized = String(hex || "").trim().toUpperCase();
      if (!normalized || seen.has(normalized)) continue;
      seen.add(normalized);
      merged.push(hex);
      if (merged.length >= 8) break;
    }
    return merged.length ? merged : TRIP_COLOR_PALETTE;
  }

  function isOpen() {
    return !backdropEl.hidden;
  }

  function renderAlbumRow(album = {}, index = 0) {
    const provider = detectAlbumProvider(album.url || "");
    const providerLabel = PROVIDER_NAMES[provider] || "External Link";
    return `
      <div class="repeater-item" data-album-row>
        <div class="repeater-item__head">
          <span class="repeater-item__label">Album #${index + 1} · <span data-album-provider>${escapeHtml(providerLabel)}</span></span>
          <button type="button" class="btn btn--ghost btn--sm" data-action="remove-row" aria-label="Remove album">Remove</button>
        </div>
        <div class="form-grid">
          <div class="form-field">
            <label class="form-label">Album Title</label>
            <input type="text" class="form-input" data-field="album-title" placeholder="e.g. Kyoto Autumn Album" value="${escapeHtml(album.title || "")}" />
          </div>
          <div class="form-field">
            <label class="form-label">Shared Album URL</label>
            <input type="url" class="form-input" data-field="album-url" placeholder="https://photos.app.goo.gl/…" value="${escapeHtml(album.url || "")}" />
          </div>
          <div class="form-field form-field--full">
            <label class="form-label">Access Note <span class="form-optional">(optional)</span></label>
            <input type="text" class="form-input" data-field="album-note" placeholder="Shared Google Photos album — requires friend invite" value="${escapeHtml(album.accessNote || "")}" />
          </div>
        </div>
      </div>
    `;
  }

  function renderVideoRow(video = {}, index = 0) {
    const rawUrl = video.url || (video.videoId ? `https://youtu.be/${video.videoId}` : "");
    const detectedId = video.videoId || extractYouTubeId(rawUrl);
    const visibility = video.visibility === "private" ? "private" : "unlisted";
    const radioName = `video-vis-${Date.now()}-${index}-${Math.random().toString(36).slice(2, 6)}`;

    return `
      <div class="repeater-item" data-video-row>
        <div class="repeater-item__head">
          <span class="repeater-item__label">YouTube Video #${index + 1}</span>
          <div style="display:flex;align-items:center;gap:8px;">
            <span class="yt-detect-pill ${detectedId ? "" : "yt-detect-pill--warn"}" data-yt-status>
              ${detectedId ? `ID: ${escapeHtml(detectedId)}` : "Paste YouTube URL or ID"}
            </span>
            <button type="button" class="btn btn--ghost btn--sm" data-action="remove-row" aria-label="Remove video">Remove</button>
          </div>
        </div>

        <div class="form-grid">
          <div class="form-field">
            <label class="form-label">Video Title</label>
            <input type="text" class="form-input" data-field="video-title" placeholder="e.g. Arashiyama Bamboo Walk" value="${escapeHtml(video.title || "")}" />
          </div>
          <div class="form-field">
            <label class="form-label">YouTube URL or Video ID</label>
            <input type="text" class="form-input form-input--mono" data-field="video-url" placeholder="https://youtu.be/… or 11-char ID" value="${escapeHtml(rawUrl)}" />
          </div>

          <div class="form-field form-field--full">
            <span class="form-label">YouTube Privacy / Playback Mode</span>
            <div class="visibility-toggle">
              <label class="visibility-option ${visibility === "unlisted" ? "is-checked" : ""}">
                <input type="radio" name="${radioName}" value="unlisted" data-field="video-visibility" ${visibility === "unlisted" ? "checked" : ""} />
                <span>Unlisted (Inline Embed)</span>
              </label>
              <label class="visibility-option ${visibility === "private" ? "is-checked" : ""}">
                <input type="radio" name="${radioName}" value="private" data-field="video-visibility" ${visibility === "private" ? "checked" : ""} />
                <span>Private (YouTube Login)</span>
              </label>
            </div>
          </div>

          <div class="form-field">
            <label class="form-label">Custom Thumbnail URL <span class="form-optional">(optional)</span></label>
            <input type="text" class="form-input" data-field="video-thumb" placeholder="Leave blank for default poster" value="${escapeHtml(video.thumbnail || "")}" />
          </div>
          <div class="form-field">
            <label class="form-label">Access Note <span class="form-optional">(optional)</span></label>
            <input type="text" class="form-input" data-field="video-note" placeholder="e.g. Invited Google accounts only" value="${escapeHtml(video.accessNote || "")}" />
          </div>
        </div>
      </div>
    `;
  }

  function renderForm(pin) {
    const isEdit = Boolean(pin);
    const today = new Date().toISOString().slice(0, 10);
    const hasMatchingTrip = pin?.tripId && availableTrips.some((t) => t.id === pin.tripId);
    const selectedTripId = hasMatchingTrip ? pin.tripId : availableTrips[0]?.id || "__new__";

    const hasPhotosClient = Boolean(getEffectivePhotosClientId());
    const hasActiveToken = Boolean(photosPicker?.hasActiveToken?.());

    const tripOptions = availableTrips
      .map(
        (t) =>
          `<option value="${escapeHtml(t.id)}" ${t.id === selectedTripId ? "selected" : ""}>${escapeHtml(t.name)}</option>`
      )
      .join("");

    const authorOptions = availableAuthors
      .map((a) => `<option value="${escapeHtml(a)}"></option>`)
      .join("");

    const palette = buildSwatchPalette(activeTripPalette);
    const swatchesHtml = palette
      .map(
        (hex, i) => `
        <button
          type="button"
          class="color-swatch ${i === 0 ? "is-selected" : ""}"
          style="--swatch-color: ${hex}"
          data-action="pick-color"
          data-color="${hex}"
          aria-label="Trip color ${hex}"
        ></button>
      `
      )
      .join("");

    const albumsHtml = (pin?.albums || []).map((a, idx) => renderAlbumRow(a, idx)).join("");
    const videosHtml = (pin?.videos || []).map((v, idx) => renderVideoRow(v, idx)).join("");
    const existingThumb = String(pin?.thumbnail || "").trim();
    const showThumbPreview = existingThumb.startsWith("data:image/");

    const saveLabel = isEdit
      ? isCloudMode
        ? "Save Changes to Cloud"
        : "Save Changes"
      : isCloudMode
        ? "Save Pin to Cloud"
        : "Save Pin to Draft";

    modalEl.innerHTML = `
      <header class="modal-header">
        <div>
          <p class="eyebrow">Pin Studio</p>
          <h2 id="editor-heading" class="modal-title">${isEdit ? "Edit Travel Memory" : "Pin a New Memory"}</h2>
        </div>
        <button type="button" id="btn-close-editor" class="icon-btn icon-btn--sm" aria-label="Close pin editor">
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round">
            <line x1="18" y1="6" x2="6" y2="18"></line>
            <line x1="6" y1="6" x2="18" y2="18"></line>
          </svg>
        </button>
      </header>

      <div class="modal-body">
        <div id="editor-errors" class="form-errors" role="alert" hidden></div>

        <!-- Media Import Tools: Local JPEG EXIF + Google Photos Picker -->
        <div class="import-tools-stack">
          <!-- Client-side EXIF Dropzone -->
          <div id="exif-dropzone" class="exif-dropzone" role="region" aria-label="Read JPEG EXIF metadata">
            <div class="exif-dropzone__info">
              <span class="exif-dropzone__icon" aria-hidden="true">
                <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"></path>
                  <circle cx="12" cy="13" r="4"></circle>
                </svg>
              </span>
              <div>
                <p class="exif-dropzone__title">Drop a JPEG to auto-fill GPS &amp; Date</p>
                <p class="exif-dropzone__sub">Reads EXIF metadata locally in your browser — photos are never uploaded.</p>
                <div id="exif-status" class="exif-status" hidden></div>
              </div>
            </div>
            <div>
              <input type="file" id="input-exif-file" accept=".jpg,.jpeg,image/jpeg" class="sr-only" />
              <label for="input-exif-file" id="btn-exif-browse" class="btn btn--secondary btn--sm">Choose JPEG</label>
            </div>
          </div>

          <!-- Google Photos Picker API Card (ACL-only default, zero PII) -->
          <div id="photos-picker-box" class="picker-box" role="region" aria-label="Pick from Google Photos">
            <div class="picker-box__head">
              <div class="picker-box__title-group">
                <span class="picker-box__icon" aria-hidden="true">
                  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">
                    <rect x="3" y="4.5" width="18" height="15" rx="2.5"></rect>
                    <circle cx="8.8" cy="10" r="1.5"></circle>
                    <path d="M21 16.5l-5-4.8-6.5 6.3"></path>
                  </svg>
                </span>
                <div>
                  <p class="picker-box__title">Google Photos Picker</p>
                  <p class="picker-box__sub">Pull capture date privately without storing filenames, camera EXIF, or Google media IDs.</p>
                </div>
              </div>
              <span class="picker-box__privacy-pill">Zero PII · ACL default</span>
            </div>

            <label class="picker-box__optin">
              <input type="checkbox" id="picker-optin-thumb" />
              <span>Generate EXIF-scrubbed preview thumbnail (off = ACL-only pin, zero image bytes saved)</span>
            </label>

            <div class="picker-box__actions">
              ${
                hasPhotosClient
                  ? `<button type="button" id="btn-photos-picker" class="btn btn--secondary btn--sm">Pick from Google Photos</button>
                     <button type="button" id="btn-picker-cancel" class="btn btn--ghost btn--sm" hidden>Cancel</button>
                     <button type="button" id="btn-picker-revoke" class="btn btn--danger btn--sm" ${hasActiveToken ? "" : "hidden"}>Revoke Token</button>`
                  : `<span class="picker-box__unconfigured">Add an OAuth Web Client ID in Settings to enable Google Photos Picker.</span>
                     <button type="button" id="btn-picker-open-settings" class="btn btn--secondary btn--sm">Configure in Settings</button>`
              }
            </div>

            <a id="picker-open-link" class="picker-box__fallback-link" href="#" target="_blank" rel="noopener noreferrer" hidden>
              Popup blocked? Open Google Photos Picker in a new tab ↗
            </a>

            <div id="picker-status" class="picker-status" role="status" aria-live="polite" hidden></div>
          </div>
        </div>

        <form id="pin-editor-form" class="form-stack" style="margin-top: 16px;" novalidate>
          <div class="form-grid">
            <div class="form-field">
              <label for="input-pin-title" class="form-label">Memory Title</label>
              <input type="text" id="input-pin-title" class="form-input" required placeholder="e.g. Morning Mist at Fushimi Inari" value="${escapeHtml(pin?.title || "")}" />
            </div>

            <div class="form-field">
              <label for="input-pin-location" class="form-label">Location</label>
              <input type="text" id="input-pin-location" class="form-input" placeholder="e.g. Kyoto, Japan" value="${escapeHtml(pin?.location || "")}" />
            </div>

            <div class="form-field">
              <label for="input-pin-date" class="form-label">Date</label>
              <input type="date" id="input-pin-date" class="form-input" value="${escapeHtml(pin?.date || today)}" />
            </div>

            <div class="form-field">
              <label for="input-pin-author" class="form-label">Friend / Author</label>
              <input type="text" id="input-pin-author" class="form-input" list="author-suggestions" placeholder="e.g. Maya" value="${escapeHtml(pin?.author || "")}" />
              <datalist id="author-suggestions">${authorOptions}</datalist>
            </div>
          </div>

          <div class="coord-row">
            <div class="form-field">
              <label for="input-pin-lat" class="form-label">Latitude</label>
              <input type="number" step="any" min="-90" max="90" id="input-pin-lat" class="form-input form-input--mono" required placeholder="35.0116" value="${pin?.lat ?? ""}" />
            </div>
            <div class="form-field">
              <label for="input-pin-lng" class="form-label">Longitude</label>
              <input type="number" step="any" min="-180" max="180" id="input-pin-lng" class="form-input form-input--mono" required placeholder="135.7681" value="${pin?.lng ?? ""}" />
            </div>
            <button type="button" id="btn-pick-on-map" class="btn btn--secondary" title="Click on the map to choose coordinates">
              <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"></path>
                <circle cx="12" cy="10" r="3"></circle>
              </svg>
              Pick on Map
            </button>
          </div>

          <div class="form-field">
            <label for="input-pin-trip" class="form-label">Trip</label>
            <select id="input-pin-trip" class="form-select">
              ${tripOptions}
              <option value="__new__" ${selectedTripId === "__new__" ? "selected" : ""}>+ Create a new trip…</option>
            </select>

            <div id="new-trip-fields" class="new-trip-box" ${selectedTripId === "__new__" ? "" : "hidden"}>
              <div class="form-grid">
                <div class="form-field">
                  <label for="input-new-trip-name" class="form-label">New Trip Name</label>
                  <input type="text" id="input-new-trip-name" class="form-input" placeholder="e.g. Autumn in Japan 2026" />
                </div>
                <div class="form-field">
                  <label for="input-new-trip-color" class="form-label">Accent Color</label>
                  <div style="display:flex;align-items:center;gap:10px;">
                    <div class="color-swatches">${swatchesHtml}</div>
                    <input type="color" id="input-new-trip-color" value="${palette[0]}" aria-label="Custom trip hex color" style="width:32px;height:28px;border:none;background:none;cursor:pointer;" />
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div class="form-field">
            <label for="input-pin-notes" class="form-label">Story &amp; Notes</label>
            <textarea id="input-pin-notes" class="form-textarea" placeholder="What happened here? Favorite coffee spot, trail notes, funny moment…">${escapeHtml(pin?.notes || "")}</textarea>
          </div>

          <div class="form-field">
            <label for="input-pin-thumbnail" class="form-label">Cover Thumbnail Path or URL <span class="form-optional">(optional)</span></label>
            <input type="text" id="input-pin-thumbnail" class="form-input" placeholder="Leave blank for an ACL-only pin (no public image)" value="${escapeHtml(existingThumb)}" />
            <div id="thumb-url-warning" class="exif-status is-warning" hidden>
              Expiring Google Photos URLs stop loading after ~60 minutes and are stripped on save. Use a shared album link below or opt into an EXIF-scrubbed preview thumbnail above.
            </div>
            <div id="picker-thumb-preview" class="thumb-preview-bar" ${showThumbPreview ? "" : "hidden"}>
              <img id="picker-thumb-preview-img" class="thumb-preview-bar__img" src="${showThumbPreview ? escapeHtml(existingThumb) : ""}" alt="Scrubbed thumbnail preview" />
              <div class="thumb-preview-bar__meta">
                <span class="thumb-preview-bar__label">EXIF-scrubbed preview thumbnail ready</span>
                <button type="button" id="btn-clear-thumb" class="btn btn--ghost btn--sm">Clear (ACL-only)</button>
              </div>
            </div>
            <p class="form-help">Leave blank to create a privacy-by-ACL pin with zero image bytes stored.</p>
          </div>

          <!-- Linked Albums Repeater -->
          <section class="editor-section" aria-label="Linked photo albums">
            <div class="editor-section__header">
              <h3 class="editor-section__title">Linked Photo Albums</h3>
              <button type="button" id="btn-add-album" class="btn btn--secondary btn--sm">+ Add Album</button>
            </div>
            <div id="editor-albums-list" class="repeater-list">${albumsHtml}</div>
          </section>

          <!-- YouTube Videos Repeater -->
          <section class="editor-section" aria-label="Linked YouTube videos">
            <div class="editor-section__header">
              <h3 class="editor-section__title">YouTube Videos</h3>
              <button type="button" id="btn-add-video" class="btn btn--secondary btn--sm">+ Add Video</button>
            </div>
            <div id="editor-videos-list" class="repeater-list">${videosHtml}</div>
          </section>
        </form>
      </div>

      <footer class="modal-footer">
        <div>
          ${isEdit ? `<button type="button" id="btn-delete-pin" class="btn btn--danger btn--sm">Delete Pin</button>` : ""}
        </div>
        <div style="display:flex;align-items:center;gap:8px;">
          <button type="button" id="btn-cancel-editor" class="btn btn--secondary">Cancel</button>
          <button type="submit" form="pin-editor-form" id="btn-save-pin" class="btn btn--primary">${saveLabel}</button>
        </div>
      </footer>
    `;

    attachDynamicBindings();
  }

  function showExifStatus(message, isWarning = false) {
    const statusEl = modalEl.querySelector("#exif-status");
    if (!statusEl) return;
    statusEl.textContent = message;
    statusEl.classList.toggle("is-warning", isWarning);
    statusEl.hidden = false;
  }

  function showPickerStatus(message, isWarning = false) {
    const statusEl = modalEl.querySelector("#picker-status");
    if (!statusEl) return;
    statusEl.textContent = message;
    statusEl.classList.toggle("is-warning", isWarning);
    statusEl.hidden = !message;
  }

  function updateThumbPreview(dataUrl) {
    const bar = modalEl.querySelector("#picker-thumb-preview");
    const img = modalEl.querySelector("#picker-thumb-preview-img");
    if (!bar || !img) return;
    if (dataUrl && dataUrl.startsWith("data:image/")) {
      img.src = dataUrl;
      bar.hidden = false;
    } else {
      img.removeAttribute("src");
      bar.hidden = true;
    }
  }

  function updateThumbnailWarning() {
    const input = modalEl.querySelector("#input-pin-thumbnail");
    const warnEl = modalEl.querySelector("#thumb-url-warning");
    if (!input || !warnEl) return;
    const val = input.value.trim();
    warnEl.hidden = !isExpiringGooglePhotosUrl(val);
    if (!val.startsWith("data:image/")) {
      updateThumbPreview("");
    }
  }

  function syncPickerButtons() {
    const pickBtn = modalEl.querySelector("#btn-photos-picker");
    const cancelBtn = modalEl.querySelector("#btn-picker-cancel");
    const revokeBtn = modalEl.querySelector("#btn-picker-revoke");
    if (pickBtn) {
      pickBtn.disabled = isPickingPhotos;
      pickBtn.textContent = isPickingPhotos ? "Waiting for Google Photos…" : "Pick from Google Photos";
    }
    if (cancelBtn) {
      cancelBtn.hidden = !isPickingPhotos;
    }
    if (revokeBtn) {
      revokeBtn.hidden = isPickingPhotos || !photosPicker?.hasActiveToken?.();
    }
  }

  async function handleStartPhotosPick() {
    if (!photosPicker || isPickingPhotos) return;
    const clientId = getEffectivePhotosClientId();
    if (!clientId) {
      showPickerStatus("Configure a Google OAuth Web Client ID in Settings first.", true);
      return;
    }
    photosPicker.setClientId?.(clientId);

    const optInCheckbox = modalEl.querySelector("#picker-optin-thumb");
    const generateThumbnail = Boolean(optInCheckbox?.checked);
    const fallbackLink = modalEl.querySelector("#picker-open-link");
    if (fallbackLink) {
      fallbackLink.hidden = true;
      fallbackLink.href = "#";
    }

    isPickingPhotos = true;
    syncPickerButtons();
    showPickerStatus("Opening Google Photos Picker…", false);

    try {
      const result = await photosPicker.pickPhotos({
        generateThumbnail,
        onStatus: (status) => {
          if (!isOpen()) return;
          if (status?.stage === "picking") {
            if (status.popupBlocked && status.pickerUri && fallbackLink) {
              fallbackLink.href = status.pickerUri;
              fallbackLink.hidden = false;
              showPickerStatus("Popup was blocked by your browser — use the link above to open Google Photos.", true);
            } else {
              showPickerStatus("Select your photos in Google Photos, then click Done…", false);
            }
          } else if (status?.stage === "loading" || status?.stage === "thumbnail") {
            showPickerStatus(
              generateThumbnail
                ? "Scrubbing preview thumbnail via canvas (removing EXIF)…"
                : "Reading capture dates and cleaning up picker session…",
              false
            );
          }
        },
      });

      if (!isOpen()) return;
      if (fallbackLink) fallbackLink.hidden = true;

      const dateInput = modalEl.querySelector("#input-pin-date");
      if (result.earliestDate && dateInput && (!dateInput.value.trim() || (!editingPin && !dateWasUserEdited))) {
        dateInput.value = result.earliestDate;
      }

      if (generateThumbnail && result.scrubbedThumbnailDataUrl) {
        const thumbInput = modalEl.querySelector("#input-pin-thumbnail");
        if (thumbInput) {
          thumbInput.value = result.scrubbedThumbnailDataUrl;
          updateThumbPreview(result.scrubbedThumbnailDataUrl);
          updateThumbnailWarning();
        }
      }

      const pickMapBtn = modalEl.querySelector("#btn-pick-on-map");
      if (pickMapBtn) {
        pickMapBtn.classList.add("is-highlighted");
      }

      const summaryParts = [
        `Selected ${result.count} ${result.count === 1 ? "item" : "items"}`,
        result.earliestDate ? `Date: ${result.earliestDate}` : null,
        "Session deleted · Zero PII retained · Tap 'Pick on Map' to set location",
      ].filter(Boolean);

      const finalMsg = result.thumbnailWarning
        ? `${summaryParts.join(" · ")} (${result.thumbnailWarning})`
        : summaryParts.join(" · ");

      showPickerStatus(finalMsg, Boolean(result.thumbnailWarning));
    } catch (err) {
      if (!isOpen()) return;
      if (fallbackLink) fallbackLink.hidden = true;
      const msg = err?.message || "Google Photos pick was cancelled.";
      const isCancelled = err?.code === "cancelled" || /cancel/i.test(msg);
      showPickerStatus(
        isCancelled ? "Google Photos selection cancelled · Picker session deleted." : msg,
        !isCancelled
      );
    } finally {
      isPickingPhotos = false;
      syncPickerButtons();
    }
  }

  async function handleExifFile(file) {
    if (!file) return;
    showExifStatus(`Reading EXIF from ${file.name}…`, false);
    const result = await extractPhotoExif(file);

    const latInput = modalEl.querySelector("#input-pin-lat");
    const lngInput = modalEl.querySelector("#input-pin-lng");
    const dateInput = modalEl.querySelector("#input-pin-date");

    const foundParts = [];
    if (result.lat !== null && result.lng !== null) {
      if (latInput) latInput.value = String(result.lat);
      if (lngInput) lngInput.value = String(result.lng);
      foundParts.push(`GPS (${result.lat.toFixed(5)}, ${result.lng.toFixed(5)})`);
    }
    if (result.date) {
      if (dateInput) dateInput.value = result.date;
      foundParts.push(`date ${result.date}`);
    }

    if (foundParts.length > 0) {
      showExifStatus(`Extracted ${foundParts.join(" and ")} locally (file never uploaded).`, false);
    } else {
      showExifStatus(
        "No GPS or capture date found in that JPEG. You can still pick coordinates on the map.",
        true
      );
    }
  }

  function collectFormPayload() {
    const title = modalEl.querySelector("#input-pin-title").value.trim();
    const location = modalEl.querySelector("#input-pin-location").value.trim();
    const date = modalEl.querySelector("#input-pin-date").value.trim();
    const author = modalEl.querySelector("#input-pin-author").value.trim();
    const latRaw = modalEl.querySelector("#input-pin-lat").value.trim();
    const lngRaw = modalEl.querySelector("#input-pin-lng").value.trim();
    const lat = latRaw === "" ? NaN : Number(latRaw);
    const lng = lngRaw === "" ? NaN : Number(lngRaw);
    const notes = modalEl.querySelector("#input-pin-notes").value.trim();
    const thumbnail = modalEl.querySelector("#input-pin-thumbnail").value.trim();

    const tripSelectVal = modalEl.querySelector("#input-pin-trip").value;
    let tripId = tripSelectVal;
    let newTrip = null;

    if (tripSelectVal === "__new__") {
      const newTripName = modalEl.querySelector("#input-new-trip-name").value.trim();
      const newTripColor = modalEl.querySelector("#input-new-trip-color").value || TRIP_COLOR_PALETTE[0];
      if (newTripName) {
        tripId = generateId("trip", newTripName);
        newTrip = sanitizeTripForStorage({ id: tripId, name: newTripName, color: newTripColor });
      } else {
        tripId = "";
      }
    }

    const albums = [];
    for (const row of modalEl.querySelectorAll("[data-album-row]")) {
      const albumUrl = row.querySelector('[data-field="album-url"]').value.trim();
      const albumTitle = row.querySelector('[data-field="album-title"]').value.trim();
      const accessNote = row.querySelector('[data-field="album-note"]').value.trim();
      if (!albumUrl && !albumTitle) continue;
      albums.push({
        title: albumTitle || "Shared Photo Album",
        url: albumUrl,
        provider: detectAlbumProvider(albumUrl),
        accessNote: accessNote || "Shared album — access controlled by provider",
      });
    }

    const videos = [];
    for (const row of modalEl.querySelectorAll("[data-video-row]")) {
      const videoUrl = row.querySelector('[data-field="video-url"]').value.trim();
      const videoTitle = row.querySelector('[data-field="video-title"]').value.trim();
      const checkedVis = row.querySelector('[data-field="video-visibility"]:checked');
      const visibility = checkedVis?.value === "private" ? "private" : "unlisted";
      const customThumb = row.querySelector('[data-field="video-thumb"]').value.trim();
      const accessNote = row.querySelector('[data-field="video-note"]').value.trim();
      if (!videoUrl && !videoTitle) continue;

      const videoId = extractYouTubeId(videoUrl) || "";
      videos.push({
        title: videoTitle || (visibility === "private" ? "Private Video" : "Travel Video"),
        url: videoUrl || (videoId ? `https://www.youtube.com/watch?v=${videoId}` : ""),
        videoId,
        visibility,
        thumbnail: customThumb,
        accessNote,
      });
    }

    const rawPin = {
      id: editingPin?.id || generateId("pin", title),
      title,
      location,
      lat,
      lng,
      date,
      tripId,
      author,
      notes,
      thumbnail,
      photos: preservedPhotos,
      albums,
      videos,
      updatedAt: new Date().toISOString().slice(0, 10),
    };

    const pin = sanitizePinForStorage(rawPin);
    return { pin, newTrip };
  }

  function showFormErrors(errors) {
    const el = modalEl.querySelector("#editor-errors");
    if (!el) return;
    if (!errors.length) {
      el.hidden = true;
      el.innerHTML = "";
      return;
    }
    el.innerHTML = `<strong>Please check the following:</strong><ul>${errors
      .map((err) => `<li>${escapeHtml(err)}</li>`)
      .join("")}</ul>`;
    el.hidden = false;
    el.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  function attachDynamicBindings() {
    const dropzone = modalEl.querySelector("#exif-dropzone");
    const fileInput = modalEl.querySelector("#input-exif-file");
    const tripSelect = modalEl.querySelector("#input-pin-trip");
    const newTripFields = modalEl.querySelector("#new-trip-fields");
    const colorInput = modalEl.querySelector("#input-new-trip-color");
    const dateInput = modalEl.querySelector("#input-pin-date");
    const thumbInput = modalEl.querySelector("#input-pin-thumbnail");
    const form = modalEl.querySelector("#pin-editor-form");

    fileInput?.addEventListener("change", () => {
      const file = fileInput.files?.[0];
      if (file) handleExifFile(file);
    });

    dropzone?.addEventListener("dragover", (event) => {
      event.preventDefault();
      dropzone.classList.add("is-dragover");
    });

    dropzone?.addEventListener("dragleave", () => {
      dropzone.classList.remove("is-dragover");
    });

    dropzone?.addEventListener("drop", (event) => {
      event.preventDefault();
      dropzone.classList.remove("is-dragover");
      const file = event.dataTransfer?.files?.[0];
      if (file) handleExifFile(file);
    });

    dateInput?.addEventListener("change", () => {
      dateWasUserEdited = true;
    });

    thumbInput?.addEventListener("input", updateThumbnailWarning);

    tripSelect?.addEventListener("change", () => {
      if (newTripFields) {
        newTripFields.hidden = tripSelect.value !== "__new__";
      }
    });

    colorInput?.addEventListener("input", () => {
      modalEl.querySelectorAll(".color-swatch").forEach((s) => s.classList.remove("is-selected"));
    });

    form?.addEventListener("submit", async (event) => {
      event.preventDefault();
      const { pin, newTrip } = collectFormPayload();
      const validation = validatePin(pin);
      const errors = [...(validation.errors || [])];

      if (modalEl.querySelector("#input-pin-trip").value === "__new__" && !newTrip) {
        errors.push("Enter a name for the new trip or select an existing trip.");
      }

      for (const video of pin.videos) {
        if (!video.videoId && !video.url) {
          errors.push("Each video needs a valid YouTube URL or 11-character video ID.");
        }
      }

      if (!validation.valid || errors.length > 0) {
        showFormErrors(errors);
        return;
      }

      showFormErrors([]);
      const saveBtn = modalEl.querySelector("#btn-save-pin");
      const prevLabel = saveBtn?.textContent || "Save";
      if (saveBtn) {
        saveBtn.disabled = true;
        saveBtn.textContent = isCloudMode ? "Saving to Cloud…" : "Saving…";
      }

      try {
        await onSave?.({ pin, newTrip, isEdit: Boolean(editingPin) });
        close();
      } catch (err) {
        showFormErrors([err?.message || "Could not save pin. Please try again."]);
      } finally {
        if (saveBtn && saveBtn.isConnected) {
          saveBtn.disabled = false;
          saveBtn.textContent = prevLabel;
        }
      }
    });
  }

  // Delegated click & input handlers inside modal
  modalEl.addEventListener("click", async (event) => {
    if (event.target.closest("#btn-close-editor") || event.target.closest("#btn-cancel-editor")) {
      close();
      return;
    }

    if (event.target.closest("#btn-photos-picker")) {
      handleStartPhotosPick();
      return;
    }

    if (event.target.closest("#btn-picker-cancel")) {
      photosPicker?.cancelActivePick?.();
      isPickingPhotos = false;
      syncPickerButtons();
      showPickerStatus("Cancelling Google Photos Picker and deleting session…", false);
      return;
    }

    if (event.target.closest("#btn-picker-revoke")) {
      try {
        await photosPicker?.revokeSession?.();
        syncPickerButtons();
        showPickerStatus("Google Photos access token revoked from memory.", false);
      } catch (err) {
        showPickerStatus(err?.message || "Could not revoke token.", true);
      }
      return;
    }

    if (event.target.closest("#btn-picker-open-settings")) {
      close();
      onOpenPickerSettings?.();
      return;
    }

    if (event.target.closest("#btn-clear-thumb")) {
      const thumbInput = modalEl.querySelector("#input-pin-thumbnail");
      if (thumbInput) thumbInput.value = "";
      updateThumbPreview("");
      updateThumbnailWarning();
      return;
    }

    if (event.target.closest("#btn-delete-pin") && editingPin) {
      const targetId = editingPin.id;
      const targetTitle = editingPin.title;
      const delBtn = modalEl.querySelector("#btn-delete-pin");
      if (delBtn) delBtn.disabled = true;
      try {
        await onDelete?.(targetId, targetTitle);
        close();
      } catch (err) {
        if (delBtn && delBtn.isConnected) delBtn.disabled = false;
        showFormErrors([err?.message || "Could not delete pin."]);
      }
      return;
    }

    const pickBtn = event.target.closest("#btn-pick-on-map");
    if (pickBtn) {
      pickBtn.classList.remove("is-highlighted");
      isTemporarilyHiddenForPick = true;
      backdropEl.hidden = true;
      backdropEl.setAttribute("aria-hidden", "true");
      onStartPickLocation?.({
        onPicked: ({ lat, lng }) => {
          isTemporarilyHiddenForPick = false;
          backdropEl.hidden = false;
          backdropEl.setAttribute("aria-hidden", "false");
          const latInput = modalEl.querySelector("#input-pin-lat");
          const lngInput = modalEl.querySelector("#input-pin-lng");
          if (latInput) latInput.value = Number(lat).toFixed(6);
          if (lngInput) lngInput.value = Number(lng).toFixed(6);
          modalEl.focus();
        },
        onCancelled: () => {
          isTemporarilyHiddenForPick = false;
          backdropEl.hidden = false;
          backdropEl.setAttribute("aria-hidden", "false");
          modalEl.focus();
        },
      });
      return;
    }

    const swatch = event.target.closest('[data-action="pick-color"]');
    if (swatch) {
      const hex = swatch.getAttribute("data-color");
      const colorInput = modalEl.querySelector("#input-new-trip-color");
      if (colorInput && hex) colorInput.value = hex;
      modalEl.querySelectorAll(".color-swatch").forEach((el) => {
        el.classList.toggle("is-selected", el === swatch);
      });
      return;
    }

    if (event.target.closest("#btn-add-album")) {
      const list = modalEl.querySelector("#editor-albums-list");
      if (list) {
        const idx = list.querySelectorAll("[data-album-row]").length;
        list.insertAdjacentHTML("beforeend", renderAlbumRow({}, idx));
      }
      return;
    }

    if (event.target.closest("#btn-add-video")) {
      const list = modalEl.querySelector("#editor-videos-list");
      if (list) {
        const idx = list.querySelectorAll("[data-video-row]").length;
        list.insertAdjacentHTML("beforeend", renderVideoRow({}, idx));
      }
      return;
    }

    const removeBtn = event.target.closest('[data-action="remove-row"]');
    if (removeBtn) {
      removeBtn.closest(".repeater-item")?.remove();
    }
  });

  // Live provider & YouTube ID detection + visibility card highlight
  modalEl.addEventListener("input", (event) => {
    const albumUrlInput = event.target.closest('[data-field="album-url"]');
    if (albumUrlInput) {
      const row = albumUrlInput.closest("[data-album-row]");
      const badge = row?.querySelector("[data-album-provider]");
      if (badge) {
        const provider = detectAlbumProvider(albumUrlInput.value.trim());
        badge.textContent = PROVIDER_NAMES[provider] || "External Link";
      }
      return;
    }

    const ytUrlInput = event.target.closest('[data-field="video-url"]');
    if (ytUrlInput) {
      const row = ytUrlInput.closest("[data-video-row]");
      const status = row?.querySelector("[data-yt-status]");
      if (status) {
        const raw = ytUrlInput.value.trim();
        const id = extractYouTubeId(raw);
        if (id) {
          status.textContent = `ID: ${id}`;
          status.classList.remove("yt-detect-pill--warn");
        } else {
          status.textContent = raw ? "Unrecognized YouTube URL" : "Paste YouTube URL or ID";
          status.classList.add("yt-detect-pill--warn");
        }
      }
    }
  });

  modalEl.addEventListener("change", (event) => {
    const visRadio = event.target.closest('[data-field="video-visibility"]');
    if (visRadio) {
      const group = visRadio.closest(".visibility-toggle");
      group?.querySelectorAll(".visibility-option").forEach((label) => {
        const input = label.querySelector("input");
        label.classList.toggle("is-checked", Boolean(input?.checked));
      });
    }
  });

  backdropEl.addEventListener("click", (event) => {
    if (event.target === backdropEl) {
      close();
    }
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && isOpen() && !isTemporarilyHiddenForPick) {
      close();
    }
  });

  function openCreate({ trips = [], authors = [], defaultCoords = null, tripPalette = null, cloudMode = false } = {}) {
    editingPin = null;
    availableTrips = trips;
    availableAuthors = authors;
    activeTripPalette = buildSwatchPalette(tripPalette);
    preservedPhotos = [];
    isCloudMode = Boolean(cloudMode);
    isTemporarilyHiddenForPick = false;
    isPickingPhotos = false;
    dateWasUserEdited = false;

    const seed = defaultCoords
      ? { lat: Number(defaultCoords.lat.toFixed(6)), lng: Number(defaultCoords.lng.toFixed(6)) }
      : null;
    renderForm(seed);
    backdropEl.hidden = false;
    backdropEl.setAttribute("aria-hidden", "false");
    modalEl.querySelector("#input-pin-title")?.focus();
  }

  function openEdit(pin, { trips = [], authors = [], tripPalette = null, cloudMode = false } = {}) {
    editingPin = pin;
    availableTrips = trips;
    availableAuthors = authors;
    activeTripPalette = buildSwatchPalette(tripPalette);
    preservedPhotos = Array.isArray(pin.photos) ? pin.photos.map((p) => ({ ...p })) : [];
    isCloudMode = Boolean(cloudMode);
    isTemporarilyHiddenForPick = false;
    isPickingPhotos = false;
    dateWasUserEdited = Boolean(pin?.date);

    renderForm(pin);
    backdropEl.hidden = false;
    backdropEl.setAttribute("aria-hidden", "false");
    modalEl.querySelector("#input-pin-title")?.focus();
  }

  function close() {
    if (isPickingPhotos) {
      photosPicker?.cancelActivePick?.();
      isPickingPhotos = false;
    }
    isTemporarilyHiddenForPick = false;
    if (backdropEl.hidden) return;
    backdropEl.hidden = true;
    backdropEl.setAttribute("aria-hidden", "true");
    modalEl.replaceChildren();
    editingPin = null;
  }

  return {
    openCreate,
    openEdit,
    close,
    isOpen,
  };
}
