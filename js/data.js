/**
 * Where I Was — Dataset loading, normalization, validation, filtering,
 * strict zero-PII storage sanitization, local draft persistence, and
 * YouTube / album media helpers.
 */

import { APP_CONFIG } from "./config.js";

const DRAFT_STORAGE_KEY = "whereiwas.datasetDraft.v1";

export const ALLOWED_PIN_FIELDS = Object.freeze([
  "id",
  "title",
  "location",
  "lat",
  "lng",
  "date",
  "tripId",
  "author",
  "notes",
  "thumbnail",
  "photos",
  "albums",
  "videos",
  "updatedAt",
]);

export const ALLOWED_TRIP_FIELDS = Object.freeze(["id", "name", "color"]);

const DEFAULT_TRIP_COLORS = [
  "#D46A4C",
  "#588E68",
  "#4B8FB2",
  "#D4953B",
  "#7D5275",
  "#587846",
];

const KNOWN_ALBUM_PROVIDERS = new Set([
  "google-photos",
  "icloud",
  "google-drive",
  "flickr",
  "link",
]);

const YOUTUBE_ID_RE = /^[A-Za-z0-9_-]{11}$/;
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const ISO_DATE_PREFIX_RE = /^(\d{4}-\d{2}-\d{2})/;
const HEX_COLOR_RE = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;
const MAX_THUMBNAIL_LENGTH = 120000;

function todayIsoDate() {
  return new Date().toISOString().slice(0, 10);
}

function cleanString(value) {
  return typeof value === "string" ? value.trim() : value == null ? "" : String(value).trim();
}

function clampString(value, maxLen) {
  const str = cleanString(value);
  return str.length > maxLen ? str.slice(0, maxLen) : str;
}

function sanitizeDateDayOnly(value) {
  const str = cleanString(value);
  if (!str) return "";
  const match = str.match(ISO_DATE_PREFIX_RE);
  if (!match) return "";
  const candidate = match[1];
  const [y, m, d] = candidate.split("-").map(Number);
  const parsed = new Date(Date.UTC(y, m - 1, d));
  if (
    parsed.getUTCFullYear() !== y ||
    parsed.getUTCMonth() !== m - 1 ||
    parsed.getUTCDate() !== d
  ) {
    return "";
  }
  return candidate;
}

function slugify(text, fallback) {
  const slug = cleanString(text)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return slug || fallback;
}

function isSafeMediaRef(value) {
  const str = cleanString(value);
  if (!str) return true;
  const lower = str.toLowerCase();
  if (lower.startsWith("javascript:") || lower.startsWith("vbscript:")) {
    return false;
  }
  if (lower.startsWith("data:")) {
    return lower.startsWith("data:image/");
  }
  return true;
}

