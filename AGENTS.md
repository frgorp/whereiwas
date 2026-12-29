# AGENTS.md — Where I Was

Engineering & architectural context for coding agents and contributors working on **Where I Was**.

---

## 1. Goal & Core Constraints

- **Product**: *Where I Was* — a personal, shared travel atlas for a small circle (~4 friends & family) to browse trips on an interactive world map, inspect photos/albums/videos per stop, and add/edit memories without managing backend infrastructure.
- **Hosting**: Static site deployed directly to **GitHub Pages** (`.nojekyll` at repo root disables Jekyll processing).
- **Zero build step**: Pure HTML5, Vanilla CSS, and native browser ES modules (`<script type="module">`). Do **not** introduce npm, bundlers, TypeScript compilation, or framework build pipelines.
- **Local tooling**: Assume no Node/npm is required; **Python 3** (stdlib only) is available for local static serving (`python3 -m http.server`) and batch EXIF importing (`scripts/import_photos.py`).

---

## 2. File Map & Module Contracts

| Path | Responsibility & Export Contract |
| --- | --- |
| `.nojekyll` | Empty sentinel ensuring GitHub Pages serves static files directly without Jekyll. |
| `index.html` | Single-page semantic HTML5 shell (single `<h1>`, unique IDs on controls, loads Google Fonts, `styles/main.css`, and `js/app.js` as ES module). |
| `styles/main.css` | Editorial cartographic stylesheet, layout for top bar, collapsible desktop sidebar / mobile bottom sheet, Pin Viewer, Pin Studio, Settings modal, and `.wiw-pin` / `.wiw-cluster` marker styles. |
| `js/config.js` | Exports `APP_CONFIG`, `getStoredApiKey`, `setStoredApiKey`, `getStoredMapId`, `setStoredMapId`, `getEffectiveApiKey`, `getEffectiveMapId`. Precedence: URL `?key=` / `?mapId=` → `localStorage` → `APP_CONFIG`. |
| `js/data.js` | Exports `loadDataset`, `hasLocalDraft`, `loadDraft`, `saveDraft`, `clearDraft`, `normalizeDataset`, `validatePin`, `filterPins`, `extractYouTubeId`, `getYouTubeThumbnailUrl`, `getYouTubeEmbedUrl`, `getYouTubeWatchUrl`, `detectAlbumProvider`, `getPinMediaTypes`, `exportDatasetJson`. Note: `loadDataset()` fetches and normalizes JSON without silently overwriting with a local draft; callers opt into drafts explicitly. |
| `js/map-engine.js` | Exports `createMapController(containerEl, options)` returning `{ setPins, selectPin, panToPin, fitToPins, setMapStyle, setPickLocationMode, reloadWithApiKey, getMode, destroy }`. Supports both Google Maps JS API and Demo Mode (Leaflet) behind one unified DOM contract (`.wiw-pin*`, `.wiw-cluster*`). |
| `js/app.js` | Top-level application coordinator wiring `config.js`, `data.js`, `map-engine.js`, `pin-viewer.js`, `pin-editor.js`, filters, Travel Journal drawer, draft banner (Export / Copy / Reset), and Settings modal. |
| `js/pin-viewer.js` | Exports `createPinViewer(...)`. Slide-over pin detail modal with Prev/Next navigation, photo gallery + fullscreen lightbox, linked album cards, ACL-only privacy banner, and dual-mode YouTube player. |
| `js/pin-editor.js` | Exports `createPinEditor(...)`. Pin Studio modal for creating/editing/deleting pins, client-side JPEG EXIF drag-and-drop (`js/exif.js`), "Pick on Map" visual coordinate selector, trip creation, and dynamic album/video repeaters. |
| `js/exif.js` | Exports `extractPhotoExif(file)` → `Promise<{ lat: number \| null, lng: number \| null, date: string \| null }>`. Zero-dependency `ArrayBuffer` JPEG APP1 TIFF/EXIF parser (supports both `II` little-endian and `MM` big-endian byte orders). |
| `data/pins.json` | Canonical dataset: `{ version, updatedAt, trips: [{ id, name, color }], pins: [{ id, title, location, lat, lng, date, tripId, author, notes, thumbnail, photos, albums, videos }] }`. |
| `scripts/import_photos.py` | Zero-dependency Python 3 CLI that scans JPEG directories, extracts EXIF GPS & `DateTimeOriginal` via pure-Python TIFF parsing, optionally generates thumbnails (Pillow if installed, ImageMagick `convert` fallback), and idempotently merges pin stubs into `data/pins.json`. |
| `assets/samples/*` | Lightweight (<250KB) sample travel JPEGs referenced via relative paths in `data/pins.json`. |
| `assets/screenshots/*` | README documentation screenshots (`map-overview.png`, `pin-viewer.png`, `pin-studio.png`). |

