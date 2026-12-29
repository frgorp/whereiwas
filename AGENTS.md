# AGENTS.md — Where I Was

Engineering & architectural context for coding agents and contributors working on **Where I Was**.

---

## 1. Goal & Core Constraints

- **Product**: *Where I Was* — a personal, shared travel atlas for a small circle (~4 friends & family) to browse trips on an interactive world map, inspect photos/albums/videos per stop, switch between 10 Studio Ghibli–inspired watercolor themes, and add/edit memories via either Static/Local Draft mode or optional live Firebase Cloud Sync + Google Photos Picker API.
- **Hosting**: Static site deployed directly to **GitHub Pages** (`.nojekyll` at repo root disables Jekyll processing). The production repository ships completely clean with an empty `data/pins.json` (`trips: []`, `pins: []`) and zero test sample photos.
- **Zero build step**: Pure HTML5, Vanilla CSS, and native browser ES modules (`<script type="module">`). Do **not** introduce npm, bundlers, TypeScript compilation, or framework build pipelines.
- **Local tooling**: Assume no Node/npm is required; **Python 3** (stdlib only) is available for local static serving (`python3 -m http.server`) and batch EXIF importing (`scripts/import_photos.py`).
- **Strict Zero-Unnecessary-PII invariant**: Never store, log, or render in DOM any friend emails, Firebase UIDs, Google display names/avatars, Google Photos media IDs, original filenames, camera/EXIF device metadata, sub-second timestamps, expiring Google Photos `baseUrl`s, or OAuth access tokens.

---

## 2. File Map & Module Contracts

