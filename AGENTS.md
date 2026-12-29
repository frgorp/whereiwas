# AGENTS.md — Where I Was

Engineering & architectural context for coding agents and contributors working on **Where I Was**.

---

## 1. Goal & Core Constraints

- **Product**: *Where I Was* — a personal, shared travel atlas for a small circle (~4 friends & family) to browse trips on an interactive world map, inspect photos/albums/videos per stop, switch between 10 Studio Ghibli–inspired watercolor themes, and add/edit memories without managing backend infrastructure.
- **Hosting**: Static site deployed directly to **GitHub Pages** (`.nojekyll` at repo root disables Jekyll processing). The production repository ships completely clean with an empty `data/pins.json` (`trips: []`, `pins: []`) and zero test sample photos.
- **Zero build step**: Pure HTML5, Vanilla CSS, and native browser ES modules (`<script type="module">`). Do **not** introduce npm, bundlers, TypeScript compilation, or framework build pipelines.
- **Local tooling**: Assume no Node/npm is required; **Python 3** (stdlib only) is available for local static serving (`python3 -m http.server`) and batch EXIF importing (`scripts/import_photos.py`).

---

## 2. File Map & Module Contracts

| Path | Responsibility & Export Contract |
| --- | --- |
| `.nojekyll` | Empty sentinel ensuring GitHub Pages serves static files directly without Jekyll. |
| `index.html` | Single-page semantic HTML5 shell (single `<h1>`, unique IDs on controls including `#theme-btn` and `#settings-btn`, loads default Totoro Google Fonts, `styles/main.css`, and `js/app.js` as ES module). |
| `styles/main.css` | Default **Totoro's Sunlit Meadow** watercolor stylesheet: layout for top bar, collapsible desktop sidebar / mobile bottom sheet, welcoming empty state (`.empty-state--welcome`), centered Pin Viewer modal, Pin Studio, Settings modal (including `.theme-grid` / `.theme-card`), and `.wiw-pin` / `.wiw-cluster` marker styles. |
| `styles/themes/*.css` | 9 lazily loaded theme stylesheets layered after `styles/main.css`: `kiki-harbor.css`, `spirited-twilight.css`, `howl-alpine.css`, `ponyo-cove.css`, `wind-sketchbook.css`, `mononoke-forest.css`, `whisper-dusk.css`, `laputa-sky.css`, `arrietty-herbarium.css`. |
| `js/config.js` | Exports `APP_CONFIG`, `getStoredApiKey`, `setStoredApiKey`, `getStoredMapId`, `setStoredMapId`, `getEffectiveApiKey`, `getEffectiveMapId`. Precedence: URL `?key=` / `?mapId=` → `localStorage` → `APP_CONFIG`. |
| `js/themes.js` | Exports `DEFAULT_THEME_ID` (`"totoro-meadow"`), `THEMES` (10 ordered theme descriptors with `id`, `number`, `name`, `filmInspiration`, `tagline`, `swatches`, `tripPalette`, `themeColor`, `cssHref`, `googleFontsHref`, `googleMapsStyles`), `getThemeById(id)`, `getStoredThemeId()`, `setStoredThemeId(id)`, `getEffectiveThemeId()`, `applyTheme(themeId)`. Precedence: URL `?theme=` → `localStorage` (`"wiw_theme_id"`) → `DEFAULT_THEME_ID`. |
| `js/data.js` | Exports `loadDataset`, `hasLocalDraft`, `loadDraft`, `saveDraft`, `clearDraft`, `normalizeDataset`, `validatePin`, `filterPins`, `extractYouTubeId`, `getYouTubeThumbnailUrl`, `getYouTubeEmbedUrl`, `getYouTubeWatchUrl`, `detectAlbumProvider`, `getPinMediaTypes`, `exportDatasetJson`. Note: `loadDataset()` fetches and normalizes JSON without silently overwriting with a local draft; callers opt into drafts explicitly. |
| `js/map-engine.js` | Exports `createMapController(containerEl, options)` (accepting optional `customMapStyles`) returning `{ setPins, selectPin, panToPin, fitToPins, setMapStyle, setCustomMapStyles, setPickLocationMode, reloadWithApiKey, getMode, destroy }`. Supports both Google Maps JS API and Demo Mode (Leaflet) behind one unified DOM contract (`.wiw-pin*`, `.wiw-cluster*`). `fitToPins([])` safely resets to default world center/zoom. |
| `js/app.js` | Top-level application coordinator wiring `config.js`, `themes.js`, `data.js`, `map-engine.js`, `pin-viewer.js`, `pin-editor.js`, filters, Travel Journal drawer (including `.empty-state--welcome` and synced `#journal-trip-filter` trip dropdown), draft banner (Export / Copy / Reset), `#theme-btn` shortcut, and Settings modal (Watercolor Theme Picker + Google Maps API key). |
| `js/pin-viewer.js` | Exports `createPinViewer(...)`. **Centered modal popup** (not a right-side slide-over) with Prev/Next navigation, photo gallery + fullscreen lightbox, linked album cards, ACL-only privacy banner, and dual-mode YouTube player. |
| `js/pin-editor.js` | Exports `createPinEditor(...)`. Pin Studio modal for creating/editing/deleting pins, client-side JPEG EXIF drag-and-drop (`js/exif.js`), "Pick on Map" visual coordinate selector, trip creation (swatches synced with the active theme's `tripPalette`), and dynamic album/video repeaters. |
| `js/exif.js` | Exports `extractPhotoExif(file)` → `Promise<{ lat: number \| null, lng: number \| null, date: string \| null }>`. Zero-dependency `ArrayBuffer` JPEG APP1 TIFF/EXIF parser (supports both `II` little-endian and `MM` big-endian byte orders). |
| `data/pins.json` | Canonical dataset: `{ version, updatedAt, trips: [{ id, name, color }], pins: [{ id, title, location, lat, lng, date, tripId, author, notes, thumbnail, photos, albums, videos }] }`. Ships cleanly empty (`trips: []`, `pins: []`) in production. |
| `scripts/import_photos.py` | Zero-dependency Python 3 CLI that scans JPEG directories, extracts EXIF GPS & `DateTimeOriginal` via pure-Python TIFF parsing, optionally generates thumbnails (Pillow if installed, ImageMagick `convert` fallback), and idempotently merges pin stubs into `data/pins.json`. |
| `assets/screenshots/*` | README documentation screenshots (`map-overview.png`, `theme-picker.png`, `pin-viewer.png`, `pin-studio.png`). |

### Preserving Contracts
- Keep exported function names and signatures across `js/config.js`, `js/themes.js`, `js/data.js`, `js/map-engine.js`, and `js/exif.js` backwards-compatible when adding features.
- Keep `data/pins.json` schema backwards-compatible through `normalizeDataset()` safe defaults.
- Keep the production repository free of sample/test pins and sample images (`data/pins.json` stays empty unless the owner intentionally commits personal memories).

---

## 3. Key Architectural Decisions

### 10 Built-In Studio Ghibli Watercolor Themes
- All 10 watercolor themes are built in via `js/themes.js` and selectable live from **Settings → Watercolor Theme** (also reachable via the `#theme-btn` palette button in the top bar):
  1. `totoro-meadow` *(default)* — Totoro's Sunlit Meadow (`cssHref: null`, `googleFontsHref: null` so default load makes zero extra network requests)
  2. `kiki-harbor` — Kiki's Coastal Harbor
  3. `spirited-twilight` — Spirited Away Bathhouse Twilight *(dark sumi-indigo theme)*
  4. `howl-alpine` — Howl's Alpine Meadow
  5. `ponyo-cove` — Ponyo Seafoam Cove
  6. `wind-sketchbook` — Wind Rises Aviation Sketchbook
  7. `mononoke-forest` — Mononoke Ancient Forest *(dark cedar-moss header over birch parchment)*
  8. `whisper-dusk` — Whisper of the Heart Golden Dusk
  9. `laputa-sky` — Laputa Sky Castle
  10. `arrietty-herbarium` — Arrietty Botanical Herbarium
- Persistence & override precedence: URL `?theme=<id>` → `localStorage` (`"wiw_theme_id"`) → `DEFAULT_THEME_ID` (`"totoro-meadow"`).
- `applyTheme(themeId)` updates `document.documentElement.dataset.theme`, `<meta name="theme-color">`, `#wiw-theme-fonts`, and `#wiw-theme-css`. Switching themes also passes `theme.googleMapsStyles` into `mapController.setCustomMapStyles(...)` and updates Pin Studio's trip color swatches (`theme.tripPalette`).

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
   - **Never** request `i.ytimg.com` thumbnails automatically for `private` videos — YouTube returns placeholder/broken thumbnails for private video IDs. Only show `video.thumbnail` if explicitly provided; otherwise render the twilight cinema fallback card.
   - **Keep `https://www.youtube.com/embed/...`** (not `youtube-nocookie.com`) in `getYouTubeEmbedUrl()` so signed-in Google session cookies can actually work when an invited viewer clicks *"Try Inline Embed"*.

### Privacy & ACL Model
- **Privacy by provider ACL, not client-side password gates**: Static client-side passwords provide only theater. Instead, media access is enforced by **Google Photos** and **YouTube** ACLs.
- Because a public GitHub Pages site exposes `data/pins.json`, anyone with the URL can view pin locations, titles, and notes. For stops containing sensitive/personal photos, commit **ACL-only pins** (`thumbnail: ""`, `photos: []`). Both map markers (`.wiw-pin--acl`) and Pin Viewer (ACL privacy notice banner) must always render cleanly with zero broken `<img>` elements when `thumbnail` is empty.
- **Full-site access control option**: If the owner ever wants to hide pin metadata/locations behind authentication as well, deploy the exact same static repo to **Cloudflare Pages** fronted by **Cloudflare Access** (email/Google allowlist for ~4 friends, zero code changes needed).

### Google Maps API Key & Demo Mode Fallback
- **Google Maps mode** (`js/map-engine.js`):
  - Reuses an existing `window.google?.maps?.Map` (enabling mock testing without duplicate script injection) or loads Maps JS API dynamically.
  - Renders custom HTML photo/ACL pins via `google.maps.OverlayView` (on `overlayMouseTarget` with click propagation isolation) so custom markers work even **without** a Cloud Map ID; optionally uses `AdvancedMarkerElement` when a `mapId` and marker library are available.
  - Applies the active theme's `googleMapsStyles` array (via `customMapStyles` option and `setCustomMapStyles()`) when `mapTypeId === "roadmap"` and no custom `mapId` is set, clearing styles on `satellite`/`hybrid`/`terrain` and restoring them when returning to `roadmap`.
  - Listens for `window.gm_authFailure` (load-time and runtime) plus script load errors/timeouts, falling back cleanly to Demo Mode with an informative error banner via `onStatusChange`.
- **Demo Mode fallback**: Lazily loads Leaflet from CDN with keyless Esri basemaps (plus an offline canvas fallback) so the site is immediately usable out of the box with no API key.
- **API key security**: Client-side browser API keys are always visible in network/source inspection and cannot be kept secret. Treat them as public restricted keys:
  - Lock down in Google Cloud Console with **HTTP referrer restrictions** (exact GitHub Pages origin), **API restriction** (`Maps JavaScript API` only), and a **low daily quota / billing alert** (the free monthly usage tier easily covers ~4 friends/family).
  - Alternatively, keep the git repo completely key-free by entering the key via the **Settings modal (`localStorage`)** or injecting it into `js/config.js` during a **GitHub Actions** deploy step using a repository Secret.

---

## 4. Visual & UX Guardrails (and Gotchas Learned)

1. **Aesthetic direction (Studio Ghibli–inspired hand-painted watercolor travel atlas)**:
   - **Default theme (`totoro-meadow`)**: Cold-pressed watercolor paper (`#FBF6EB`), warm cream wash (`#F4ECDA`), and translucent paper glass (`rgba(251, 246, 235, 0.88)`) accented with subtle inline SVG paper-grain texture (`feTurbulence`) and layered watercolor wash blooms; deep botanical forest-pine ink (`#22342E`); `Fraunces` + `Nunito` + `JetBrains Mono`; signature watercolor accents (`#D46A4C`, `#588E68`, `#4B8FB2`, `#D4953B`) and starry twilight indigo-pine (`#1E2E35` → `#283D46`) for Private YouTube cards.
   - **Theme contrast & modal parity**: Every theme stylesheet under `styles/themes/*.css` must preserve WCAG-legible contrast across inputs, selects (including `.journal-drawer__header .journal-trip-select` and dropdown SVG chevron color on dark themes like `spirited-twilight` or dark-header `mononoke-forest`), journal cards, `.theme-card`, `.empty-state--welcome`, and all modals (`#settings-modal`, `#pin-viewer-modal`, `#pin-editor-modal`).
   - **Journal trip filter dropdown**: Use the synced `#journal-trip-row` / `#journal-trip-filter` `<select>` dropdown (with colored `#journal-trip-dot`, bidirectionally synced with `#filter-trip` and hidden when `trips.length === 0`) inside `.journal-drawer__header` — never an overflowing horizontal chip strip.
   - **Centered Pin Viewer modal**: `#pin-viewer-modal` / `.viewer-sheet` / `.pin-viewer` renders as a **centered modal popup** (not a right-edge slide-over). Never introduce right-edge drawer geometry (`justify-content: flex-end`, `height: 100vh`, left-only border-radius) in `styles/main.css` or any `styles/themes/*.css`.
2. **Watercolor map toning & Google Maps `styles` hook**:
   - `js/map-engine.js` sets `containerEl.dataset.mapStyle = currentStyle` (`"roadmap" | "satellite" | "hybrid" | "terrain"`) on init and style changes (clearing on `destroy()`).
   - `styles/main.css` and `styles/themes/*.css` use `[data-map-style="roadmap"]` and `[data-map-style="terrain"]` to apply each theme's watercolor/gouache tone filter on `.leaflet-tile-pane` plus a subtle `pointer-events: none` paper-grain vignette, while keeping `satellite` and `hybrid` crisp and true-color (`filter: none`, vignette hidden).
3. **Leaflet `<img>` sizing override (critical)**: `leaflet.css` sets `.leaflet-container img { max-width: none !important; max-height: none !important; }`, which causes 3:2 thumbnails inside flex containers to overflow and squash into wide ovals. Always preserve in `styles/main.css` and every `styles/themes/*.css`:
   - `overflow: hidden` on `.wiw-cluster` (while keeping `overflow: visible` on `.wiw-pin__frame` so the pointer tail renders cleanly).
   - `width: 100% !important; height: 100% !important; max-width: 100% !important; max-height: 100% !important; min-width: 0; min-height: 0; flex: 1 1 0%; object-fit: cover;` on both `.wiw-pin__thumb` and `.wiw-cluster__thumb`.
4. **Drawer-aware `fitToPins` padding & empty-state reset**: On desktop, `.journal-drawer.is-open` overlaps the left edge of the map canvas. Always preserve `computeFitPadding()` in `js/map-engine.js` so western-hemisphere pins never land behind the open drawer, and ensure `fitToPins([])` safely resets to default world center/zoom without throwing.
5. **Keyless Demo Mode tiles only**: Use keyless Esri basemaps (`World_Street_Map`, `World_Imagery`, `World_Topo_Map`, plus Esri reference labels for `hybrid`) in Demo Mode. **Never** switch back to CartoDB or Stadia/Stamen basemap URLs, which watermark or fail without keys.
6. **Journal byline ellipsis**: `text-overflow: ellipsis` does not work on `display: inline-flex`. Keep the inner `<span class="journal-card__byline-text">` wrapper (`display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; min-width: 0;`) so dates truncate cleanly beside media chips.
7. **Broken-image resilience**: Pin markers attach an `onerror` fallback to switch cleanly to the ACL emblem icon if an external thumbnail ever fails to load.

---

## 5. Local Preview & Verification

### Run Locally
```bash
python3 -m http.server 8000
# Open http://localhost:8000/
```

### Verification Checklist After Changes
1. **Static, Clean-Repo & JSON integrity**:
   - Confirm `data/pins.json` parses cleanly and ships empty (`trips: []`, `pins: []`) with no `assets/samples/` directory committed.
   - Confirm ES module imports/exports match across `js/*.js` (including `js/themes.js`) and all 9 `styles/themes/*.css` files exist and load with HTTP 200.
2. **CLI EXIF importer smoke test**:
   ```bash
   python3 scripts/import_photos.py --help
   # Test against a temp directory containing a JPEG with EXIF GPS + DateTimeOriginal
   # and a JPEG without EXIF: expect exit code 0, accurate lat/lng/date, graceful skip
   # of the no-EXIF image, and valid merged pins.json output.
   ```
3. **Browser checks (Desktop `1440x900` + Mobile `390x844`)**:
   - **Clean Empty Start & Default Theme**: Fresh load defaults to `totoro-meadow` (`document.documentElement.dataset.theme === "totoro-meadow"`, 0 console/page errors), displays `.empty-state--welcome`, `Fit All` safely centers the world map on 0 pins, and `#empty-add-pin-btn` opens Pin Studio.
   - **All 10 Themes**: Open Settings (or click `#theme-btn`), cycle through all 10 `.theme-card` buttons verifying 0 404s, 0 console errors, live CSS & `localStorage` (`wiw_theme_id`) persistence across reload, `?theme=spirited-twilight` query override, crisp contrast on dark/twilight themes, and untinted true-color `satellite`/`hybrid`.
   - **Pin Studio, Centered Pin Viewer & Drafts**: Add a pin with EXIF GPS/date + album + Unlisted & Private YouTube videos, confirm map marker & journal card appear, open Pin Viewer and verify it is horizontally **centered** in the viewport (with album card, Unlisted click-to-play iframe, Private Sign-In card + Try Inline Embed), verify valid Export `pins.json`, and Reset Draft back to clean empty state.
   - **Google Maps Mode**: Verify `?key=TEST_KEY` with a `window.google.maps` mock enters `"google-maps"` mode via `OverlayView`, receives active theme `googleMapsStyles` via `setCustomMapStyles(...)` on theme switch (clearing on `satellite`), and falls back cleanly to Demo Mode with an error banner when `window.gm_authFailure()` fires.