### Preserving Contracts
- Keep exported function names and signatures across `js/config.js`, `js/data.js`, `js/map-engine.js`, and `js/exif.js` backwards-compatible when adding features.
- Keep `data/pins.json` schema backwards-compatible through `normalizeDataset()` safe defaults.

---

## 3. Key Architectural Decisions

### Albums & Metadata Model
- Pin metadata, stories, and optional lightweight thumbnails live in `data/pins.json`.
- **External album links instead of Google Photos API sync**: Google deprecated the Google Photos Library API shared-album listing/reading endpoints in **March 2025**, so this project intentionally links out to external shared albums (`google-photos`, `icloud`, `google-drive`, `flickr`, or generic `link`) rather than attempting OAuth/API ingestion.
- **Geotag import**: Supported in two zero-upload ways:
  1. Client-side in Pin Studio via `js/exif.js` (reads JPEG `ArrayBuffer` locally in the browser; images are never uploaded).
  2. Batch CLI via `scripts/import_photos.py` (reads EXIF locally and writes/merges stubs into `data/pins.json`).

### Dual-Mode YouTube Playback
Each item in `pin.videos` has `visibility: "unlisted" | "private"`:
1. **`unlisted` (default)**: Render a click-to-play facade using `video.thumbnail || getYouTubeThumbnailUrl(videoId)` (`https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`) with an *"Unlisted · Play Inline"* badge and an external *"Open on YouTube"* link. Clicking Play replaces the facade with an autoplay `<iframe>` (`getYouTubeEmbedUrl(videoId, { autoplay: true })`).
2. **`private`**: Render a lock-badged *"Private · Google Sign-In Required"* poster card with a primary *"Watch on YouTube (Sign-in Required)"* link (`getYouTubeWatchUrl(videoId)`) and an optional on-demand *"Try Inline Embed"* toggle with cookie/sign-in guidance.
   - **Never** request `i.ytimg.com` thumbnails automatically for `private` videos — YouTube returns placeholder/broken thumbnails for private video IDs. Only show `video.thumbnail` if explicitly provided; otherwise render the dark cinema fallback card.
   - **Keep `https://www.youtube.com/embed/...`** (not `youtube-nocookie.com`) in `getYouTubeEmbedUrl()` so signed-in Google session cookies can actually work when an invited viewer clicks *"Try Inline Embed"*.

### Privacy & ACL Model
- **Privacy by provider ACL, not client-side password gates**: Static client-side passwords provide only theater. Instead, media access is enforced by **Google Photos** and **YouTube** ACLs.
- Because a public GitHub Pages site exposes `data/pins.json`, anyone with the URL can view pin locations, titles, and notes. For stops containing sensitive/personal photos, commit **ACL-only pins** (`thumbnail: ""`, `photos: []`). Both map markers (`.wiw-pin--acl`) and Pin Viewer (ACL privacy notice banner) must always render cleanly with zero broken `<img>` elements when `thumbnail` is empty.
- **Full-site access control option**: If the owner ever wants to hide pin metadata/locations behind authentication as well, deploy the exact same static repo to **Cloudflare Pages** fronted by **Cloudflare Access** (email/Google allowlist for ~4 friends, zero code changes needed).

### Google Maps API Key & Demo Mode Fallback
- **Google Maps mode** (`js/map-engine.js`):
  - Reuses an existing `window.google?.maps?.Map` (enabling mock testing without duplicate script injection) or loads Maps JS API dynamically.
  - Renders custom HTML photo/ACL pins via `google.maps.OverlayView` (on `overlayMouseTarget` with click propagation isolation) so custom markers work even **without** a Cloud Map ID; optionally uses `AdvancedMarkerElement` when a `mapId` and marker library are available.
  - Listens for `window.gm_authFailure` (load-time and runtime) plus script load errors/timeouts, falling back cleanly to Demo Mode with an informative error banner via `onStatusChange`.
- **Demo Mode fallback**: Lazily loads Leaflet from CDN with keyless Esri basemaps (plus an offline canvas fallback) so the site is immediately usable out of the box with no API key.
- **API key security**: Client-side browser API keys are always visible in network/source inspection and cannot be kept secret. Treat them as public restricted keys:
  - Lock down in Google Cloud Console with **HTTP referrer restrictions** (exact GitHub Pages origin), **API restriction** (`Maps JavaScript API` only), and a **low daily quota / billing alert** (the free monthly usage tier easily covers ~4 friends/family).
  - Alternatively, keep the git repo completely key-free by entering the key via the **Settings modal (`localStorage`)** or injecting it into `js/config.js` during a **GitHub Actions** deploy step using a repository Secret.