| Path | Responsibility & Export Contract |
| --- | --- |
| `.nojekyll` | Empty sentinel ensuring GitHub Pages serves static files directly without Jekyll. |
| `firestore.rules` | Firestore Security Rules v2 enforcing `/allowlist/{email}` (`allow read, write: if false;`), verified-email allowlist editor check (`isAllowlistedEditor()`), strict `data.keys().hasOnly([...])` schema validation rejecting PII fields server-side, coordinate/size bounds (`thumbnail.size() <= 120000`), and default-deny on all other paths. |
| `index.html` | Single-page semantic HTML5 shell (`viewport-fit=cover`, single `<h1>`, unique IDs on controls including `#theme-btn`, `#btn-settings`, accessible multiselect triggers `#filter-trip`, `#filter-author`, `#journal-trip-filter`, `#photos-picker-box`, `#demo-content-card`, `#demo-content-bar`, cache-busted `?v=6` links to `styles/main.css` and `js/app.js`). |
| `styles/main.css` | Default **Totoro's Sunlit Meadow** watercolor stylesheet: single-row mobile top bar, collapsible desktop sidebar / mobile bottom sheet, welcoming empty state (`.empty-state--welcome`), custom accessible `.multiselect` popovers, `.cloud-sync-bar`, `.demo-content-bar`, `.picker-box`, `.settings-section-card`, centered Pin Viewer modal, Pin Studio, Settings modal (`.theme-grid` / `.theme-card`), and `.wiw-pin` / `.wiw-cluster` marker styles. |
| `styles/themes/*.css` | 9 lazily loaded theme stylesheets layered after `styles/main.css`: `kiki-harbor.css`, `spirited-twilight.css`, `howl-alpine.css`, `ponyo-cove.css`, `wind-sketchbook.css`, `mononoke-forest.css`, `whisper-dusk.css`, `laputa-sky.css`, `arrietty-herbarium.css`. |
| `js/config.js` | Exports `APP_CONFIG` (includes `googlePhotosClientId`, `firebase: { apiKey, authDomain, projectId, appId }`), `getStoredApiKey`, `setStoredApiKey`, `getStoredMapId`, `setStoredMapId`, `getEffectiveApiKey`, `getEffectiveMapId`, `getStoredPhotosClientId`, `setStoredPhotosClientId`, `getEffectivePhotosClientId` (`?photosClientId=` → `localStorage["wiw_photos_client_id"]` → `APP_CONFIG`), `getStoredFirebaseConfig`, `setStoredFirebaseConfig`, `getEffectiveFirebaseConfig` (`localStorage["wiw_firebase_config"]` merged over `APP_CONFIG.firebase`), `isFirebaseConfigured`. |
| `js/themes.js` | Exports `DEFAULT_THEME_ID` (`"totoro-meadow"`), `THEMES` (10 ordered theme descriptors with `swatches`, `tripPalette`, `themeColor`, `cssHref`, `googleFontsHref`, 25-rule `googleMapsStyles`), `getThemeById`, `getStoredThemeId`, `setStoredThemeId`, `getEffectiveThemeId` (`?theme=` → `localStorage["wiw_theme_id"]` → `DEFAULT_THEME_ID`), `applyTheme`. |
| `js/data.js` | Exports `ALLOWED_PIN_FIELDS`, `ALLOWED_TRIP_FIELDS`, `isExpiringGooglePhotosUrl`, `sanitizePinForStorage`, `sanitizeTripForStorage`, `loadDataset`, `hasLocalDraft`, `loadDraft`, `saveDraft`, `clearDraft`, `normalizeDataset`, `validatePin`, `filterPins` (supports multi-select `tripIds`/`authors` Arrays or Sets alongside legacy single-string `tripId`/`author`), `extractYouTubeId`, `getYouTubeThumbnailUrl`, `getYouTubeEmbedUrl`, `getYouTubeWatchUrl`, `detectAlbumProvider`, `getPinMediaTypes`, `exportDatasetJson`. |
| `js/demo-data.js` | Lazily imported ONLY via dynamic `import("./demo-data.js")` when Demo Content Mode is toggled in Settings (`#btn-toggle-demo-content`) or `?demo=1` is present. Exports `getDemoDataset()` returning 4 trips and 12 worldwide pins with self-contained 600×400 Ghibli-style SVG watercolor postcard data URIs, albums, Unlisted/Private YouTube videos, and 3 ACL-only pins. |
| `js/firebase-store.js` | Exports `createFirebaseStore(firebaseConfig, callbacks)` returning `{ init, signInWithGoogle, signOut, savePin, deletePin, saveTrip, deleteTrip, importDataset, getAuthState, destroy }`. Lazily loads Firebase v11 ES modules (or uses `callbacks.sdkLoader` / `window.__WIW_FIREBASE_SDK__` in tests), emits strictly PII-free `{ signedIn, isEmailVerified }` auth state, runs all writes through `sanitizePinForStorage` / `sanitizeTripForStorage`, and maps `permission-denied` cleanly. |
| `js/photos-picker.js` | Exports `PHOTOS_PICKER_SCOPE` (`"https://www.googleapis.com/auth/photospicker.mediaitems.readonly"`) and `createPhotosPickerClient(options)` returning `{ pickPhotos, cancelActivePick, revokeSession, hasActiveToken, setClientId }`. Lazily loads Google Identity Services on click, keeps OAuth token in closure memory only, scrubs picked items down to `{ kind, date }`, optionally generates a canvas-re-encoded EXIF-free preview thumbnail (`<= 400px` JPEG), and ALWAYS deletes sessions in `finally`. |
| `js/map-engine.js` | Exports `createMapController(containerEl, options)` (accepting optional `customMapStyles`) returning `{ setPins, selectPin, panToPin, fitToPins, setMapStyle, setCustomMapStyles, setPickLocationMode, reloadWithApiKey, getMode, destroy }`. Supports Google Maps JS API and Demo Mode (Leaflet) behind one DOM contract, dynamic desktop/mobile/landscape `computeFitPadding()`, and clean `fitToPins([])` empty-state reset. |
| `js/app.js` | Top-level application coordinator wiring `config.js`, `themes.js`, `data.js`, `firebase-store.js`, `photos-picker.js`, `map-engine.js`, `pin-viewer.js`, `pin-editor.js`, filters, Travel Journal drawer (`.empty-state--welcome`, `.cloud-sync-bar`, synced `#journal-trip-filter`), Static draft banner, `#theme-btn`, and Settings modal (Watercolor Theme Picker, Cloud Sync, Google Photos Picker API, Google Maps API). |
| `js/pin-viewer.js` | Exports `createPinViewer(...)`. **Centered modal popup** (not a right-side slide-over) with Prev/Next navigation, photo gallery + fullscreen lightbox, linked album cards, ACL-only privacy banner, and dual-mode YouTube player. |
| `js/pin-editor.js` | Exports `createPinEditor(...)`. Pin Studio modal for creating/editing/deleting pins, Google Photos Picker card (`.picker-box` with ACL-only default + opt-in canvas-scrubbed thumbnail), local JPEG EXIF drag-and-drop (`js/exif.js`), "Pick on Map" selector, trip creation synced to active theme's `tripPalette`, expiring-URL warning, and `sanitizePinForStorage()` before save. |
| `js/exif.js` | Exports `extractPhotoExif(file)` → `Promise<{ lat: number \| null, lng: number \| null, date: string \| null }>`. Zero-dependency `ArrayBuffer` JPEG APP1 TIFF/EXIF parser (`II` & `MM` endianness). |
| `data/pins.json` | Canonical static dataset: `{ version, updatedAt, trips: [], pins: [] }`. Ships cleanly empty in production. |
| `scripts/import_photos.py` | Zero-dependency Python 3 CLI that scans JPEG directories, extracts EXIF GPS & `DateTimeOriginal` via pure-Python TIFF parsing, optionally generates thumbnails (Pillow / ImageMagick fallback), and idempotently merges pin stubs into `data/pins.json`. |
| `assets/screenshots/*` | README documentation screenshots (`map-overview.png`, `theme-picker.png`, `pin-viewer.png`, `pin-studio.png`). |