function isValidHttpUrl(value) {
  const str = cleanString(value);
  if (!str) return false;
  try {
    const parsed = new URL(str);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

function parseFiniteCoordinate(value) {
  if (value === "" || value === null || value === undefined || typeof value === "boolean") {
    return NaN;
  }
  const num = Number(value);
  return Number.isFinite(num) ? num : NaN;
}

/**
 * Returns true if a URL points to an ephemeral / expiring Google Photos media
 * `baseUrl` (which expires in ~60 minutes and must never be persisted to storage).
 * Permanent ACL-gated album pages (`photos.google.com`, `photos.app.goo.gl`) return false.
 */
export function isExpiringGooglePhotosUrl(url) {
  const raw = cleanString(url);
  if (!raw || raw.toLowerCase().startsWith("data:")) return false;

  let candidate = raw;
  if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(candidate)) {
    if (/^[a-z0-9.-]+\.(?:googleusercontent\.com|googleapis\.com)(?:\/|$)/i.test(candidate)) {
      candidate = `https://${candidate}`;
    } else {
      return false;
    }
  }

  try {
    const parsed = new URL(candidate);
    const host = parsed.hostname.toLowerCase();

    if (
      host === "googleusercontent.com" ||
      host.endsWith(".googleusercontent.com") ||
      host === "photos.googleapis.com" ||
      host === "photospicker.googleapis.com" ||
      host === "photoslibrary.googleapis.com"
    ) {
      return true;
    }
  } catch {
    return false;
  }

  return false;
}

function normalizePhoto(rawPhoto) {
  if (typeof rawPhoto === "string") {
    const url = cleanString(rawPhoto);
    return url ? { url, caption: "" } : null;
  }
  if (!rawPhoto || typeof rawPhoto !== "object") return null;
  const url = cleanString(rawPhoto.url);
  if (!url) return null;
  return {
    url,
    caption: cleanString(rawPhoto.caption),
  };
}

function normalizeAlbum(rawAlbum) {
  if (!rawAlbum || typeof rawAlbum !== "object") return null;
  const url = cleanString(rawAlbum.url);
  if (!url) return null;
  const rawProvider = cleanString(rawAlbum.provider).toLowerCase();
  const provider = KNOWN_ALBUM_PROVIDERS.has(rawProvider)
    ? rawProvider
    : detectAlbumProvider(url);
  return {
    title: cleanString(rawAlbum.title) || "Shared Album",
    url,
    provider,
    accessNote: cleanString(rawAlbum.accessNote),
  };
}

function normalizeVideo(rawVideo) {
  if (!rawVideo || typeof rawVideo !== "object") return null;
  const rawUrl = cleanString(rawVideo.url);
  const rawId = cleanString(rawVideo.videoId);
  const videoId = extractYouTubeId(rawId) || extractYouTubeId(rawUrl) || "";
  const url = rawUrl || (videoId ? getYouTubeWatchUrl(videoId) : "");
  if (!videoId && !url) return null;

  const rawVis = cleanString(rawVideo.visibility).toLowerCase();
  const visibility = rawVis === "private" ? "private" : "unlisted";

  return {
    title: cleanString(rawVideo.title) || "Travel Video",
    url,
    videoId,
    visibility,
    thumbnail: cleanString(rawVideo.thumbnail),
    accessNote: cleanString(rawVideo.accessNote),
  };
}

function normalizeTrip(rawTrip, index, usedIds) {
  if (!rawTrip || typeof rawTrip !== "object") return null;
  const name = cleanString(rawTrip.name) || cleanString(rawTrip.id) || `Trip ${index + 1}`;
  let id = slugify(rawTrip.id || name, `trip-${index + 1}`);
  if (usedIds.has(id)) {
    let suffix = 2;
    while (usedIds.has(`${id}-${suffix}`)) suffix += 1;
    id = `${id}-${suffix}`;
  }
  usedIds.add(id);

  const rawColor = cleanString(rawTrip.color);
  const color = HEX_COLOR_RE.test(rawColor)
    ? rawColor
    : DEFAULT_TRIP_COLORS[index % DEFAULT_TRIP_COLORS.length];

  return { id, name, color };
}

function normalizePin(rawPin, index, usedIds) {
  if (!rawPin || typeof rawPin !== "object") return null;

  const title = cleanString(rawPin.title) || `Memory ${index + 1}`;
  let id = slugify(rawPin.id || title, `pin-${index + 1}`);
  if (usedIds.has(id)) {
    let suffix = 2;
    while (usedIds.has(`${id}-${suffix}`)) suffix += 1;
    id = `${id}-${suffix}`;
  }
  usedIds.add(id);

  const parsedLat = parseFiniteCoordinate(rawPin.lat);
  const parsedLng = parseFiniteCoordinate(rawPin.lng);
  const lat = Number.isFinite(parsedLat) ? Math.max(-90, Math.min(90, parsedLat)) : 0;
  const lng = Number.isFinite(parsedLng) ? Math.max(-180, Math.min(180, parsedLng)) : 0;

  const photos = Array.isArray(rawPin.photos)
    ? rawPin.photos.map(normalizePhoto).filter(Boolean)
    : [];
  const albums = Array.isArray(rawPin.albums)
    ? rawPin.albums.map(normalizeAlbum).filter(Boolean)
    : [];
  const videos = Array.isArray(rawPin.videos)
    ? rawPin.videos.map(normalizeVideo).filter(Boolean)
    : [];

  const normalized = {
    id,
    title,
    location: cleanString(rawPin.location),
    lat,
    lng,
    date: cleanString(rawPin.date),
    tripId: cleanString(rawPin.tripId),
    author: cleanString(rawPin.author),
    notes: cleanString(rawPin.notes),
    thumbnail: cleanString(rawPin.thumbnail),
    photos,
    albums,
    videos,
  };

  const cleanUpdatedAt = sanitizeDateDayOnly(rawPin.updatedAt);
  if (cleanUpdatedAt) {
    normalized.updatedAt = cleanUpdatedAt;
  }

  return normalized;
}

/**
 * Strictly whitelists ONLY ALLOWED_TRIP_FIELDS so no extraneous or PII fields
 * can ever be persisted to Firestore, localStorage, or exported JSON.
 */
export function sanitizeTripForStorage(trip) {
  const source = trip && typeof trip === "object" ? trip : {};
  const name = clampString(source.name || source.id, 120) || "Untitled Trip";
  const id = clampString(slugify(source.id || name, "trip"), 120);
  const rawColor = cleanString(source.color);
  const color = HEX_COLOR_RE.test(rawColor) ? rawColor : DEFAULT_TRIP_COLORS[0];

  return {
    id,
    name,
    color,
  };
}

/**
 * Strictly whitelists ONLY ALLOWED_PIN_FIELDS and whitelisted sub-object keys,
 * strips all PII / device / OAuth metadata, truncates dates to day granularity
 * (YYYY-MM-DD), and strips expiring Google Photos URLs from thumbnail/photos.
 */
export function sanitizePinForStorage(pin) {
  const source = pin && typeof pin === "object" ? pin : {};

  const title = clampString(source.title, 200) || "Untitled Memory";
  const id = clampString(slugify(source.id || title, "pin"), 120);

  const parsedLat = parseFiniteCoordinate(source.lat);
  const parsedLng = parseFiniteCoordinate(source.lng);
  const lat = Number.isFinite(parsedLat) ? Math.max(-90, Math.min(90, parsedLat)) : 0;
  const lng = Number.isFinite(parsedLng) ? Math.max(-180, Math.min(180, parsedLng)) : 0;

  const rawThumb = cleanString(source.thumbnail);
  const thumbnail =
    rawThumb &&
    rawThumb.length <= MAX_THUMBNAIL_LENGTH &&
    isSafeMediaRef(rawThumb) &&
    !isExpiringGooglePhotosUrl(rawThumb)
      ? rawThumb
      : "";

  const photos = Array.isArray(source.photos)
    ? source.photos
        .map(normalizePhoto)
        .filter(
          (photo) =>
            Boolean(photo) &&
            photo.url.length <= MAX_THUMBNAIL_LENGTH &&
            isSafeMediaRef(photo.url) &&
            !isExpiringGooglePhotosUrl(photo.url)
        )
        .slice(0, 30)
        .map((photo) => ({
          url: photo.url,
          caption: clampString(photo.caption, 400),
        }))
    : [];

  const albums = Array.isArray(source.albums)
    ? source.albums
        .map(normalizeAlbum)
        .filter((album) => Boolean(album) && isValidHttpUrl(album.url))
        .slice(0, 20)
        .map((album) => ({
          title: clampString(album.title, 200) || "Shared Album",
          url: clampString(album.url, 2000),
          provider: KNOWN_ALBUM_PROVIDERS.has(album.provider)
            ? album.provider
            : detectAlbumProvider(album.url),
          accessNote: clampString(album.accessNote, 500),
        }))
    : [];

  const videos = Array.isArray(source.videos)
    ? source.videos
        .map(normalizeVideo)
        .filter((video) => Boolean(video) && Boolean(video.videoId))
        .slice(0, 20)
        .map((video) => {
          const cleanVideoThumb =
            video.thumbnail &&
            video.thumbnail.length <= MAX_THUMBNAIL_LENGTH &&
            isSafeMediaRef(video.thumbnail) &&
            !isExpiringGooglePhotosUrl(video.thumbnail)
              ? video.thumbnail
              : "";
          return {
            title: clampString(video.title, 200) || "Travel Video",
            url: getYouTubeWatchUrl(video.videoId),
            videoId: video.videoId,
            visibility: video.visibility === "private" ? "private" : "unlisted",
            thumbnail: cleanVideoThumb,
            accessNote: clampString(video.accessNote, 500),
          };
        })
    : [];

  return {
    id,
    title,
    location: clampString(source.location, 240),
    lat,
    lng,
    date: sanitizeDateDayOnly(source.date),
    tripId: clampString(source.tripId, 120),
    author: clampString(source.author, 80),
    notes: clampString(source.notes, 10000),
    thumbnail,
    photos,
    albums,
    videos,
    updatedAt: sanitizeDateDayOnly(source.updatedAt) || todayIsoDate(),
  };
}

export function normalizeDataset(raw) {
  const source = raw && typeof raw === "object" ? raw : {};

  const rawVersion = Number(source.version);
  const version = Number.isFinite(rawVersion) && rawVersion >= 1 ? Math.floor(rawVersion) : 1;

  const rawUpdatedAt = cleanString(source.updatedAt);
  const updatedAt = rawUpdatedAt || todayIsoDate();

  const usedTripIds = new Set();
  const trips = Array.isArray(source.trips)
    ? source.trips.map((t, i) => normalizeTrip(t, i, usedTripIds)).filter(Boolean)
    : [];

  const usedPinIds = new Set();
  const pins = Array.isArray(source.pins)
    ? source.pins.map((p, i) => normalizePin(p, i, usedPinIds)).filter(Boolean)
    : [];

  return {
    version,
    updatedAt,
    trips,
    pins,
  };
}

export async function loadDataset(url = APP_CONFIG.dataUrl) {
  const targetUrl = cleanString(url) || APP_CONFIG.dataUrl;
  const response = await fetch(targetUrl, { cache: "no-cache" });
  if (!response.ok) {
    throw new Error(`Failed to load dataset from ${targetUrl} (HTTP ${response.status})`);
  }
  const raw = await response.json();
  return normalizeDataset(raw);
}

export function hasLocalDraft() {
  try {
    if (typeof window === "undefined" || !window.localStorage) {
      return false;
    }
    const stored = window.localStorage.getItem(DRAFT_STORAGE_KEY);
    if (!stored) return false;
    const parsed = JSON.parse(stored);
    return Boolean(parsed && typeof parsed === "object" && Array.isArray(parsed.pins));
  } catch {
    return false;
  }
}

export function loadDraft() {
  try {
    if (typeof window === "undefined" || !window.localStorage) {
      return null;
    }
    const stored = window.localStorage.getItem(DRAFT_STORAGE_KEY);
    if (!stored) return null;
    const parsed = JSON.parse(stored);
    if (!parsed || typeof parsed !== "object") return null;
    return normalizeDataset(parsed);
  } catch {
    return null;
  }
}

export function saveDraft(dataset) {
  const normalized = normalizeDataset({
    ...(dataset && typeof dataset === "object" ? dataset : {}),
    updatedAt: todayIsoDate(),
  });
  const sanitized = {
    version: normalized.version,
    updatedAt: normalized.updatedAt,
    trips: normalized.trips.map(sanitizeTripForStorage),
    pins: normalized.pins.map(sanitizePinForStorage),
  };
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      window.localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(sanitized));
    }
  } catch {
    // Ignore storage errors gracefully.
  }
  return sanitized;
}

