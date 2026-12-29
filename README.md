# Where I Was

A zero-build, static interactive travel atlas designed for a close circle of friends & family — hosted straight from **GitHub Pages**, styled with **10 built-in Studio Ghibli–inspired watercolor themes**, powered by **Google Maps** (with an automatic **Demo Map** fallback), and built for **privacy-by-ACL** media sharing via **Google Photos** and **YouTube**.

> **AI Disclaimer**: The application code, 10 Studio Ghibli–inspired watercolor themes, and documentation in this repository were created with AI assistance. Review configuration, API key restrictions, and sharing settings before deploying with personal travel data.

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
- **Clean production start**: Ships with an empty `data/pins.json` (`trips: []`, `pins: []`) and a welcoming empty state so no demo/test data ever leaks onto your live site.
- **10 live Ghibli watercolor themes**: Defaults to **Totoro's Sunlit Meadow** with zero extra CSS or font requests on initial load; other themes load lazily on selection.
- **Google Maps + graceful Demo Map fallback**: Renders custom photo & cartographic ACL markers with smooth clustering and per-theme watercolor map styles on Google Maps when an API key is configured, and falls back seamlessly to an interactive Leaflet Demo Map (using keyless Esri tiles) whenever no key is set or if Google Maps auth fails.
- **Privacy-by-ACL media model**: Keep heavy or sensitive photos and videos off your GitHub repository. Link shared Google Photos / iCloud / Google Drive / Flickr albums and commit either lightweight public thumbnails or **ACL-only metadata pins** (`thumbnail: ""`).
- **Dual-mode YouTube support**:
  - **Unlisted (Inline Embed)**: Shows a click-to-play thumbnail facade and streams inline on click with zero upfront iframe bloat.
  - **Private (Google Sign-In Required)**: Displays an explicit lock-badged twilight cinema card (never a broken `ytimg` thumbnail) with a direct *"Watch on YouTube (Sign-in Required)"* CTA plus an optional *"Try Inline Embed"* toggle for browsers signed into an invited Google account.
- **Browser Pin Studio + Client-Side EXIF**: Drop a JPEG straight onto Pin Studio to read EXIF GPS & capture date locally in your browser (nothing is uploaded), pick coordinates right on the map, preview live via `localStorage` drafts, and export a clean `data/pins.json`.
- **Batch CLI importer**: `scripts/import_photos.py` scans a folder of travel JPEGs with zero third-party Python dependencies and merges pin stubs into `data/pins.json`.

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

## Setting Up a Google Maps API Key

Without an API key, **Where I Was** opens automatically in **Demo Map** mode so you can explore, switch themes, and add pins right away. To switch to **Google Maps** (Roadmap, Satellite, Hybrid, Terrain):