### Preserving Contracts
- Keep exported function names and signatures across `js/config.js`, `js/themes.js`, `js/data.js`, `js/firebase-store.js`, `js/photos-picker.js`, `js/map-engine.js`, and `js/exif.js` backwards-compatible.
- Keep `data/pins.json` schema backwards-compatible through `normalizeDataset()` safe defaults and aligned with `ALLOWED_PIN_FIELDS` / `ALLOWED_TRIP_FIELDS` / `firestore.rules`.
- Keep the production repository free of sample/test pins and sample images.

---

## 3. Key Architectural Decisions

### Cloud Sync (Firebase Firestore + Allowlisted Google Sign-In)
- **Zero-network fallback**: When `isFirebaseConfigured()` is false, `js/firebase-store.js` is never loaded and zero Firebase requests occur; the app runs completely in Static / Local Draft mode (`data/pins.json` + `localStorage` drafts + Export JSON).
- **Allowlist privacy**: Friend email addresses are entered manually in Firebase Console under `/allowlist/{email}` (one doc per verified Gmail address). `firestore.rules` sets `allow read, write: if false;` on `/allowlist/{email}` so emails are never committed to Git and never readable by browsers.
- **Zero-PII auth & writes**: `js/firebase-store.js` emits only `{ signedIn, isEmailVerified }` (UI shows `"Cloud Sync · Editor"` or `"Cloud Sync · Read-Only"` — never email, UID, display name, or avatar URL). Every write runs through `sanitizePinForStorage()` / `sanitizeTripForStorage()`, and `firestore.rules` enforces `data.keys().hasOnly([...])` server-side.