export function clearDraft() {
  try {
    if (typeof window !== "undefined" && window.localStorage) {
      window.localStorage.removeItem(DRAFT_STORAGE_KEY);
    }
  } catch {
    // Ignore storage errors gracefully.
  }
}

export function extractYouTubeId(urlOrId) {
  const raw = cleanString(urlOrId);
  if (!raw) return null;

  if (YOUTUBE_ID_RE.test(raw)) {
    return raw;
  }

  let candidateUrl = raw;
  if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(candidateUrl)) {
    if (/^(?:www\.|m\.|music\.)?(?:youtube\.com|youtube-nocookie\.com|youtu\.be)\//i.test(candidateUrl)) {
      candidateUrl = `https://${candidateUrl}`;
    } else {
      return null;
    }
  }

  try {
    const parsed = new URL(candidateUrl);
    const host = parsed.hostname.toLowerCase().replace(/^www\./, "");

    if (host === "youtu.be") {
      const seg = parsed.pathname.split("/").filter(Boolean)[0] || "";
      return YOUTUBE_ID_RE.test(seg) ? seg : null;
    }

    if (
      host === "youtube.com" ||
      host === "m.youtube.com" ||
      host === "music.youtube.com" ||
      host === "youtube-nocookie.com"
    ) {
      const vParam = parsed.searchParams.get("v");
      if (vParam && YOUTUBE_ID_RE.test(vParam)) {
        return vParam;
      }

      const segments = parsed.pathname.split("/").filter(Boolean);
      if (
        segments.length >= 2 &&
        (segments[0] === "embed" ||
          segments[0] === "shorts" ||
          segments[0] === "live" ||
          segments[0] === "v")
      ) {
        const id = segments[1];
        return YOUTUBE_ID_RE.test(id) ? id : null;
      }
    }
  } catch {
    return null;
  }

  return null;
}