---

## 4. Visual & UX Guardrails (and Gotchas Learned)

1. **Aesthetic direction**: Warm, tactile *Editorial Travel Atlas* — parchment/ivory surfaces (`#FAF8F5`, `#FFFFFF`), deep ink slate typography (`#1C242B`), muted cartographic trip accents (terracotta, alpine pine, glacial slate, warm ochre), serif headings (`Fraunces`), clean humanist sans (`Plus Jakarta Sans`), and monospace coordinates (`JetBrains Mono`). **Avoid** dark-purple SaaS/dashboard clichés.
2. **Leaflet `<img>` sizing override (critical)**: `leaflet.css` sets `.leaflet-container img { max-width: none !important; max-height: none !important; }`, which causes 3:2 thumbnails inside flex containers to overflow and squash into wide ovals. Always preserve:
   - `overflow: hidden` on `.wiw-cluster` (while keeping `overflow: visible` on `.wiw-pin__frame` so the pointer tail renders cleanly).
   - `width: 100% !important; height: 100% !important; max-width: 100% !important; max-height: 100% !important; min-width: 0; min-height: 0; flex: 1 1 0%; object-fit: cover;` on both `.wiw-pin__thumb` and `.wiw-cluster__thumb`.
3. **Drawer-aware `fitToPins` padding**: On desktop, the Travel Journal drawer (`.journal-drawer.is-open`) overlaps the left edge of the map canvas. Always preserve `computeFitPadding()` in `js/map-engine.js` (adding the open drawer width + breathing room to left padding in Leaflet `paddingTopLeft` and Google Maps `fitBounds` padding) so western-hemisphere pins never land behind the open drawer.
4. **Keyless Demo Mode tiles only**: Use Esri basemaps (`World_Street_Map`, `World_Imagery`, `World_Topo_Map`, plus Esri reference labels for `hybrid`) in Demo Mode. **Never** switch back to CartoDB basemap URLs, which render `"API KEY REQUIRED"` watermarks on tiles.
5. **Journal byline ellipsis**: `text-overflow: ellipsis` does not work on `display: inline-flex`. Keep the inner `<span class="journal-card__byline-text">` wrapper (`display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; min-width: 0;`) so dates truncate cleanly beside media chips.
6. **Broken-image resilience**: Pin markers attach an `onerror` fallback to switch cleanly to the ACL emblem icon if an external thumbnail ever fails to load.

---

## 5. Local Preview & Verification

### Run Locally
```bash
python3 -m http.server 8000
# Open http://localhost:8000/
```

### Verification Checklist After Changes
1. **Static & JSON integrity**:
   - Confirm `data/pins.json` parses cleanly and every local `assets/samples/*` path referenced in `thumbnail` / `photos` exists and is non-empty.
   - Confirm ES module imports/exports match across `js/*.js` with zero console or uncaught page errors on load and interaction.
2. **CLI EXIF importer smoke test**:
   ```bash
   python3 scripts/import_photos.py --help
   # Test against a temp directory containing a JPEG with EXIF GPS + DateTimeOriginal
   # and a JPEG without EXIF: expect exit code 0, accurate lat/lng/date, graceful skip
   # of the no-EXIF image, and valid merged pins.json output.
   ```
3. **Browser checks (Desktop `1440x900` + Mobile `390x844`)**:
   - **Demo Mode**: Verify keyless Esri tiles (no watermarks), visible Demo Map status pill, square photo pins + circular clusters clear of the open desktop drawer, style switching (`roadmap`/`satellite`/`hybrid`/`terrain`), and Fit All.
   - **Filtering**: Search query, Trip, Friend, and Media-type (`all`/`photos`/`albums`/`videos`/`private`) keep map markers and Travel Journal in sync.
   - **Pin Viewer**: Album links (`target="_blank" rel="noopener noreferrer"`), photo lightbox, Unlisted YouTube click-to-play facade → inline `<iframe>`, Private YouTube card (no broken thumbnail + watch CTA + *"Try Inline Embed"* toggle), ACL-only privacy banner.
   - **Pin Studio & Drafts**: EXIF drag-and-drop auto-fill, Pick on Map hide/select/reopen, Save to `localStorage` draft, valid Export `pins.json`, and Reset Draft.
   - **Google Maps Mode**: Verify `?key=TEST_KEY` with a `window.google.maps` mock enters `"google-maps"` mode via `OverlayView`, switches map styles, and falls back cleanly to Demo Mode with an error banner when `window.gm_authFailure()` fires.
