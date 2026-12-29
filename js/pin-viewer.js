/**
 * Pin Detail Centered Modal Popup Viewer & Fullscreen Photo Lightbox
 * Supports photo galleries, linked ACL albums, and Dual-Mode YouTube playback
 * (Mode A: Unlisted click-to-play inline facade; Mode B: Private sign-in-required card + optional inline embed toggle).
 */

import {
  extractYouTubeId,
  getYouTubeThumbnailUrl,
  getYouTubeEmbedUrl,
  getYouTubeWatchUrl,
  detectAlbumProvider,
  getPinMediaTypes,
} from "./data.js";

const PROVIDER_LABELS = {
  "google-photos": "Google Photos",
  icloud: "iCloud Photos",
  "google-drive": "Google Drive",
  flickr: "Flickr",
  link: "Shared Album",
};

function escapeHtml(str) {
  return String(str ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function safeExternalUrl(url) {
  const trimmed = String(url ?? "").trim();
  if (!trimmed) return "";
  try {
    const parsed = new URL(trimmed, window.location.href);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed.href;
    }
  } catch {
    return "";
  }
  return "";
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

function formatDate(isoDate) {
  if (!isoDate) return "Undated";
  const match = String(isoDate).match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!match) return isoDate;
  const date = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  if (Number.isNaN(date.getTime())) return isoDate;
  return new Intl.DateTimeFormat("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  }).format(date);
}

function formatCoords(lat, lng) {
  const latNum = Number(lat);
  const lngNum = Number(lng);
  if (!Number.isFinite(latNum) || !Number.isFinite(lngNum)) return "";
  const latDir = latNum >= 0 ? "N" : "S";
  const lngDir = lngNum >= 0 ? "E" : "W";
  return `${Math.abs(latNum).toFixed(4)}° ${latDir}, ${Math.abs(lngNum).toFixed(4)}° ${lngDir}`;
}

function getProviderIconSvg(provider) {
  switch (provider) {
    case "google-photos":
      return `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2.5"></rect><circle cx="9" cy="10.5" r="1.6"></circle><path d="M21 16l-5-4.5L9 19"></path></svg>`;
    case "icloud":
      return `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 18H7a4 4 0 0 1-.5-7.97A5.5 5.5 0 0 1 17.3 9a3.5 3.5 0 0 1 .7 9z"></path></svg>`;
    case "google-drive":
      return `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"></path></svg>`;
    default:
      return `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"></path><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"></path></svg>`;
  }
}

export function createPinViewer({
  backdropEl,
  modalEl,
  lightboxEl,
  onEdit,
  onNavigate,
  onClose,
}) {
  const lightboxImg = lightboxEl.querySelector("#lightbox-img");
  const lightboxCaption = lightboxEl.querySelector("#lightbox-caption");
  const lightboxCloseBtn = lightboxEl.querySelector("#lightbox-close");
  const lightboxPrevBtn = lightboxEl.querySelector("#lightbox-prev");
  const lightboxNextBtn = lightboxEl.querySelector("#lightbox-next");

  let currentPin = null;
  let currentTripsById = new Map();
  let currentList = [];
  let currentIndex = -1;
  let lightboxItems = [];
  let lightboxIndex = 0;

  function isLightboxOpen() {
    return !lightboxEl.hidden;
  }

  function isOpen() {
    return !backdropEl.hidden;
  }

  function openLightbox(index) {
    if (!lightboxItems.length) return;
    lightboxIndex = (index + lightboxItems.length) % lightboxItems.length;
    const item = lightboxItems[lightboxIndex];
    lightboxImg.src = item.url;
    lightboxImg.alt = item.caption || currentPin?.title || "Travel photograph";
    lightboxCaption.textContent = item.caption || "";
    const showNav = lightboxItems.length > 1;
    lightboxPrevBtn.hidden = !showNav;
    lightboxNextBtn.hidden = !showNav;

    lightboxEl.hidden = false;
    lightboxEl.setAttribute("aria-hidden", "false");
    lightboxCloseBtn.focus();
  }

  function closeLightbox() {
    if (lightboxEl.hidden) return;
    lightboxEl.hidden = true;
    lightboxEl.setAttribute("aria-hidden", "true");
    lightboxImg.removeAttribute("src");
  }

  function stepLightbox(delta) {
    if (!lightboxItems.length) return;
    openLightbox(lightboxIndex + delta);
  }

  function buildLightboxItems(pin) {
    const items = [];
    const seen = new Set();
    const photoCaptionByUrl = new Map();

    for (const photo of pin.photos || []) {
      const src = safeMediaSrc(photo?.url);
      if (src && photo.caption) {
        photoCaptionByUrl.set(src, photo.caption);
      }
    }

    const thumb = safeMediaSrc(pin.thumbnail);
    if (thumb) {
      seen.add(thumb);
      items.push({
        url: thumb,
        caption:
          photoCaptionByUrl.get(thumb) ||
          `${pin.title}${pin.location ? ` — ${pin.location}` : ""}`,
      });
    }

    for (const photo of pin.photos || []) {
      const src = safeMediaSrc(photo?.url);
      if (!src || seen.has(src)) continue;
      seen.add(src);
      items.push({ url: src, caption: photo.caption || pin.title });
    }
    return items;
  }

  function renderVideoCard(video, idx) {
    const videoId = video.videoId || extractYouTubeId(video.url || "");
    const watchUrl = videoId ? getYouTubeWatchUrl(videoId) : safeExternalUrl(video.url);
    const isPrivate = video.visibility === "private";
    const title = escapeHtml(video.title || (isPrivate ? "Private Travel Video" : "Travel Video"));
    const accessNote = escapeHtml(
      video.accessNote ||
        (isPrivate
          ? "Private YouTube video — requires sign-in with an invited Google account."
          : "Unlisted YouTube video — playable inline or on YouTube.")
    );

    if (isPrivate) {
      const customPoster = safeMediaSrc(video.thumbnail);
      return `
        <article class="video-card video-card--private" data-video-index="${idx}" data-video-id="${escapeHtml(videoId || "")}" data-visibility="private">
          <div class="video-card__stage" data-stage-index="${idx}">
            <div class="video-private-poster">
              ${
                customPoster
                  ? `<img class="video-private-poster__bg" src="${escapeHtml(customPoster)}" alt="" loading="lazy" onerror="this.remove()" />`
                  : ""
              }
              <span class="video-mode-badge video-mode-badge--private">
                <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <rect x="3" y="11" width="18" height="11" rx="2"></rect>
                  <path d="M7 11V7a5 5 0 0 1 10 0v4"></path>
                </svg>
                Private · Google Sign-In Required
              </span>
              <div class="video-private-poster__content">
                <span class="video-private-poster__emblem" aria-hidden="true">
                  <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">
                    <rect x="2.5" y="4.5" width="19" height="15" rx="2.5"></rect>
                    <path d="M10 9.5l5 2.5-5 2.5v-5z" fill="currentColor"></path>
                  </svg>
                </span>
                <h4 class="video-private-poster__title">${title}</h4>
                <p class="video-private-poster__note">${accessNote}</p>
              </div>
            </div>
          </div>

          <div class="video-card__meta">
            <div class="video-card__actions">
              ${
                watchUrl
                  ? `<a class="btn btn--primary btn--sm" href="${escapeHtml(watchUrl)}" target="_blank" rel="noopener noreferrer">
                      Watch on YouTube (Sign-in Required) ↗
                    </a>`
                  : ""
              }
              ${
                videoId
                  ? `<button type="button" class="btn btn--secondary btn--sm" data-action="toggle-private-inline" data-video-index="${idx}" aria-expanded="false">
                      Try Inline Embed
                    </button>`
                  : ""
              }
            </div>
            <p class="video-inline-hint" data-inline-hint="${idx}" hidden>
              Inline playback works only if your browser is signed into an invited Google account with YouTube cookies allowed.
            </p>
          </div>
        </article>
      `;
    }

    // Mode A — Unlisted / Public click-to-play facade
    const thumbUrl = safeMediaSrc(video.thumbnail) || (videoId ? getYouTubeThumbnailUrl(videoId) : "");

    return `
      <article class="video-card video-card--unlisted" data-video-index="${idx}" data-video-id="${escapeHtml(videoId || "")}" data-visibility="unlisted">
        <div class="video-card__stage" data-stage-index="${idx}">
          ${
            videoId
              ? `<button type="button" class="video-facade" data-action="play-unlisted" data-video-index="${idx}" aria-label="Play ${title} inline">
                  ${
                    thumbUrl
                      ? `<img class="video-facade__thumb" src="${escapeHtml(thumbUrl)}" alt="${title}" loading="lazy" onerror="this.remove()" />`
                      : ""
                  }
                  <span class="video-mode-badge video-mode-badge--unlisted">
                    <svg viewBox="0 0 24 24" width="12" height="12" fill="currentColor" aria-hidden="true">
                      <polygon points="6,4 20,12 6,20"></polygon>
                    </svg>
                    Unlisted · Play Inline
                  </span>
                  <span class="video-facade__scrim">
                    <span class="video-play-btn" aria-hidden="true">
                      <svg viewBox="0 0 24 24" width="24" height="24" fill="currentColor">
                        <polygon points="8,5 19,12 8,19"></polygon>
                      </svg>
                    </span>
                  </span>
                </button>`
              : `<div class="video-private-poster">
                  <p class="video-private-poster__note">Video preview unavailable — open directly on YouTube.</p>
                </div>`
          }
        </div>
        <div class="video-card__meta">
          <div class="video-card__meta-top">
            <div>
              <h4 class="video-card__title">${title}</h4>
              ${video.accessNote ? `<p class="video-card__access-note">${escapeHtml(video.accessNote)}</p>` : ""}
            </div>
            ${
              watchUrl
                ? `<a class="btn btn--ghost btn--sm" href="${escapeHtml(watchUrl)}" target="_blank" rel="noopener noreferrer">
                    Open on YouTube ↗
                  </a>`
                : ""
            }
          </div>
        </div>
      </article>
    `;
  }

  function injectYouTubeIframe(stageEl, videoId, title, autoplay) {
    const embedUrl = getYouTubeEmbedUrl(videoId, { autoplay });
    const iframe = document.createElement("iframe");
    iframe.className = "video-iframe";
    iframe.src = embedUrl;
    iframe.title = title || "YouTube video player";
    iframe.setAttribute(
      "allow",
      "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
    );
    iframe.setAttribute("referrerpolicy", "strict-origin-when-cross-origin");
    iframe.setAttribute("allowfullscreen", "");
    stageEl.replaceChildren(iframe);
  }

  function renderPin(pin) {
    const trip = currentTripsById.get(pin.tripId);
    const tripColor = trip?.color || "#D46A4C";
    const tripName = trip?.name || "Unassigned Trip";
    const media = getPinMediaTypes(pin);
    const coordsLabel = formatCoords(pin.lat, pin.lng);
    const gmapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${pin.lat},${pin.lng}`)}`;

    lightboxItems = buildLightboxItems(pin);

    const hasPrev = currentList.length > 1;
    const hasNext = currentList.length > 1;
    const counterText = currentList.length > 0 ? `${currentIndex + 1} / ${currentList.length}` : "";

    const thumbSrc = safeMediaSrc(pin.thumbnail);
    const showAclBanner = media.isAclOnly || (!media.hasThumbnail && !media.hasPhotos);

    const photosHtml = (pin.photos || [])
      .map((photo) => {
        const src = safeMediaSrc(photo?.url);
        if (!src) return "";
        const lbIdx = lightboxItems.findIndex((item) => item.url === src);
        const cap = escapeHtml(photo.caption || "");
        return `
          <button type="button" class="photo-tile" data-action="open-lightbox" data-lightbox-index="${Math.max(0, lbIdx)}" aria-label="Zoom photo${cap ? `: ${cap}` : ""}">
            <img class="photo-tile__img" src="${escapeHtml(src)}" alt="${cap || escapeHtml(pin.title)}" loading="lazy" onerror="this.closest('.photo-tile').style.display='none'" />
            ${cap ? `<span class="photo-tile__caption">${cap}</span>` : ""}
          </button>
        `;
      })
      .filter(Boolean)
      .join("");

    const albumsHtml = (pin.albums || [])
      .map((album) => {
        const href = safeExternalUrl(album.url);
        const provider = album.provider || detectAlbumProvider(album.url || "");
        const providerLabel = PROVIDER_LABELS[provider] || PROVIDER_LABELS.link;
        const note = album.accessNote || "Shared album — access controlled by provider";
        return `
          <article class="album-card">
            <div class="album-card__left">
              <span class="album-card__icon">${getProviderIconSvg(provider)}</span>
              <div>
                <div class="album-card__provider">${escapeHtml(providerLabel)}</div>
                <h4 class="album-card__title">${escapeHtml(album.title || "Shared Photo Album")}</h4>
                <p class="album-card__note">${escapeHtml(note)}</p>
              </div>
            </div>
            ${
              href
                ? `<a class="btn btn--secondary btn--sm" href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer">Open Album ↗</a>`
                : ""
            }
          </article>
        `;
      })
      .join("");

    const videosHtml = (pin.videos || []).map((v, i) => renderVideoCard(v, i)).join("");

    modalEl.innerHTML = `
      <header class="viewer-topbar">
        <div class="viewer-nav-group">
          <button type="button" id="btn-viewer-prev" class="icon-btn icon-btn--sm" aria-label="Previous pin" ${hasPrev ? "" : "disabled"}>
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <polyline points="15 18 9 12 15 6"></polyline>
            </svg>
          </button>
          <span class="viewer-counter">${escapeHtml(counterText)}</span>
          <button type="button" id="btn-viewer-next" class="icon-btn icon-btn--sm" aria-label="Next pin" ${hasNext ? "" : "disabled"}>
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <polyline points="9 18 15 12 9 6"></polyline>
            </svg>
          </button>
        </div>

        <div class="viewer-actions">
          <button type="button" id="btn-viewer-edit" class="btn btn--ghost btn--sm">
            <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M12 20h9"></path>
              <path d="M16.5 3.5a2.121 2.121 0 1 1 3 3L7 19l-4 1 1-4L16.5 3.5z"></path>
            </svg>
            Edit Pin
          </button>
          <button type="button" id="btn-viewer-close" class="icon-btn icon-btn--sm" aria-label="Close pin details">
            <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round">
              <line x1="18" y1="6" x2="6" y2="18"></line>
              <line x1="6" y1="6" x2="18" y2="18"></line>
            </svg>
          </button>
        </div>
      </header>

      <div class="viewer-scroll">
        ${
          thumbSrc
            ? `<div class="viewer-hero" role="button" tabindex="0" data-action="open-lightbox" data-lightbox-index="0" aria-label="View full photo">
                <img class="viewer-hero__img" src="${escapeHtml(thumbSrc)}" alt="${escapeHtml(pin.title)}" onerror="this.closest('.viewer-hero').style.display='none'" />
              </div>`
            : ""
        }

        <div class="viewer-header">
          <div class="viewer-header__badges">
            <span class="trip-badge" style="--trip-color: ${escapeHtml(tripColor)}">
              <span class="trip-badge__dot" aria-hidden="true"></span>
              ${escapeHtml(tripName)}
            </span>
            <span class="meta-pill">${escapeHtml(formatDate(pin.date))}</span>
            ${pin.author ? `<span class="meta-pill">Pinned by ${escapeHtml(pin.author)}</span>` : ""}
          </div>

          <h2 id="viewer-title" class="viewer-title">${escapeHtml(pin.title)}</h2>

          ${
            pin.location
              ? `<div class="viewer-location-row">
                  <span class="viewer-location">
                    <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                      <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"></path>
                      <circle cx="12" cy="10" r="3"></circle>
                    </svg>
                    ${escapeHtml(pin.location)}
                  </span>
                </div>`
              : ""
          }

          <div class="viewer-coords-bar">
            <span class="viewer-coords">${escapeHtml(coordsLabel)}</span>
            <a class="viewer-gmaps-link" href="${escapeHtml(gmapsUrl)}" target="_blank" rel="noopener noreferrer">
              Open in Google Maps ↗
            </a>
          </div>
        </div>

        ${
          showAclBanner
            ? `<div class="acl-notice" role="note">
                <span class="acl-notice__icon" aria-hidden="true">
                  <svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <rect x="3" y="11" width="18" height="11" rx="2"></rect>
                    <path d="M7 11V7a5 5 0 0 1 10 0v4"></path>
                  </svg>
                </span>
                <div>
                  <p class="acl-notice__title">Privacy-by-ACL Pin</p>
                  <p class="acl-notice__body">Metadata pin — photos/videos are protected by Google Photos / YouTube sharing permissions.</p>
                </div>
              </div>`
            : ""
        }

        ${pin.notes ? `<p class="viewer-notes">${escapeHtml(pin.notes)}</p>` : ""}

        ${
          photosHtml
            ? `<section class="viewer-section" aria-label="Photo previews">
                <h3 class="viewer-section__heading">
                  <span>Photo Previews</span>
                  <span>${pin.photos.length}</span>
                </h3>
                <div class="photo-grid">${photosHtml}</div>
              </section>`
            : ""
        }

        ${
          albumsHtml
            ? `<section class="viewer-section" aria-label="Linked albums">
                <h3 class="viewer-section__heading">
                  <span>Linked Albums</span>
                  <span>${pin.albums.length}</span>
                </h3>
                <div class="album-list">${albumsHtml}</div>
              </section>`
            : ""
        }

        ${
          videosHtml
            ? `<section class="viewer-section" aria-label="Videos">
                <h3 class="viewer-section__heading">
                  <span>Videos</span>
                  <span>${pin.videos.length}</span>
                </h3>
                <div class="video-list">${videosHtml}</div>
              </section>`
            : ""
        }
      </div>
    `;
  }

  // Event delegation inside viewer modal
  modalEl.addEventListener("click", (event) => {
    const closeBtn = event.target.closest("#btn-viewer-close");
    if (closeBtn) {
      close();
      return;
    }

    const editBtn = event.target.closest("#btn-viewer-edit");
    if (editBtn && currentPin) {
      const pinToEdit = currentPin;
      close({ preserveSelection: true });
      onEdit?.(pinToEdit);
      return;
    }

    const prevBtn = event.target.closest("#btn-viewer-prev");
    if (prevBtn && currentList.length > 1) {
      const nextIdx = (currentIndex - 1 + currentList.length) % currentList.length;
      onNavigate?.(currentList[nextIdx]);
      return;
    }

    const nextBtn = event.target.closest("#btn-viewer-next");
    if (nextBtn && currentList.length > 1) {
      const nextIdx = (currentIndex + 1) % currentList.length;
      onNavigate?.(currentList[nextIdx]);
      return;
    }

    const lightboxTrigger = event.target.closest('[data-action="open-lightbox"]');
    if (lightboxTrigger) {
      const idx = Number(lightboxTrigger.getAttribute("data-lightbox-index") || "0");
      openLightbox(idx);
      return;
    }

    // Mode A: Unlisted YouTube click-to-play facade -> inject autoplay iframe
    const playUnlistedBtn = event.target.closest('[data-action="play-unlisted"]');
    if (playUnlistedBtn && currentPin) {
      const idx = Number(playUnlistedBtn.getAttribute("data-video-index"));
      const video = currentPin.videos?.[idx];
      if (!video) return;
      const videoId = video.videoId || extractYouTubeId(video.url || "");
      const stage = modalEl.querySelector(`[data-stage-index="${idx}"]`);
      if (videoId && stage) {
        injectYouTubeIframe(stage, videoId, video.title || currentPin.title, true);
      }
      return;
    }

    // Mode B: Private YouTube on-demand "Try Inline Embed" toggle
    const togglePrivateBtn = event.target.closest('[data-action="toggle-private-inline"]');
    if (togglePrivateBtn && currentPin) {
      const idx = Number(togglePrivateBtn.getAttribute("data-video-index"));
      const video = currentPin.videos?.[idx];
      if (!video) return;
      const videoId = video.videoId || extractYouTubeId(video.url || "");
      const stage = modalEl.querySelector(`[data-stage-index="${idx}"]`);
      const hint = modalEl.querySelector(`[data-inline-hint="${idx}"]`);
      if (!videoId || !stage) return;

      const isExpanded = togglePrivateBtn.getAttribute("aria-expanded") === "true";
      if (!isExpanded) {
        injectYouTubeIframe(stage, videoId, video.title || currentPin.title, false);
        togglePrivateBtn.setAttribute("aria-expanded", "true");
        togglePrivateBtn.textContent = "Hide Inline Embed";
        if (hint) hint.hidden = false;
      } else {
        // Re-render original private poster cleanly
        const temp = document.createElement("div");
        temp.innerHTML = renderVideoCard(video, idx);
        const restoredStage = temp.querySelector(".video-card__stage");
        if (restoredStage) {
          stage.replaceChildren(...restoredStage.childNodes);
        }
        togglePrivateBtn.setAttribute("aria-expanded", "false");
        togglePrivateBtn.textContent = "Try Inline Embed";
        if (hint) hint.hidden = true;
      }
    }
  });

  // Keyboard support on hero zoom trigger
  modalEl.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") {
      const trigger = event.target.closest('[data-action="open-lightbox"]');
      if (trigger && trigger.tagName !== "BUTTON") {
        event.preventDefault();
        openLightbox(Number(trigger.getAttribute("data-lightbox-index") || "0"));
      }
    }
  });

  // Backdrop click closes viewer
  backdropEl.addEventListener("click", (event) => {
    if (event.target === backdropEl) {
      close();
    }
  });

  // Lightbox controls
  lightboxCloseBtn.addEventListener("click", closeLightbox);
  lightboxPrevBtn.addEventListener("click", () => stepLightbox(-1));
  lightboxNextBtn.addEventListener("click", () => stepLightbox(1));
  lightboxEl.addEventListener("click", (event) => {
    if (event.target === lightboxEl) {
      closeLightbox();
    }
  });

  // Global keyboard shortcuts (Escape, Lightbox arrows)
  document.addEventListener("keydown", (event) => {
    if (isLightboxOpen()) {
      if (event.key === "Escape") {
        event.stopPropagation();
        closeLightbox();
      } else if (event.key === "ArrowLeft") {
        stepLightbox(-1);
      } else if (event.key === "ArrowRight") {
        stepLightbox(1);
      }
      return;
    }

    if (isOpen() && event.key === "Escape") {
      close();
    }
  });

  function open(pin, { pins = [], trips = [] } = {}) {
    currentPin = pin;
    currentList = pins;
    currentIndex = pins.findIndex((p) => p.id === pin.id);
    currentTripsById = new Map(trips.map((t) => [t.id, t]));

    renderPin(pin);
    backdropEl.hidden = false;
    backdropEl.setAttribute("aria-hidden", "false");
    modalEl.focus();
  }

  function close({ preserveSelection = false } = {}) {
    closeLightbox();
    if (backdropEl.hidden) return;
    backdropEl.hidden = true;
    backdropEl.setAttribute("aria-hidden", "true");
    // Unmount iframes so audio/video playback stops immediately on close
    modalEl.replaceChildren();
    currentPin = null;
    if (!preserveSelection) {
      onClose?.();
    }
  }

  return {
    open,
    close,
    isOpen,
    getCurrentPinId: () => currentPin?.id || null,
  };
}