export function getYouTubeThumbnailUrl(videoId) {
  const id = extractYouTubeId(videoId);
  if (!id) return "";
  return `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
}

export function getYouTubeEmbedUrl(videoId, { autoplay = false } = {}) {
  const id = extractYouTubeId(videoId);
  if (!id) return "";
  const params = new URLSearchParams({
    rel: "0",
    modestbranding: "1",
  });
  if (autoplay) {
    params.set("autoplay", "1");
  }
  return `https://www.youtube.com/embed/${id}?${params.toString()}`;
}

export function getYouTubeWatchUrl(videoId) {
  const id = extractYouTubeId(videoId);
  if (!id) return "";
  return `https://www.youtube.com/watch?v=${id}`;
}

export function detectAlbumProvider(url) {
  const raw = cleanString(url);
  if (!raw) return "link";

  let candidate = raw;
  if (!/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(candidate)) {
    candidate = `https://${candidate}`;
  }

  try {
    const parsed = new URL(candidate);
    const host = parsed.hostname.toLowerCase();
    const path = parsed.pathname.toLowerCase();

    if (
      host === "photos.app.goo.gl" ||
      host === "photos.google.com" ||
      (host === "goo.gl" && path.startsWith("/photos"))
    ) {
      return "google-photos";
    }
    if (host === "icloud.com" || host.endsWith(".icloud.com")) {
      return "icloud";
    }
    if (host === "drive.google.com" || host === "docs.google.com") {
      return "google-drive";
    }
    if (host === "flickr.com" || host.endsWith(".flickr.com") || host === "flic.kr") {
      return "flickr";
    }
  } catch {
    return "link";
  }

  return "link";
}