### Google Photos Picker API & Zero-PII Media Handling
- **External album links + Picker API** (no deprecated Library API): Google deprecated the Google Photos Library API shared-album endpoints in **March 2025**. Full albums remain external ACL-gated links (`google-photos`, `icloud`, `google-drive`, `flickr`, `link`), while Pin Studio adds the official **Google Photos Picker API** for interactive selection.
- **Minimal OAuth scope & Testing mode**: Requests ONLY `https://www.googleapis.com/auth/photospicker.mediaitems.readonly` (never `email`, `profile`, `openid`). Keeping the GCP OAuth consent screen in **Testing** mode with the ~4 friends listed as Test Users avoids Google's public OAuth app verification.
- **Memory-only token & session cleanup**: The OAuth access token lives strictly in JS closure memory (never persisted to storage/cookies/DOM), can be revoked in one click, and `DELETE /v1/sessions/{id}` always executes in `finally`.
- **ACL-only default + opt-in canvas-scrubbed thumbnail**:
  - Picked items are immediately scrubbed down to `{ kind, date: "YYYY-MM-DD" }` — discarding `mediaItemId`, filename, camera EXIF metadata, sub-second timestamp, and expiring `baseUrl`.
  - Default mode leaves `thumbnail: ""` (zero image bytes saved). Only when the user opts in via `#picker-optin-thumb` does the client fetch `${baseUrl}=w480-h480` in memory and re-encode it via offscreen `<canvas>` (`<= 400px` JPEG, `< 60KB`), destroying 100% of binary EXIF/IPTC/XMP headers.
  - `isExpiringGooglePhotosUrl()` and `sanitizePinForStorage()` guarantee expiring `*.googleusercontent.com` / `photos.googleapis.com` URLs can never be persisted.

### Opt-In Demo Content Mode (`js/demo-data.js`)
- **Zero-cost on normal loads**: `js/demo-data.js` is dynamically imported ONLY when the user clicks **Preview Sample Content** (`#btn-toggle-demo-content` tucked inside `#settings-modal`) or opens `?demo=1`. Default loads make zero requests for demo data and keep `data/pins.json` strictly empty (`trips: []`, `pins: []`) with no `assets/samples/` directory.
- **Self-contained SVG watercolor postcards**: Demo pins use 600×400 inline `data:image/svg+xml` watercolor landscape postcards (zero external image dependencies, zero broken images, tiny bundle size) alongside 3 ACL-only pins (`thumbnail: ""`).
- **Strictly read-only & isolated in memory**: Entering Demo Mode preserves the user's real dataset (`localStorage` draft or live Firestore stream), pauses Firestore UI overwrites (buffering fresh snapshots until exit), hides `#draft-bar`, shows `#demo-content-bar` inside `.journal-drawer__header`, blocks add/edit/delete/import with a friendly toast, and cleanly restores the user's real dataset on exit.

### 10 Built-In Studio Ghibli Watercolor Themes
- Built into `js/themes.js` and selectable live via `#theme-btn` or **Settings → Watercolor Theme**: `totoro-meadow` *(default)*, `kiki-harbor`, `spirited-twilight`, `howl-alpine`, `ponyo-cove`, `wind-sketchbook`, `mononoke-forest`, `whisper-dusk`, `laputa-sky`, `arrietty-herbarium`.
- Default `totoro-meadow` has `cssHref: null` and `googleFontsHref: null` (zero extra network requests on initial load).
- Precedence: URL `?theme=` → `localStorage["wiw_theme_id"]` → `DEFAULT_THEME_ID`. Switching themes updates `document.documentElement.dataset.theme`, `<meta name="theme-color">`, `#wiw-theme-fonts`, `#wiw-theme-css`, `mapController.setCustomMapStyles(theme.googleMapsStyles)`, and Pin Studio trip color swatches (`theme.tripPalette`).

