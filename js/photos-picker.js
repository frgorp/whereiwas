/**
 * Where I Was — Privacy-First Google Photos Picker API Client
 *
 * Strict Zero-PII design:
 *  - Requests ONLY `photospicker.mediaitems.readonly` (never email, profile, openid, or photoslibrary).
 *  - Lazy-loads Google Identity Services (GIS) ONLY on explicit user click (or reuses existing
 *    `window.google.accounts.oauth2` / injected `loadGsiImpl` for testing).
 *  - Holds the OAuth access token strictly in closure memory (never localStorage, sessionStorage,
 *    cookies, window globals, or DOM).
 *  - Scrubs every picked item immediately into `{ kind, date: "YYYY-MM-DD" | null }`, discarding
 *    Google media IDs, original filenames, camera/EXIF metadata, sub-second timestamps, and baseUrls.
 *  - Defaults to ACL-only (`generateThumbnail = false`): zero image bytes fetched or stored.
 *  - Opt-in preview thumbnail (`generateThumbnail = true`) re-encodes via an offscreen `<canvas>`
 *    (max 400px, JPEG <= 60KB), stripping 100% of binary EXIF/IPTC/XMP metadata.
 *  - Always sends `DELETE /v1/sessions/{id}` in `finally` on success, cancel, or error.
 */

export const PHOTOS_PICKER_SCOPE =
  "https://www.googleapis.com/auth/photospicker.mediaitems.readonly";

const GIS_SCRIPT_URL = "https://accounts.google.com/gsi/client";
const PICKER_API_BASE = "https://photospicker.googleapis.com/v1";
const GIS_LOAD_TIMEOUT_MS = 12000;
const DEFAULT_POLL_INTERVAL_MS = 3000;
const MIN_POLL_INTERVAL_MS = 500;
const MAX_POLL_INTERVAL_MS = 10000;
const DEFAULT_SESSION_TIMEOUT_MS = 10 * 60 * 1000;
const MAX_PICKED_ITEMS = 50;
const THUMB_MAX_DIM = 400;
const THUMB_MAX_BYTES = 60000;

let gsiLoadPromise = null;

function createCodedError(message, code) {
  const err = new Error(message);
  if (code) err.code = code;
  return err;
}

function parseDurationMs(value, fallbackMs) {
  if (typeof value === "number" && Number.isFinite(value) && value > 0) {
    return value;
  }
  if (typeof value === "string") {
    const trimmed = value.trim();
    const msMatch = trimmed.match(/^(\d+(?:\.\d+)?)ms$/i);
    if (msMatch) return Number(msMatch[1]);
    const secMatch = trimmed.match(/^(\d+(?:\.\d+)?)s$/i);
    if (secMatch) return Number(secMatch[1]) * 1000;
    const num = Number(trimmed);
    if (Number.isFinite(num) && num > 0) return num;
  }
  return fallbackMs;
}

function clampPollIntervalMs(value) {
  const parsed = parseDurationMs(value, DEFAULT_POLL_INTERVAL_MS);
  return Math.max(MIN_POLL_INTERVAL_MS, Math.min(MAX_POLL_INTERVAL_MS, Math.round(parsed)));
}

function extractDateOnly(isoTimestamp) {
  if (typeof isoTimestamp !== "string") return null;
  const match = isoTimestamp.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1900 || year > 2200 || month < 1 || month > 12 || day < 1 || day > 31) {
    return null;
  }
  return `${match[1]}-${match[2]}-${match[3]}`;
}