export function getPinMediaTypes(pin) {
  const source = pin && typeof pin === "object" ? pin : {};
  const hasThumbnail = Boolean(cleanString(source.thumbnail));
  const hasPhotos =
    Array.isArray(source.photos) &&
    source.photos.some((p) => {
      if (typeof p === "string") return Boolean(cleanString(p));
      return Boolean(p && typeof p === "object" && cleanString(p.url));
    });
  const hasAlbums =
    Array.isArray(source.albums) &&
    source.albums.some((a) => Boolean(a && typeof a === "object" && cleanString(a.url)));

  const validVideos = Array.isArray(source.videos)
    ? source.videos.filter(
        (v) =>
          v &&
          typeof v === "object" &&
          Boolean(extractYouTubeId(v.videoId) || extractYouTubeId(v.url) || cleanString(v.url))
      )
    : [];

  const hasPrivateVideo = validVideos.some(
    (v) => cleanString(v.visibility).toLowerCase() === "private"
  );
  const hasUnlistedVideo = validVideos.some(
    (v) => cleanString(v.visibility).toLowerCase() !== "private"
  );
  const hasVideos = validVideos.length > 0;
  const isAclOnly = !hasThumbnail && !hasPhotos;

  return {
    hasThumbnail,
    hasPhotos,
    hasAlbums,
    hasUnlistedVideo,
    hasPrivateVideo,
    hasVideos,
    isAclOnly,
  };
}