### Dual-Mode YouTube Playback
Each item in `pin.videos` has `visibility: "unlisted" | "private"`:
1. **`unlisted` (default)**: Click-to-play facade (`video.thumbnail || getYouTubeThumbnailUrl(videoId)`) → autoplay `<iframe>` on click + external YouTube link.
2. **`private`**: Lock-badged *"Private · Google Sign-In Required"* twilight cinema card + direct *"Watch on YouTube"* link + optional on-demand *"Try Inline Embed"* toggle.
   - **Never** request `i.ytimg.com` thumbnails automatically for `private` videos.
   - **Keep `https://www.youtube.com/embed/...`** (not `youtube-nocookie.com`) so signed-in session cookies work when an invited viewer clicks *"Try Inline Embed"*.

### Google Maps API Key & Demo Mode Fallback
- **Google Maps mode**: Reuses existing `window.google?.maps?.Map` or loads dynamically; custom HTML markers via `google.maps.OverlayView` (plus optional `AdvancedMarkerElement` when `mapId` is set); applies active theme `googleMapsStyles` on `roadmap` when no `mapId` is set; falls back cleanly to Demo Mode on `window.gm_authFailure` or load error.
- **Demo Mode fallback**: Lazily loads Leaflet from CDN with keyless Esri basemaps (plus offline canvas fallback).
- **API key security**: Restrict keys in GCP by **HTTP referrer**, **Maps JavaScript API only**, and **low daily quota / billing alert**; or keep the repo key-free via Settings `localStorage` or a GitHub Actions Secret deploy step.

---

## 4. Visual & UX Guardrails (and Gotchas Learned)

1. **Aesthetic & theme parity**: Default `totoro-meadow` uses cold-pressed paper (`#FBF6EB`), deep botanical forest-pine ink (`#22342E`), `Fraunces` + `Nunito` + `JetBrains Mono`, and Ghibli watercolor accents (`#D46A4C`, `#588E68`, `#4B8FB2`, `#D4953B`). Every stylesheet under `styles/themes/*.css` must maintain WCAG-legible contrast across inputs, selects, custom `.multiselect__*` triggers/popovers (including dark `spirited-twilight` and dark-header `mononoke-forest`), `.theme-card`, `.empty-state--welcome`, `.cloud-sync-bar`, `.demo-content-bar`, `.picker-box`, `.settings-section-card`, and all modals (`#settings-modal`, `#pin-viewer-modal`, `#pin-editor-modal`).
2. **Centered Pin Viewer modal & hero sizing**: `#pin-viewer-modal` / `.viewer-sheet` / `.pin-viewer` renders as a **centered modal popup** (never a right-edge slide-over). Keep `flex-shrink: 0` on `.viewer-hero` and direct children of `.viewer-scroll` so the 16:10 hero image never collapses vertically on short mobile viewports.
3. **Accessible Multiselect Trip & Friend Filters**: Top Bar `#filter-trip`, `#filter-author`, and Journal header `#journal-trip-filter` use custom accessible `.multiselect` checkbox popovers (`role="listbox" aria-multiselectable="true"`, with `Select all` / `Clear`, mutual exclusion, Escape & outside-click dismissal, and viewport-safe anchoring on mobile). `#filter-trip` and `#journal-trip-filter` stay bidirectionally synced (`#journal-trip-row` hidden when `trips.length === 0`, `#journal-trip-dot` showing trip color on 1 selected trip and neutral on 0 or 2+) — never an overflowing horizontal chip strip or native `<select multiple>`.
4. **Mobile ergonomics (`360×740`, `375×667`, `390×844`, `667×375` landscape)**:
   - Keep `.top-bar__primary` strictly single-row (`flex-wrap: nowrap`) on narrow phones (`40×40px` touch targets down to `360px`; `.brand-title` visually hidden on `<= 520px`).
   - Keep `font-size: 16px` on all mobile `<input>`, `<select>`, and `<textarea>` elements (`<= 860px`) to prevent iOS Safari auto-zoom.
   - Preserve `viewport-fit=cover`, `env(safe-area-inset-*)`, `touch-action: manipulation`, mobile `.journal-drawer` `z-index: 42` over `#draft-bar`, and `.is-picking` / `.is-mobile-filters-open` hiding overlapping floating chrome.