1. Go to [Google Cloud Console](https://console.cloud.google.com/) and create or select a project.
2. Enable **Maps JavaScript API** under **APIs & Services → Library**.
3. Create an API key under **APIs & Services → Credentials → Create Credentials → API key**.
4. **Lock down the key** (client-side browser keys cannot be hidden from page visitors, so restrictions are essential):
   - **Application restrictions**: Choose **Websites (HTTP referrers)** and add:
     - `https://<your-username>.github.io/*`
     - `http://localhost:*/*` (optional, for local testing)
   - **API restrictions**: Restrict the key to **Maps JavaScript API** only.
   - **Quotas & billing safety**: Set a low daily Maps JavaScript API quota cap and a monthly billing alert in Google Cloud Console.
5. **Cost note**: Google Maps Platform includes a generous free monthly usage threshold for Dynamic Maps loads — a small private atlas shared among ~4 friends and family stays comfortably within the free tier.

### Activating & Keeping Your Key Private

Key resolution follows this precedence:

1. **URL parameter** (handy for quick tests): `?key=YOUR_API_KEY` (and optional `&mapId=YOUR_MAP_ID`)
2. **Browser Settings modal (`localStorage`)** — *keep the repo completely key-free*: Click the **Demo Map** status pill or the **Settings** icon, paste your key, and click **Save & Activate Google Maps**. Each friend saves it once in their own browser without committing any key to Git.
3. **GitHub Actions Secret deploy step** — *also keeps the repo key-free*: Store your restricted key in GitHub **Settings → Secrets and variables → Actions** and inject it into `js/config.js` during a Pages workflow deploy.
4. **Hardcoded restricted key in `js/config.js`** (simplest zero-CI setup when GCP HTTP-referrer, API, and daily quota restrictions are enabled):

```js
export const APP_CONFIG = {
  siteTitle: "Where I Was",
  siteSubtitle: "Shared travel atlas for friends & family",
  googleMapsApiKey: "YOUR_RESTRICTED_API_KEY",
  googleMapsMapId: "", // optional; custom photo pins work even without a Map ID
  defaultCenter: { lat: 24, lng: 12 },
  defaultZoom: 2.5,
  dataUrl: "data/pins.json",
};
```

---

## Privacy: Unlisted vs Private YouTube, Album ACLs & Private Hosting

Because GitHub Pages sites are typically public, **Where I Was** separates *map storytelling* from *private media storage* rather than relying on a fragile static password gate:

### Album Sharing (Google Photos, iCloud, Google Drive, Flickr)
- Store full-resolution albums in **Google Photos** (or iCloud / Google Drive / Flickr) and share them only with your group.
- Paste the shared album URL into a pin's `albums` list along with an optional `accessNote`.
- For stops with family portraits or candid moments you don't want hosted publicly, leave `thumbnail: ""` and `photos: []`. The map renders a clean **ACL emblem pin** and the viewer explains that photos are protected by the album provider's sharing permissions.

### YouTube Modes
| Mode | `visibility` value | Behavior in Where I Was | Best for |
| --- | --- | --- | --- |
| **Unlisted** | `"unlisted"` | Shows a crisp YouTube thumbnail facade (`i.ytimg.com`) and injects an inline YouTube `<iframe>` on click. | Scenic clips you're comfortable sharing with anyone who has the atlas link. |
| **Private** | `"private"` | Renders a lock-badged card without relying on public `ytimg` thumbnails, with a primary **Watch on YouTube (Sign-in Required)** link and an optional **Try Inline Embed** button (works when the viewer's browser is signed into an invited Google account with YouTube cookies enabled). | Personal family/friend clips restricted strictly to invited Google accounts in YouTube Studio. |

### Optional Full-Site Access Control
If you also want to hide pin locations, titles, and notes from the public internet, deploy this same static repository to **Cloudflare Pages** and enable **Cloudflare Access** with an email/Google login allowlist for your friends and family (zero app code changes required).

---

## Adding Your First Pins

`data/pins.json` starts cleanly empty (`trips: []`, `pins: []`). Add your own travel stops in either of two ways:

### Option 1: Pin Studio (In-Browser Editor)

1. Click **+ Add Your First Pin** in the Travel Journal (or **+ Add Pin** in the top bar / **Edit Pin** inside any existing pin viewer).
2. Either **drop a JPEG photo** to extract EXIF GPS coordinates and capture date locally in the browser, click **Pick on Map** to drop a coordinate visually, or enter latitude/longitude directly.
3. Fill in the title, location, trip, friend/author, notes, optional cover thumbnail, shared album links, and YouTube links (selecting **Unlisted** or **Private** per video).
4. Click **Save Pin to Draft** to preview live in your browser (saved to a `localStorage` draft).
5. Click **Export pins.json** from the draft banner to download or copy the updated JSON, replace `data/pins.json`, and commit/push to GitHub.

### Option 2: Batch CLI Importer (`scripts/import_photos.py`)

Use the included Python 3 script to scan a folder of JPEG travel photos, read EXIF GPS coordinates and `DateTimeOriginal` (zero third-party Python packages required), and merge pin stubs into `data/pins.json`:

```bash
# ACL-only import (reads EXIF GPS & date; does not copy any images into the repo)
python3 scripts/import_photos.py \
  --input ~/Photos/KyotoTrip \
  --output data/pins.json \
  --trip "Japan Autumn Trail" \
  --author Maya \
  --album-url "https://photos.app.goo.gl/your-shared-album"

# Optional: also generate web-sized JPEG thumbnails (uses Pillow if installed,
# or ImageMagick `convert` as fallback)
python3 scripts/import_photos.py \
  --input ~/Photos/KyotoTrip \
  --output data/pins.json \
  --trip "Japan Autumn Trail" \
  --author Maya \
  --album-url "https://photos.app.goo.gl/your-shared-album" \
  --thumbs-dir assets/thumbs
```

Run `python3 scripts/import_photos.py --help` to see all options (`--trip-color`, `--album-title`, `--access-note`, `--thumb-max-size`, `--recursive`, `--dry-run`). Photos without GPS EXIF are skipped gracefully without failing the import, and re-running the command merges cleanly by pin ID while preserving hand-edited notes and media links.

---

## Dataset Schema (`data/pins.json`)

```json
{
  "version": 1,
  "updatedAt": "2026-12-29",
  "trips": [
    { "id": "japan-autumn-2025", "name": "Japan Autumn Trail", "color": "#D46A4C" }
  ],
  "pins": [
    {
      "id": "kyoto-arashiyama",
      "title": "Arashiyama Bamboo Dawn",
      "location": "Kyoto, Japan",
      "lat": 35.0168,
      "lng": 135.6713,
      "date": "2025-11-08",
      "tripId": "japan-autumn-2025",
      "author": "Maya",
      "notes": "Morning light through the bamboo grove.",
      "thumbnail": "assets/thumbs/kyoto-bamboo.jpg",
      "photos": [
        { "url": "assets/thumbs/kyoto-bamboo.jpg", "caption": "Sunrise walk." }
      ],
      "albums": [
        {
          "title": "Kyoto RAW Selects",
          "url": "https://photos.google.com/share/...",
          "provider": "google-photos",
          "accessNote": "Shared with invited friends on Google Photos."
        }
      ],
      "videos": [
        {
          "title": "Japan Autumn Reel",
          "url": "https://www.youtube.com/watch?v=VIDEO_ID",
          "videoId": "VIDEO_ID",
          "visibility": "unlisted",
          "thumbnail": "",
          "accessNote": "Unlisted YouTube video — plays inline."
        }
      ]
    }
  ]
}
```

---

## Contributing & Architecture

See [AGENTS.md](AGENTS.md) for the full file map, ES module export contracts, 10-theme watercolor architecture, Google Photos ACL & dual-mode YouTube rationale, visual guardrails, and local verification checklist for contributors and coding agents.