export function validatePin(pin) {
  const errors = [];

  if (!pin || typeof pin !== "object") {
    return { valid: false, errors: ["Pin must be an object."] };
  }

  if (!cleanString(pin.title)) {
    errors.push("Title is required.");
  }

  const lat = parseFiniteCoordinate(pin.lat);
  if (!Number.isFinite(lat) || lat < -90 || lat > 90) {
    errors.push("Latitude must be a number between -90 and 90.");
  }

  const lng = parseFiniteCoordinate(pin.lng);
  if (!Number.isFinite(lng) || lng < -180 || lng > 180) {
    errors.push("Longitude must be a number between -180 and 180.");
  }

  const date = cleanString(pin.date);
  if (date) {
    if (!ISO_DATE_RE.test(date)) {
      errors.push("Date must use YYYY-MM-DD format.");
    } else {
      const [y, m, d] = date.split("-").map(Number);
      const parsed = new Date(Date.UTC(y, m - 1, d));
      if (
        parsed.getUTCFullYear() !== y ||
        parsed.getUTCMonth() !== m - 1 ||
        parsed.getUTCDate() !== d
      ) {
        errors.push("Date is not a valid calendar date.");
      }
    }
  }

  if (pin.thumbnail && !isSafeMediaRef(pin.thumbnail)) {
    errors.push("Thumbnail URL uses an unsupported protocol.");
  }

  if (Array.isArray(pin.photos)) {
    pin.photos.forEach((photo, idx) => {
      const url = typeof photo === "string" ? cleanString(photo) : cleanString(photo?.url);
      if (!url) {
        errors.push(`Photo #${idx + 1} is missing a URL.`);
      } else if (!isSafeMediaRef(url)) {
        errors.push(`Photo #${idx + 1} uses an unsupported URL protocol.`);
      }
    });
  }

  if (Array.isArray(pin.albums)) {
    pin.albums.forEach((album, idx) => {
      const url = cleanString(album?.url);
      if (!url || !isValidHttpUrl(url)) {
        errors.push(`Album #${idx + 1} must have a valid http(s) URL.`);
      }
    });
  }

  if (Array.isArray(pin.videos)) {
    pin.videos.forEach((video, idx) => {
      const id = extractYouTubeId(video?.videoId) || extractYouTubeId(video?.url);
      if (!id) {
        errors.push(`Video #${idx + 1} must include a valid YouTube URL or 11-character video ID.`);
      }
      const vis = cleanString(video?.visibility).toLowerCase();
      if (vis && vis !== "unlisted" && vis !== "private") {
        errors.push(`Video #${idx + 1} visibility must be "unlisted" or "private".`);
      }
      if (video?.thumbnail && !isSafeMediaRef(video.thumbnail)) {
        errors.push(`Video #${idx + 1} thumbnail uses an unsupported URL protocol.`);
      }
    });
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

function collectFilterValues(pluralValue, singularValue, { lowercase = false } = {}) {
  const result = new Set();

  const addItem = (item) => {
    const cleaned = cleanString(item);
    if (!cleaned || cleaned.toLowerCase() === "all") return;
    result.add(lowercase ? cleaned.toLowerCase() : cleaned);
  };

  const ingest = (source) => {
    if (source == null) return;
    if (Array.isArray(source) || source instanceof Set) {
      for (const item of source) {
        addItem(item);
      }
    } else {
      addItem(source);
    }
  };

  if (pluralValue !== undefined && pluralValue !== null) {
    ingest(pluralValue);
    if (result.size === 0 && singularValue !== undefined && singularValue !== null) {
      ingest(singularValue);
    }
  } else {
    ingest(singularValue);
  }

  return result;
}

export function filterPins(
  pins,
  {
    query = "",
    tripId = "all",
    tripIds = null,
    author = "all",
    authors = null,
    mediaType = "all",
  } = {}
) {
  if (!Array.isArray(pins)) return [];

  const normalizedQuery = cleanString(query).toLowerCase();
  const tokens = normalizedQuery ? normalizedQuery.split(/\s+/).filter(Boolean) : [];
  const selectedTrips = collectFilterValues(tripIds, tripId, { lowercase: false });
  const selectedAuthors = collectFilterValues(authors, author, { lowercase: true });
  const normalizedMedia = cleanString(mediaType).toLowerCase() || "all";

  return pins.filter((pin) => {
    if (!pin || typeof pin !== "object") return false;

    if (selectedTrips.size > 0) {
      if (!selectedTrips.has(cleanString(pin.tripId))) {
        return false;
      }
    }

    if (selectedAuthors.size > 0) {
      if (!selectedAuthors.has(cleanString(pin.author).toLowerCase())) {
        return false;
      }
    }

    if (normalizedMedia && normalizedMedia !== "all") {
      const media = getPinMediaTypes(pin);
      if (normalizedMedia === "photos") {
        if (!(media.hasPhotos || (media.hasThumbnail && !media.hasVideos))) {
          return false;
        }
      } else if (normalizedMedia === "albums") {
        if (!media.hasAlbums) return false;
      } else if (normalizedMedia === "videos") {
        if (!media.hasVideos) return false;
      } else if (normalizedMedia === "private") {
        if (!(media.hasPrivateVideo || media.isAclOnly)) return false;
      }
    }

    if (tokens.length > 0) {
      const parts = [
        pin.title,
        pin.location,
        pin.author,
        pin.notes,
        pin.date,
        pin.tripId,
        ...(Array.isArray(pin.photos) ? pin.photos.map((p) => p?.caption || "") : []),
        ...(Array.isArray(pin.albums)
          ? pin.albums.flatMap((a) => [a?.title || "", a?.provider || "", a?.accessNote || ""])
          : []),
        ...(Array.isArray(pin.videos)
          ? pin.videos.flatMap((v) => [v?.title || "", v?.visibility || "", v?.accessNote || ""])
          : []),
      ];
      const haystack = parts.map((p) => cleanString(p).toLowerCase()).join(" ");
      for (const token of tokens) {
        if (!haystack.includes(token)) {
          return false;
        }
      }
    }

    return true;
  });
}

export function exportDatasetJson(dataset) {
  const normalized = normalizeDataset(dataset);
  const sanitized = {
    version: normalized.version,
    updatedAt: normalized.updatedAt,
    trips: normalized.trips.map(sanitizeTripForStorage),
    pins: normalized.pins.map(sanitizePinForStorage),
  };
  return `${JSON.stringify(sanitized, null, 2)}\n`;
}