5. **Watercolor map toning & keyless Esri tiles**: `js/map-engine.js` sets `containerEl.dataset.mapStyle`; CSS applies watercolor filters ONLY to `roadmap`/`terrain` while keeping `satellite`/`hybrid` crisp and untinted. Use keyless Esri tiles only in Demo Mode (never CartoDB or Stadia/Stamen).
6. **Leaflet `<img>` sizing override (critical)**: Always preserve `overflow: hidden` on `.wiw-cluster` (with `overflow: visible` on `.wiw-pin__frame`) and `width/height/max-width/max-height: 100% !important; min-width: 0; min-height: 0; flex: 1 1 0%; object-fit: cover;` on `.wiw-pin__thumb` and `.wiw-cluster__thumb` in `styles/main.css` and every `styles/themes/*.css`.
7. **Responsive `computeFitPadding()` & `fitToPins([])`**: Always preserve dynamic desktop-drawer, mobile top/floating chrome, and landscape-clamped padding in `js/map-engine.js`, plus clean reset to default center/zoom on empty `pins`.
8. **Journal byline ellipsis & broken-image resilience**: Keep `<span class="journal-card__byline-text">` (`display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;`) and pin thumbnail `onerror` ACL fallback.

---

## 5. Local Preview & Verification

### Run Locally
```bash
python3 -m http.server 8000
# Open http://localhost:8000/
```

### Verification Checklist After Changes
1. **Clean-Repo, Zero-PII & Static Integrity**:
   - Confirm `data/pins.json` parses cleanly and ships empty (`trips: []`, `pins: []`) with no `assets/samples/` directory and empty keys in `js/config.js`.
   - Confirm all ES module exports match across `js/{config,themes,data,firebase-store,photos-picker,map-engine,app,pin-viewer,pin-editor,exif}.js`, all 9 `styles/themes/*.css` exist, and `firestore.rules` enforces `hasOnly(...)` and denies `/allowlist/{email}`.
   - Verify Zero-PII unit/E2E invariants: Picker scope is strictly `photospicker.mediaitems.readonly`; OAuth tokens never touch storage/cookies/DOM; `DELETE /v1/sessions/{id}` runs in all branches; `sanitizePinForStorage()` strips PII keys & expiring `googleusercontent.com` URLs; Firebase auth emits only `{ signedIn, isEmailVerified }`.
2. **CLI EXIF Importer Smoke Test**:
   - Run `python3 scripts/import_photos.py --help` and test against temp EXIF + no-EXIF JPEGs (exit code 0, accurate lat/lng/date, graceful skip, valid merged JSON).
3. **Browser Checks (Desktop `1440×900` + Mobile `360×740`, `375×667`, `390×844`, `667×375`)**:
   - **Static Unconfigured Mode**: 0 Firebase/GIS network requests, 0 console/page errors, clean empty Totoro state, single-row mobile top bar, `sub16pxInputs = 0`, all 10 themes switch & persist cleanly.
   - **Mocked Firebase Mode (`window.__WIW_FIREBASE_SDK__`)**: Real-time `onSnapshot`, signed-out prompt, allowlisted save/edit/delete writing strictly sanitized PII-free docs, `permission-denied` friendly message, zero user PII in DOM/storage.
   - **Mocked Google Photos Picker Flow**: ACL-only default (`thumbnail: ""`), opt-in canvas-scrubbed thumbnail (no EXIF / no `baseUrl`), cancel flow, CORS fallback, revoke token.
   - **Google Maps Mock (`?key=TEST_KEY`)**: Enters `"google-maps"` mode via `OverlayView`, updates theme styles via `setCustomMapStyles(...)`, clears on `satellite`, and falls back cleanly to Demo Mode on `window.gm_authFailure()`.