function buildAutocloseUri(pickerUri) {
  const raw = String(pickerUri || "").trim();
  if (!raw) return "";
  if (/\/autoclose(?:[?#]|$)/i.test(raw)) return raw;
  return `${raw.replace(/\/+$/, "")}/autoclose`;
}

function buildThumbnailFetchUrl(baseUrl) {
  const raw = String(baseUrl || "").trim();
  if (!raw) return "";
  if (/=w\d+/i.test(raw)) return raw;
  return `${raw}=w480-h480`;
}

function isWindowClosedSafe(win) {
  if (!win) return false;
  try {
    return Boolean(win.closed);
  } catch {
    return false;
  }
}

function closeWindowSafe(win) {
  if (!win) return;
  try {
    if (!win.closed && typeof win.close === "function") {
      win.close();
    }
  } catch {
    // Ignore cross-origin window close errors
  }
}

function loadGsiOAuth2() {
  if (typeof window !== "undefined" && window.google?.accounts?.oauth2?.initTokenClient) {
    return Promise.resolve(window.google.accounts.oauth2);
  }
  if (gsiLoadPromise) {
    return gsiLoadPromise;
  }
  if (typeof document === "undefined") {
    return Promise.reject(
      createCodedError("Google Identity Services requires a browser environment.", "env-error")
    );
  }

  gsiLoadPromise = new Promise((resolve, reject) => {
    let settled = false;
    const script = document.createElement("script");

    const fail = (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      gsiLoadPromise = null;
      script.remove();
      reject(err);
    };

    const timer = setTimeout(() => {
      fail(createCodedError("Timed out loading Google Identity Services.", "gsi-timeout"));
    }, GIS_LOAD_TIMEOUT_MS);

    script.src = GIS_SCRIPT_URL;
    script.async = true;
    script.defer = true;
    script.dataset.wiwGsi = "1";

    script.onload = () => {
      if (settled) return;
      if (window.google?.accounts?.oauth2?.initTokenClient) {
        settled = true;
        clearTimeout(timer);
        resolve(window.google.accounts.oauth2);
      } else {
        fail(
          createCodedError(
            "Google Identity Services loaded without OAuth2 token client.",
            "gsi-unavailable"
          )
        );
      }
    };

    script.onerror = () => {
      fail(createCodedError("Failed to load Google Identity Services script.", "gsi-load-error"));
    };

    document.head.appendChild(script);
  });

  return gsiLoadPromise;
}

async function decodeImageFromBlob(blob) {
  if (typeof createImageBitmap === "function") {
    try {
      const bitmap = await createImageBitmap(blob);
      return {
        source: bitmap,
        width: bitmap.width,
        height: bitmap.height,
        cleanup: () => {
          try {
            bitmap.close?.();
          } catch {
            // Ignore cleanup errors
          }
        },
      };
    } catch {
      // Fall through to HTMLImageElement decode
    }
  }

  if (typeof Image === "undefined" || typeof URL?.createObjectURL !== "function") {
    throw createCodedError("Browser cannot decode image blob for canvas scrubbing.", "decode-error");
  }

  const objectUrl = URL.createObjectURL(blob);
  try {
    const img = await new Promise((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(createCodedError("Image decode failed.", "decode-error"));
      el.src = objectUrl;
    });
    return {
      source: img,
      width: img.naturalWidth || img.width || 0,
      height: img.naturalHeight || img.height || 0,
      cleanup: () => {
        URL.revokeObjectURL(objectUrl);
      },
    };
  } catch (err) {
    URL.revokeObjectURL(objectUrl);
    throw err;
  }
}

async function scrubBlobViaCanvas(blob, canvasFactory) {
  const decoded = await decodeImageFromBlob(blob);
  try {
    const srcW = decoded.width;
    const srcH = decoded.height;
    if (!srcW || !srcH) {
      throw createCodedError("Decoded preview image has invalid dimensions.", "decode-error");
    }

    const renderAt = (maxDim, quality) => {
      const scale = Math.min(1, maxDim / Math.max(srcW, srcH));
      const targetW = Math.max(1, Math.round(srcW * scale));
      const targetH = Math.max(1, Math.round(srcH * scale));
      const canvas = canvasFactory();
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        throw createCodedError("2D canvas context unavailable.", "canvas-error");
      }
      ctx.drawImage(decoded.source, 0, 0, targetW, targetH);
      return canvas.toDataURL("image/jpeg", quality);
    };

    const attempts = [
      [THUMB_MAX_DIM, 0.76],
      [THUMB_MAX_DIM, 0.64],
      [THUMB_MAX_DIM, 0.52],
      [300, 0.56],
      [240, 0.5],
    ];

    let dataUrl = "";
    for (const [dim, quality] of attempts) {
      dataUrl = renderAt(dim, quality);
      if (dataUrl && dataUrl.length <= THUMB_MAX_BYTES) {
        break;
      }
    }

    if (
      typeof dataUrl !== "string" ||
      (!dataUrl.startsWith("data:image/jpeg;base64,") &&
        !dataUrl.startsWith("data:image/webp;base64,"))
    ) {
      throw createCodedError("Canvas failed to produce a clean JPEG/WebP data URL.", "canvas-error");
    }

    return dataUrl;
  } finally {
    decoded.cleanup();
  }
}

/**
 * Creates a privacy-minimal Google Photos Picker API client.
 *
 * @param {object} [options]
 * @param {string} [options.clientId]
 * @param {typeof fetch} [options.fetchImpl]
 * @param {(url: string) => Window|null} [options.openWindowImpl]
 * @param {() => Promise<object>} [options.loadGsiImpl]
 * @param {() => HTMLCanvasElement} [options.canvasFactory]
 */
export function createPhotosPickerClient(options = {}) {
  let currentClientId = typeof options.clientId === "string" ? options.clientId.trim() : "";

  const fetchFn =
    typeof options.fetchImpl === "function"
      ? options.fetchImpl
      : (...args) => globalThis.fetch(...args);

  const openWindowFn =
    typeof options.openWindowImpl === "function"
      ? options.openWindowImpl
      : (url) => {
          if (typeof window === "undefined" || typeof window.open !== "function") return null;
          return window.open(url, "wiw_photos_picker", "popup=yes,width=640,height=760");
        };

  const loadGsiFn =
    typeof options.loadGsiImpl === "function" ? options.loadGsiImpl : loadGsiOAuth2;

  const canvasFactory =
    typeof options.canvasFactory === "function"
      ? options.canvasFactory
      : () => document.createElement("canvas");

  // Strictly closure-memory OAuth state (NEVER persisted or attached to window/DOM)
  let accessToken = "";
  let tokenExpiresAt = 0;
  let cachedOauth2 = null;
  let activePick = null;

  function hasActiveToken() {
    return Boolean(accessToken && Date.now() < tokenExpiresAt - 60000);
  }

  function clearMemoryToken() {
    accessToken = "";
    tokenExpiresAt = 0;
  }

  function setClientId(id) {
    const next = typeof id === "string" ? id.trim() : "";
    if (next !== currentClientId) {
      currentClientId = next;
      clearMemoryToken();
    }
  }

  async function acquireAccessToken({ forceRefresh = false } = {}) {
    if (!currentClientId) {
      throw createCodedError(
        "Google Photos OAuth Web Client ID is not configured. Add it in Settings first.",
        "missing-client-id"
      );
    }

    if (!forceRefresh && hasActiveToken()) {
      return accessToken;
    }

    const oauth2 = await loadGsiFn();
    cachedOauth2 = oauth2;

    if (!oauth2 || typeof oauth2.initTokenClient !== "function") {
      throw createCodedError(
        "Google OAuth2 token client is unavailable.",
        "gsi-unavailable"
      );
    }

    const tokenResp = await new Promise((resolve, reject) => {
      let settled = false;
      const done = (fn, val) => {
        if (settled) return;
        settled = true;
        fn(val);
      };

      const tokenClient = oauth2.initTokenClient({
        client_id: currentClientId,
        scope: PHOTOS_PICKER_SCOPE,
        callback: (response) => {
          if (!response || response.error || !response.access_token) {
            const code = response?.error || "oauth-error";
            const msg =
              code === "access_denied"
                ? "Google Photos access was denied."
                : "Could not authorize Google Photos Picker access.";
            done(reject, createCodedError(msg, code));
            return;
          }
          done(resolve, response);
        },
        error_callback: (err) => {
          const type = err?.type || "oauth-error";
          const msg =
            type === "popup_closed"
              ? "Google authorization window was closed before completing sign-in."
              : type === "popup_failed_to_open"
                ? "Google authorization popup was blocked by your browser."
                : "Google authorization failed.";
          done(reject, createCodedError(msg, type === "popup_closed" ? "cancelled" : type));
        },
      });

      try {
        tokenClient.requestAccessToken({ prompt: forceRefresh ? "consent" : "" });
      } catch (err) {
        done(reject, createCodedError(err?.message || "Failed to request Google token.", "oauth-error"));
      }
    });

    accessToken = String(tokenResp.access_token);
    const expiresInSec = Number(tokenResp.expires_in);
    const ttlMs = Number.isFinite(expiresInSec) && expiresInSec > 0 ? expiresInSec * 1000 : 3600000;
    tokenExpiresAt = Date.now() + ttlMs;
    return accessToken;
  }

  function cancelActivePick() {
    if (!activePick) return;
    activePick.cancel();
  }

  async function revokeSession() {
    cancelActivePick();
    const tokenToRevoke = accessToken;
    clearMemoryToken();
    if (!tokenToRevoke) return;

    const oauth2 =
      cachedOauth2 ||
      (typeof window !== "undefined" ? window.google?.accounts?.oauth2 : null);

    if (oauth2 && typeof oauth2.revoke === "function") {
      await new Promise((resolve) => {
        let finished = false;
        const finish = () => {
          if (finished) return;
          finished = true;
          clearTimeout(timer);
          resolve();
        };
        const timer = setTimeout(finish, 3000);
        try {
          oauth2.revoke(tokenToRevoke, finish);
        } catch {
          finish();
        }
      });
    }
  }

  async function pickPhotos({ generateThumbnail = false, onStatus } = {}) {
    if (activePick) {
      cancelActivePick();
    }

    const notify = (payload) => {
      if (typeof onStatus !== "function") return;
      try {
        onStatus(payload);
      } catch {
        // Ignore UI callback errors
      }
    };

    const abortController = typeof AbortController === "function" ? new AbortController() : null;
    let cancelled = false;
    let wakeSleep = null;
    let pickerWindow = null;

    const pickController = {
      cancel() {
        cancelled = true;
        try {
          abortController?.abort();
        } catch {
          // Ignore abort errors
        }
        closeWindowSafe(pickerWindow);
        if (wakeSleep) {
          const fn = wakeSleep;
          wakeSleep = null;
          fn();
        }
      },
    };
    activePick = pickController;

    const waitPollCycle = (delayMs) =>
      new Promise((resolve) => {
        if (cancelled) {
          resolve("cancelled");
          return;
        }
        let done = false;
        const finish = (reason) => {
          if (done) return;
          done = true;
          clearTimeout(mainTimer);
          clearInterval(closeWatcher);
          if (wakeSleep === onWake) wakeSleep = null;
          resolve(reason);
        };
        const onWake = () => finish("cancelled");
        wakeSleep = onWake;

        const mainTimer = setTimeout(() => finish("interval"), delayMs);
        const closeWatcher = setInterval(() => {
          if (cancelled) {
            finish("cancelled");
          } else if (pickerWindow && isWindowClosedSafe(pickerWindow)) {
            finish("popup-closed");
          }
        }, 200);
      });

    let token = "";
    let sessionId = "";

    try {
      notify({ stage: "authorizing" });
      token = await acquireAccessToken();
      if (cancelled) {
        throw createCodedError("Photo pick cancelled.", "cancelled");
      }

      notify({ stage: "creating-session" });

      const createSessionRequest = (bearer) =>
        fetchFn(`${PICKER_API_BASE}/sessions`, {
          method: "POST",
          headers: {
            Authorization: `Bearer ${bearer}`,
            "Content-Type": "application/json",
          },
          body: "{}",
          signal: abortController?.signal,
        });

      let sessionRes = await createSessionRequest(token);
      if (sessionRes.status === 401) {
        clearMemoryToken();
        token = await acquireAccessToken({ forceRefresh: true });
        if (cancelled) {
          throw createCodedError("Photo pick cancelled.", "cancelled");
        }
        sessionRes = await createSessionRequest(token);
      }

      if (!sessionRes.ok) {
        throw createCodedError(
          `Could not start Google Photos Picker session (HTTP ${sessionRes.status}).`,
          "session-create-failed"
        );
      }

      const sessionData = await sessionRes.json();
      sessionId = typeof sessionData?.id === "string" ? sessionData.id.trim() : "";
      const launchUri = buildAutocloseUri(sessionData?.pickerUri);

      if (!sessionId || !launchUri) {
        throw createCodedError(
          "Google Photos Picker returned an incomplete session.",
          "session-invalid"
        );
      }

      let pollIntervalMs = clampPollIntervalMs(sessionData?.pollingConfig?.pollInterval);
      const timeoutMs = parseDurationMs(
        sessionData?.pollingConfig?.timeoutIn,
        DEFAULT_SESSION_TIMEOUT_MS
      );
      const deadline = Date.now() + timeoutMs;

      pickerWindow = openWindowFn(launchUri);
      notify({
        stage: "picking",
        pickerUri: launchUri,
        sessionId,
        popupBlocked: !pickerWindow,
      });

      let mediaItemsReady = Boolean(sessionData?.mediaItemsSet);

      while (!mediaItemsReady) {
        if (cancelled) {
          throw createCodedError("Photo pick cancelled.", "cancelled");
        }
        if (Date.now() >= deadline) {
          throw createCodedError(
            "Google Photos Picker session timed out before photos were confirmed.",
            "timeout"
          );
        }

        const wakeReason = await waitPollCycle(pollIntervalMs);
        if (cancelled || wakeReason === "cancelled") {
          throw createCodedError("Photo pick cancelled.", "cancelled");
        }

        const pollRes = await fetchFn(
          `${PICKER_API_BASE}/sessions/${encodeURIComponent(sessionId)}`,
          {
            method: "GET",
            headers: { Authorization: `Bearer ${token}` },
            signal: abortController?.signal,
          }
        );

        if (!pollRes.ok) {
          throw createCodedError(
            `Google Photos Picker poll failed (HTTP ${pollRes.status}).`,
            "poll-failed"
          );
        }

        const pollData = await pollRes.json();
        if (pollData?.pollingConfig?.pollInterval != null) {
          pollIntervalMs = clampPollIntervalMs(pollData.pollingConfig.pollInterval);
        }

        if (pollData?.mediaItemsSet === true) {
          mediaItemsReady = true;
          break;
        }

        // If the popup closed before confirming selection, one final poll already ran above -> cancel cleanly
        if (wakeReason === "popup-closed" || (pickerWindow && isWindowClosedSafe(pickerWindow))) {
          throw createCodedError(
            "Google Photos Picker was closed before selecting photos.",
            "cancelled"
          );
        }
      }

      closeWindowSafe(pickerWindow);
      notify({ stage: "fetching", sessionId });

      // Fetch picked items (paginated up to MAX_PICKED_ITEMS) and scrub immediately
      const scrubbedItems = [];
      let firstPhotoBaseUrl = "";
      let pageToken = "";

      while (scrubbedItems.length < MAX_PICKED_ITEMS) {
        if (cancelled) {
          throw createCodedError("Photo pick cancelled.", "cancelled");
        }
        const remaining = MAX_PICKED_ITEMS - scrubbedItems.length;
        const qs = new URLSearchParams({
          sessionId,
          pageSize: String(remaining),
        });
        if (pageToken) {
          qs.set("pageToken", pageToken);
        }

        const listRes = await fetchFn(`${PICKER_API_BASE}/mediaItems?${qs.toString()}`, {
          method: "GET",
          headers: { Authorization: `Bearer ${token}` },
          signal: abortController?.signal,
        });

        if (!listRes.ok) {
          throw createCodedError(
            `Failed to read picked Google Photos items (HTTP ${listRes.status}).`,
            "media-list-failed"
          );
        }

        const listData = await listRes.json();
        const rawBatch = Array.isArray(listData?.mediaItems) ? listData.mediaItems : [];

        for (const rawItem of rawBatch) {
          if (scrubbedItems.length >= MAX_PICKED_ITEMS) break;
          const rawType = String(rawItem?.type || "").toUpperCase();
          const mime = String(rawItem?.mediaFile?.mimeType || "").toLowerCase();
          const kind = rawType === "VIDEO" || mime.startsWith("video/") ? "VIDEO" : "PHOTO";
          const date = extractDateOnly(rawItem?.createTime);

          // Keep ONLY { kind, date } — discard id, filename, camera/EXIF metadata, createTime, baseUrl
          scrubbedItems.push({ kind, date });

          if (
            generateThumbnail === true &&
            !firstPhotoBaseUrl &&
            kind === "PHOTO" &&
            typeof rawItem?.mediaFile?.baseUrl === "string" &&
            rawItem.mediaFile.baseUrl.trim()
          ) {
            firstPhotoBaseUrl = rawItem.mediaFile.baseUrl.trim();
          }
        }

        pageToken =
          typeof listData?.nextPageToken === "string" ? listData.nextPageToken.trim() : "";
        if (!pageToken || rawBatch.length === 0) {
          break;
        }
      }

      // Opt-in EXIF-scrubbed canvas preview thumbnail (strictly skipped by default)
      let scrubbedThumbnailDataUrl = "";
      let thumbnailWarning = null;

      if (generateThumbnail === true) {
        if (firstPhotoBaseUrl) {
          notify({ stage: "thumbnail", sessionId });
          try {
            const thumbUrl = buildThumbnailFetchUrl(firstPhotoBaseUrl);
            const imgRes = await fetchFn(thumbUrl, {
              method: "GET",
              headers: { Authorization: `Bearer ${token}` },
              mode: "cors",
              signal: abortController?.signal,
            });
            if (!imgRes.ok) {
              throw createCodedError(`Thumbnail HTTP ${imgRes.status}`, "thumb-http-error");
            }
            const blob = await imgRes.blob();
            scrubbedThumbnailDataUrl = await scrubBlobViaCanvas(blob, canvasFactory);
          } catch {
            scrubbedThumbnailDataUrl = "";
            thumbnailWarning =
              "Preview thumbnail could not be generated (browser CORS or decode blocked) — pin remains ACL-only with zero image bytes saved.";
          } finally {
            firstPhotoBaseUrl = "";
          }
        } else if (scrubbedItems.length > 0) {
          thumbnailWarning =
            "Only videos were selected — pin remains ACL-only (no preview thumbnail generated).";
        }
      }

      let photoCount = 0;
      let videoCount = 0;
      let earliestDate = null;
      let latestDate = null;

      for (const item of scrubbedItems) {
        if (item.kind === "VIDEO") {
          videoCount += 1;
        } else {
          photoCount += 1;
        }
        if (item.date) {
          if (!earliestDate || item.date < earliestDate) earliestDate = item.date;
          if (!latestDate || item.date > latestDate) latestDate = item.date;
        }
      }

      notify({ stage: "done", count: scrubbedItems.length });

      return {
        count: scrubbedItems.length,
        photoCount,
        videoCount,
        earliestDate,
        latestDate,
        items: scrubbedItems,
        scrubbedThumbnailDataUrl,
        thumbnailWarning,
      };
    } finally {
      if (activePick === pickController) {
        activePick = null;
      }
      closeWindowSafe(pickerWindow);
      // ALWAYS delete picker session on success, cancel, or error (never using cancelled AbortSignal)
      if (sessionId && token) {
        try {
          await fetchFn(`${PICKER_API_BASE}/sessions/${encodeURIComponent(sessionId)}`, {
            method: "DELETE",
            headers: { Authorization: `Bearer ${token}` },
          });
        } catch {
          // Best-effort cleanup
        }
      }
    }
  }

  return {
    pickPhotos,
    cancelActivePick,
    revokeSession,
    hasActiveToken,
    setClientId,
  };
}
