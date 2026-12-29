# Where I Was

A zero-build, static interactive travel atlas designed for a close circle of friends & family — hosted straight from **GitHub Pages**, styled with **10 built-in Studio Ghibli–inspired watercolor themes**, powered by **Google Maps** (with an automatic **Demo Map** fallback), optionally synced live via **Firebase Cloud Firestore** + **Google Photos Picker API**, and engineered around **privacy-by-ACL** and **zero unnecessary PII**.

> **AI Disclaimer**: The application code, 10 Studio Ghibli–inspired watercolor themes, Firestore security rules, and documentation in this repository were created with AI assistance. Review configuration, API key restrictions, Firestore rules, and sharing settings before deploying with personal travel data.

---

## Screenshots

### Clean Watercolor Atlas & Welcoming Empty State
![Where I Was default Totoro's Sunlit Meadow watercolor map with welcoming empty Travel Journal drawer](assets/screenshots/map-overview.png)
*Default **Totoro's Sunlit Meadow** watercolor theme launching cleanly with zero test data and a welcoming empty Travel Journal ready for your first pin.*

### 10 Built-In Studio Ghibli Watercolor Themes
![Settings modal displaying the 10 built-in Studio Ghibli watercolor theme cards with 4-color swatches](assets/screenshots/theme-picker.png)
*Live Watercolor Theme Picker inside Settings (and via the top-bar palette button) with instant switching and `localStorage` persistence.*

### Centered Pin Viewer — Shared Albums & Dual-Mode YouTube
![Centered Pin Viewer modal displaying a Privacy-by-ACL banner, a shared Google Photos album card, and an Unlisted click-to-play YouTube facade](assets/screenshots/pin-viewer.png)
*Centered watercolor memory viewer modal showing ACL-only privacy guidance, linked shared albums, and dual-mode YouTube playback.*

### Pin Studio — Client-Side EXIF & Map Picker
![Pin Studio modal showing local JPEG EXIF GPS and date auto-fill, coordinate inputs, Pick on Map button, and story fields](assets/screenshots/pin-studio.png)
*In-browser Pin Studio with zero-upload JPEG EXIF GPS/date extraction, interactive map coordinate picking, and `pins.json` export.*

---

## 10 Built-In Studio Ghibli Watercolor Themes

Switch themes live at any time via the **palette icon** in the top bar or **Settings → Watercolor Theme**. Your selection saves automatically to `localStorage` (`wiw_theme_id`), and you can preview or share any theme via `?theme=<id>` (for example, `?theme=spirited-twilight`). Each theme pairs custom UI washes, typography, map toning, and its own Google Maps `styles` palette (while keeping Satellite and Hybrid imagery crisp and true-color):

| # | Theme ID | Name | Film Inspiration |
| --- | --- | --- | --- |
| 1 | `totoro-meadow` *(default)* | **Totoro's Sunlit Meadow** | *My Neighbor Totoro* |
| 2 | `kiki-harbor` | **Kiki's Coastal Harbor** | *Kiki's Delivery Service* |
| 3 | `spirited-twilight` | **Spirited Away Bathhouse Twilight** | *Spirited Away* |
| 4 | `howl-alpine` | **Howl's Alpine Meadow** | *Howl's Moving Castle* |
| 5 | `ponyo-cove` | **Ponyo Seafoam Cove** | *Ponyo* |
| 6 | `wind-sketchbook` | **Wind Rises Aviation Sketchbook** | *The Wind Rises* |
| 7 | `mononoke-forest` | **Mononoke Ancient Forest** | *Princess Mononoke* |
| 8 | `whisper-dusk` | **Whisper of the Heart Golden Dusk** | *Whisper of the Heart* |
| 9 | `laputa-sky` | **Laputa Sky Castle** | *Castle in the Sky* |
| 10 | `arrietty-herbarium` | **Arrietty Botanical Herbarium** | *The Secret World of Arrietty* |

---

## Features

- **Zero build step**: Pure HTML5, CSS3, and native ES Modules. Commit and deploy directly to GitHub Pages.
- **Clean production start + opt-in Demo Content Mode**: Ships with an empty `data/pins.json` (`trips: []`, `pins: []`) and a welcoming empty state so no demo/test data ever leaks onto your live site. Anyone can preview a populated 12-pin atlas on demand via **Settings → Demo Content Mode** (or `?demo=1`), lazily imported in memory from `js/demo-data.js` with self-contained watercolor SVG postcards — strictly read-only and never modifying `data/pins.json`, `localStorage` drafts, or Firestore.
- **Optional Live Cloud Sync (Firebase)**: Connect a free Firebase project (Cloud Firestore + allowlisted Google Sign-In) so your ~4 friends can add, edit, and delete pins directly in the browser with real-time sync — no Git commits needed. When unconfigured, the app runs 100% in Static / Local Draft mode with zero Firebase network requests.
- **Google Photos Picker API (in Pin Studio)**: Pick photos straight from Google Photos using the minimal `photospicker.mediaitems.readonly` scope. Defaults to **ACL-only** (`thumbnail: ""`, zero image bytes saved), with an opt-in checkbox to generate a canvas-re-encoded, EXIF-scrubbed preview thumbnail (`<= 400px` JPEG).
- **Strict Zero-PII Architecture**: Never stores or renders friend emails, Firebase UIDs, Google display names/avatars, Google Photos media IDs, original filenames, camera/EXIF metadata, sub-second timestamps, expiring `baseUrl`s, or OAuth access tokens.
- **10 live Ghibli watercolor themes**: Defaults to **Totoro's Sunlit Meadow** with zero extra CSS or font requests on initial load; other themes load lazily on selection.
- **Google Maps + graceful Demo Map fallback**: Renders custom photo & cartographic ACL markers with smooth clustering and per-theme watercolor map styles on Google Maps when an API key is configured, and falls back seamlessly to an interactive Leaflet Demo Map (using keyless Esri tiles) whenever no key is set or if Google Maps auth fails.
- **Dual-mode YouTube support**:
  - **Unlisted (Inline Embed)**: Shows a click-to-play thumbnail facade and streams inline on click with zero upfront iframe bloat.
  - **Private (Google Sign-In Required)**: Displays an explicit lock-badged twilight cinema card (never a broken `ytimg` thumbnail) with a direct *"Watch on YouTube (Sign-in Required)"* CTA plus an optional *"Try Inline Embed"* toggle for browsers signed into an invited Google account.
- **Mobile-first ergonomics**: Single-row mobile top bar down to `360px`, `40×40px` touch targets, `16px` mobile inputs (preventing iOS Safari auto-zoom), safe-area inset handling, and dynamic mobile/landscape map framing.
- **Local JPEG EXIF & Batch CLI Importer**: Drop a JPEG onto Pin Studio to read GPS & date locally in the browser, or run `scripts/import_photos.py` (zero third-party Python dependencies) to batch-merge pin stubs into `data/pins.json`.

---

## Deploying on GitHub Pages

1. Push this repository to GitHub (the included `.nojekyll` file ensures GitHub Pages serves static files as-is).
2. Open your repository **Settings → Pages**.
3. Under **Build and deployment**, set **Source** to **Deploy from a branch**, pick `main` (or `master`) and `/ (root)`, then click **Save**.
4. Your atlas will be live at `https://<username>.github.io/<repo>/` within a minute, opening cleanly to the welcoming empty state ready for your first pin.

> **Local preview**: Serve the repository over HTTP (ES modules require an HTTP origin, not `file://`):
> ```bash
> python3 -m http.server 8000
> ```
> Then open `http://localhost:8000/`.

---

## Optional: Setting Up Live Cloud Sync (Firebase)

Without Firebase configured, **Where I Was** runs completely offline-friendly in **Static / Local Draft** mode (`data/pins.json` + browser `localStorage` draft + Export JSON) and makes **zero** Firebase network requests. To let your ~4 friends save and sync pins live without touching Git:

1. **Create a Firebase project** on the free **Spark** plan at [console.firebase.google.com](https://console.firebase.google.com/).
2. **Enable Google Sign-In**:
   - Open **Authentication → Sign-in method**, enable **Google**, and save.
   - Under **Authentication → Settings → Authorized domains**, add `<your-username>.github.io` (and `localhost` is already included for local testing).
3. **Create a Cloud Firestore database** in production mode (**Firestore Database → Create database**).
4. **Add your ~4 friends to the server-side allowlist**:
   - In **Firestore Database → Data**, click **Start collection** and name it `allowlist`.
   - For each friend allowed to edit, add a document whose **Document ID** is their exact verified Google email address (e.g. `friend@gmail.com`). Leave the document fields empty (or a single dummy field like `enabled: true`).
   - Because `/allowlist/{email}` has `allow read, write: if false;`, friend email addresses are **never committed to Git** and **can never be queried or listed by any browser**.
5. **Deploy [`firestore.rules`](firestore.rules)**:
   - Copy the contents of [`firestore.rules`](firestore.rules) into **Firestore Database → Rules** and click **Publish** (or deploy via `firebase deploy --only firestore:rules`).
   - *Optional private reads*: By default, `firestore.rules` allows public read access (`allow read: if true;`) so anyone with your atlas URL can browse while only allowlisted editors can write. To make reads invite-only too, change both `allow read: if true;` lines in `firestore.rules` to `allow read: if isAllowlistedEditor();`.
6. **Connect the web app**:
   - In **Project Settings → Your apps → Web app (`</>`)**, copy `apiKey`, `authDomain`, `projectId`, and `appId`.
   - Either paste them in **Settings → Cloud Sync (Firebase)** (saved only to your browser's `localStorage`), or commit those public Firebase web config identifiers into `APP_CONFIG.firebase` in `js/config.js` so all friends connect automatically.
   - *Migrating existing `pins.json`*: Use **Settings → Cloud Sync → Import JSON into Firebase** once signed in as an allowlisted editor, and **Export Backup `pins.json`** any time you want a local snapshot.

---

## Optional: Setting Up Google Photos Picker API

Because Google deprecated the Google Photos Library API shared-album listing endpoints in March 2025, Pin Studio integrates the official **Google Photos Picker API** so friends can pick photos directly from their Google Photos library:

1. In [Google Cloud Console](https://console.cloud.google.com/), select your project and enable **Google Photos Picker API** under **APIs & Services → Library**.
2. Configure the **OAuth consent screen** (**Google Auth Platform → Branding / Audience**):
   - Choose **External** and keep the Publishing status in **Testing** mode.
   - Add your ~4 friends' Google email addresses under **Test users**.
   - **Why Testing mode is ideal**: For a small friends-and-family atlas (up to 100 test users), staying in Testing mode completely avoids Google's public OAuth app verification process!
3. Create an **OAuth 2.0 Client ID** (**Clients → Create Client → Web application**):
   - Add **Authorized JavaScript origins**:
     - `https://<your-username>.github.io`
     - `http://localhost:8000` (optional, for local preview)
   - Copy the generated Client ID (`xxxx.apps.googleusercontent.com`).
4. Paste the Client ID into **Settings → Google Photos Picker API** (or `?photosClientId=...` or `APP_CONFIG.googlePhotosClientId` in `js/config.js`).

---

## Strict Zero-PII & Privacy-by-ACL Architecture

**Where I Was** is designed so personal identifiers and private camera metadata never leak into Firestore, `localStorage`, `data/pins.json`, or the rendered DOM:

- **Minimal OAuth scope**: The Google Photos Picker requests **only** `https://www.googleapis.com/auth/photospicker.mediaitems.readonly` — never `email`, `profile`, `openid`, or `photoslibrary`.
- **Memory-only tokens & mandatory session cleanup**: Picker OAuth access tokens live strictly inside closure memory (never `localStorage`, `sessionStorage`, cookies, or `window`), include a one-click **Disconnect & Revoke Token** button, and always call `DELETE /v1/sessions/{id}` on completion, cancellation, or error.
- **ACL-only default & canvas EXIF scrubbing**:
  - Picking photos defaults to **ACL-only** (`thumbnail: ""`, zero image bytes stored) — extracting only coarse `YYYY-MM-DD` date granularity and item counts, while immediately discarding Google `mediaItemId`, original filename, camera make/model, full sub-second `createTime`, and expiring `baseUrl`.
  - If a user explicitly checks *"Generate EXIF-scrubbed preview thumbnail"*, the image is fetched in memory and re-encoded through an offscreen `<canvas>` (`<= 400px` JPEG), stripping 100% of binary EXIF/IPTC/XMP headers before saving.
- **Zero Firebase user PII in UI or storage**: `js/firebase-store.js` exposes only `{ signedIn, isEmailVerified }` to the UI (`"Cloud Sync · Editor"` / `"Cloud Sync · Read-Only"`) — never rendering, logging, or storing Google emails, Firebase UIDs, display names, or profile avatar URLs.
- **Defense-in-depth storage whitelisting**: Both client-side `sanitizePinForStorage()` / `sanitizeTripForStorage()` (`js/data.js`) and server-side `firestore.rules` (`data.keys().hasOnly([...])`) enforce an exact allowlist of non-PII fields and block expiring `*.googleusercontent.com` / `photos.googleapis.com` URLs.
- **Album ACLs & Dual-Mode YouTube**:
  - Store full-resolution albums in **Google Photos** (or iCloud / Google Drive / Flickr) and link them with access notes; leave `thumbnail: ""` and `photos: []` for ACL-only stops.
  - **Unlisted YouTube** (`visibility: "unlisted"`) renders a click-to-play facade (`i.ytimg.com`) -> inline `<iframe>`.
  - **Private YouTube** (`visibility: "private"`) renders a lock-badged twilight cinema card (never requesting broken `i.ytimg.com` thumbnails) with a direct **Watch on YouTube (Sign-in Required)** link plus an optional **Try Inline Embed** toggle for browsers signed into an invited Google account.
- **Optional Full-Site Access Control**: To gate the entire static site behind login as well, either switch `firestore.rules` to `allow read: if isAllowlistedEditor();` or deploy to **Cloudflare Pages** fronted by **Cloudflare Access** (email/Google allowlist, zero code changes).

---

## Setting Up a Google Maps API Key

Without an API key, **Where I Was** opens automatically in **Demo Map** mode (keyless Esri tiles via Leaflet). To switch to **Google Maps** (Roadmap with per-theme Ghibli watercolor `styles`, Satellite, Hybrid, Terrain):

1. Go to [Google Cloud Console](https://console.cloud.google.com/) and enable **Maps JavaScript API**.
2. Create an API key under **APIs & Services → Credentials** and lock it down:
   - **Application restrictions**: **Websites (HTTP referrers)** → `https://<your-username>.github.io/*` (and optionally `http://localhost:*/*`).
   - **API restrictions**: **Maps JavaScript API** only.
   - **Quotas & billing safety**: Set a low daily quota cap and billing alert (the free monthly usage tier easily covers ~4 friends/family).
3. Activate via `?key=YOUR_API_KEY`, **Settings → Google Maps API** (`localStorage`, keeps repo key-free), a **GitHub Actions Secret** deploy step, or `APP_CONFIG.googleMapsApiKey` in `js/config.js`:

```js
export const APP_CONFIG = {
  siteTitle: "Where I Was",
  siteSubtitle: "Shared travel atlas for friends & family",
  googleMapsApiKey: "YOUR_RESTRICTED_API_KEY",
  googleMapsMapId: "",
  googlePhotosClientId: "",
  firebase: {
    apiKey: "",
    authDomain: "",
    projectId: "",
    appId: "",
  },
  defaultCenter: { lat: 24, lng: 12 },
  defaultZoom: 2.5,
  dataUrl: "data/pins.json",
};
```

---

## Adding Your First Pins

`data/pins.json` starts cleanly empty (`trips: []`, `pins: []`). Want to explore a populated map first? Open **Settings → Demo Content Mode** and click **Preview Sample Content** (or visit `?demo=1`) to browse 12 sample stops across 4 trips with self-contained watercolor SVG postcards, albums, and Unlisted/Private YouTube videos — strictly read-only and in-memory, with a one-click **Exit Demo** button.

Add your own travel stops in any of two ways:

### Option 1: Pin Studio (Live Cloud Sync or Local Draft)

1. Click **+ Add Your First Pin** in the Travel Journal (or **+ Add Pin** in the top bar / **Edit Pin** inside any pin viewer).
2. Populate date/coordinates via **Pick from Google Photos**, local **JPEG EXIF drag-and-drop** (processed strictly in-browser), **Pick on Map**, or manual entry.
3. Fill in title, location, trip, friend/author label, notes, shared album links, and YouTube links (**Unlisted** or **Private**).
4. Click **Save Pin** — when Firebase Cloud Sync is connected and you are signed in, the pin syncs immediately for everyone; in Static mode, it saves to a local draft so you can click **Export `pins.json`** and commit to GitHub.

### Option 2: Batch CLI Importer (`scripts/import_photos.py`)

Use the included zero-dependency Python 3 CLI to scan a folder of JPEG photos, extract EXIF GPS & `DateTimeOriginal`, and merge pin stubs into `data/pins.json`:

```bash
# ACL-only import (reads EXIF GPS & date; does not copy any images into the repo)
python3 scripts/import_photos.py \
  --input ~/Photos/KyotoTrip \
  --output data/pins.json \
  --trip "Japan Autumn Trail" \
  --author Maya \
  --album-url "https://photos.app.goo.gl/your-shared-album"

# Optional: also generate web-sized JPEG thumbnails (Pillow or ImageMagick fallback)
python3 scripts/import_photos.py \
  --input ~/Photos/KyotoTrip \
  --output data/pins.json \
  --trip "Japan Autumn Trail" \
  --author Maya \
  --album-url "https://photos.app.goo.gl/your-shared-album" \
  --thumbs-dir assets/thumbs
```

Run `python3 scripts/import_photos.py --help` for all options (`--trip-color`, `--album-title`, `--access-note`, `--thumb-max-size`, `--recursive`, `--dry-run`).

---

## Contributing & Architecture

See [AGENTS.md](AGENTS.md) for the full file map, ES module export contracts, Zero-PII & Firestore security rules design, 10-theme watercolor architecture, mobile guardrails, and verification checklist for contributors and coding agents.
