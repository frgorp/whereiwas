/**
 * Where I Was — Built-in Studio Ghibli–inspired Watercolor Themes.
 *
 * All 10 themes are selectable live from Settings (persisted to localStorage
 * under "wiw_theme_id" and overrideable via URL ?theme=<id>).
 * Default theme ("totoro-meadow") is compiled into index.html + styles/main.css
 * so initial page load requires zero extra stylesheet or font requests.
 */

const STORAGE_KEY = "wiw_theme_id";
const THEME_CSS_LINK_ID = "wiw-theme-css";
const THEME_FONTS_LINK_ID = "wiw-theme-fonts";

export const DEFAULT_THEME_ID = "totoro-meadow";

function buildGoogleMapsStyles({
  land,
  natural,
  terrain,
  manMade,
  water,
  waterText,
  waterStroke,
  park,
  parkText,
  highwayFill,
  highwayStroke,
  arterialFill,
  arterialStroke,
  localFill,
  localStroke,
  transit,
  countryStroke,
  provinceStroke,
  labelFill,
  labelStroke,
  localityFill,
}) {
  return Object.freeze([
    { elementType: "geometry", stylers: [{ color: land }] },
    { elementType: "labels.text.fill", stylers: [{ color: labelFill }] },
    { elementType: "labels.text.stroke", stylers: [{ color: labelStroke }, { weight: 2.5 }] },
    { featureType: "water", elementType: "geometry", stylers: [{ color: water }] },
    { featureType: "water", elementType: "labels.text.fill", stylers: [{ color: waterText }] },
    {
      featureType: "water",
      elementType: "labels.text.stroke",
      stylers: [{ color: waterStroke }, { weight: 2 }],
    },
    { featureType: "landscape.natural", elementType: "geometry", stylers: [{ color: natural }] },
    {
      featureType: "landscape.natural.terrain",
      elementType: "geometry",
      stylers: [{ color: terrain }],
    },
    { featureType: "landscape.man_made", elementType: "geometry", stylers: [{ color: manMade }] },
    { featureType: "poi", elementType: "labels.icon", stylers: [{ visibility: "off" }] },
    { featureType: "poi.business", stylers: [{ visibility: "off" }] },
    { featureType: "poi.park", elementType: "geometry", stylers: [{ color: park }] },
    { featureType: "poi.park", elementType: "labels.text.fill", stylers: [{ color: parkText }] },
    { featureType: "road.highway", elementType: "geometry.fill", stylers: [{ color: highwayFill }] },
    {
      featureType: "road.highway",
      elementType: "geometry.stroke",
      stylers: [{ color: highwayStroke }],
    },
    {
      featureType: "road.arterial",
      elementType: "geometry.fill",
      stylers: [{ color: arterialFill }],
    },
    {
      featureType: "road.arterial",
      elementType: "geometry.stroke",
      stylers: [{ color: arterialStroke }],
    },
    { featureType: "road.local", elementType: "geometry.fill", stylers: [{ color: localFill }] },
    { featureType: "road.local", elementType: "geometry.stroke", stylers: [{ color: localStroke }] },
    { featureType: "road", elementType: "labels.icon", stylers: [{ visibility: "off" }] },
    { featureType: "transit.line", elementType: "geometry", stylers: [{ color: transit }] },
    {
      featureType: "transit.station",
      elementType: "labels.icon",
      stylers: [{ saturation: -45 }, { lightness: 10 }],
    },
    {
      featureType: "administrative.country",
      elementType: "geometry.stroke",
      stylers: [{ color: countryStroke }, { weight: 1.1 }],
    },
    {
      featureType: "administrative.province",
      elementType: "geometry.stroke",
      stylers: [{ color: provinceStroke }, { weight: 0.7 }],
    },
    {
      featureType: "administrative.locality",
      elementType: "labels.text.fill",
      stylers: [{ color: localityFill }],
    },
  ]);
}

export const THEMES = Object.freeze([
  Object.freeze({
    id: "totoro-meadow",
    number: 1,
    name: "Totoro's Sunlit Meadow",
    filmInspiration: "My Neighbor Totoro",
    tagline: "Cold-pressed watercolor paper, deep botanical pine ink, meadow sage & sunset coral washes.",
    swatches: Object.freeze(["#FBF6EB", "#22342E", "#588E68", "#D46A4C"]),
    tripPalette: Object.freeze(["#D46A4C", "#588E68", "#4B8FB2", "#D4953B"]),
    themeColor: "#FBF6EB",
    cssHref: null,
    googleFontsHref: null,
    googleMapsStyles: buildGoogleMapsStyles({
      land: "#F5EEDB",
      natural: "#F3ECD7",
      terrain: "#E2E6C5",
      manMade: "#EFE6D0",
      water: "#A5D3E6",
      waterText: "#386375",
      waterStroke: "#EAF5FA",
      park: "#B7D5A3",
      parkText: "#35583D",
      highwayFill: "#E8C784",
      highwayStroke: "#D2AC62",
      arterialFill: "#E8C784",
      arterialStroke: "#DEC189",
      localFill: "#FFFBF0",
      localStroke: "#E8DFC8",
      transit: "#C8BFA9",
      countryStroke: "#7E978B",
      provinceStroke: "#A7B8AE",
      labelFill: "#2C433B",
      labelStroke: "#FBF6EB",
      localityFill: "#22342E",
    }),
  }),
  Object.freeze({
    id: "kiki-harbor",
    number: 2,
    name: "Kiki's Coastal Harbor",
    filmInspiration: "Kiki's Delivery Service",
    tagline: "Sun-baked terracotta roofs, Adriatic cobalt washes, crimson bakery ribbons & postal-stamp frames.",
    swatches: Object.freeze(["#FDF9F2", "#2C6AA0", "#C84736", "#E09F4B"]),
    tripPalette: Object.freeze(["#C84736", "#2C6AA0", "#5B8E6D", "#D68E35"]),
    themeColor: "#FDF9F2",
    cssHref: "styles/themes/kiki-harbor.css",
    googleFontsHref:
      "https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500&family=Nunito:wght@400;500;600;700;800&family=Playfair+Display:ital,wght@0,600;0,700;1,500&display=swap",
    googleMapsStyles: buildGoogleMapsStyles({
      land: "#FBF4E6",
      natural: "#F7EEDB",
      terrain: "#E9DFC4",
      manMade: "#F4E8D4",
      water: "#8AC0E4",
      waterText: "#1E4B75",
      waterStroke: "#E5F3FC",
      park: "#B8D6B2",
      parkText: "#2F5B42",
      highwayFill: "#E9A986",
      highwayStroke: "#CF815C",
      arterialFill: "#F2C98A",
      arterialStroke: "#DFAF68",
      localFill: "#FFFDF9",
      localStroke: "#E9DEC9",
      transit: "#C9BCA6",
      countryStroke: "#5E85A8",
      provinceStroke: "#9BB5CB",
      labelFill: "#1A2F42",
      labelStroke: "#FDF9F2",
      localityFill: "#162A3C",
    }),
  }),
  Object.freeze({
    id: "spirited-twilight",
    number: 3,
    name: "Spirited Away Bathhouse Twilight",
    filmInspiration: "Spirited Away",
    tagline: "Sumi-indigo dusk watercolor panels, glowing rice-paper ink, vermilion lacquer & lantern-gold halos.",
    swatches: Object.freeze(["#1A2130", "#FBF0D9", "#D94632", "#F2B84B"]),
    tripPalette: Object.freeze(["#E65A45", "#F2B84B", "#5AB3AA", "#B08BE0"]),
    themeColor: "#182030",
    cssHref: "styles/themes/spirited-twilight.css",
    googleFontsHref:
      "https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=Shippori+Mincho:wght@600;700;800&display=swap",
    googleMapsStyles: buildGoogleMapsStyles({
      land: "#222B3E",
      natural: "#1E2738",
      terrain: "#263245",
      manMade: "#263046",
      water: "#131C2E",
      waterText: "#8FB6D9",
      waterStroke: "#0F1624",
      park: "#223A3B",
      parkText: "#86C4B8",
      highwayFill: "#C76347",
      highwayStroke: "#8F3C29",
      arterialFill: "#6A5643",
      arterialStroke: "#4C3E32",
      localFill: "#2E3A54",
      localStroke: "#242E44",
      transit: "#455270",
      countryStroke: "#8E7548",
      provinceStroke: "#4C5873",
      labelFill: "#F2DFBE",
      labelStroke: "#151C2B",
      localityFill: "#FBF0D9",
    }),
  }),
  Object.freeze({
    id: "howl-alpine",
    number: 4,
    name: "Howl's Alpine Meadow",
    filmInspiration: "Howl's Moving Castle",
    tagline: "Luminous cloud-white paper washed in sky periwinkle, wildflower lavender & sunlit buttercup gold.",
    swatches: Object.freeze(["#F9FBFF", "#8EBEEB", "#B39DDB", "#ECC85A"]),
    tripPalette: Object.freeze(["#5A7DC2", "#9A7FD1", "#58A682", "#D9A736"]),
    themeColor: "#F9FBFF",
    cssHref: "styles/themes/howl-alpine.css",
    googleFontsHref:
      "https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,600;0,700;1,500&family=JetBrains+Mono:wght@400;500&family=Quicksand:wght@500;600;700&display=swap",
    googleMapsStyles: buildGoogleMapsStyles({
      land: "#F4F7FD",
      natural: "#EFF5FB",
      terrain: "#E2EFE7",
      manMade: "#EEF1FA",
      water: "#9AC8F2",
      waterText: "#2F588A",
      waterStroke: "#EEF6FF",
      park: "#BCE3C7",
      parkText: "#31694F",
      highwayFill: "#F2D883",
      highwayStroke: "#D8B95C",
      arterialFill: "#E8DCF7",
      arterialStroke: "#CBB8E6",
      localFill: "#FFFFFF",
      localStroke: "#E2E9F5",
      transit: "#C4CEE3",
      countryStroke: "#7E94C4",
      provinceStroke: "#B2C0DF",
      labelFill: "#25324D",
      labelStroke: "#F9FBFF",
      localityFill: "#1E2B45",
    }),
  }),
  Object.freeze({
    id: "ponyo-cove",
    number: 5,
    name: "Ponyo Seafoam Cove",
    filmInspiration: "Ponyo",
    tagline: "Sunlit sand-cream paper, lively seafoam turquoise & cheerful coral-peach gouache stickers.",
    swatches: Object.freeze(["#FFF9EE", "#2B9B96", "#E35D4B", "#F5C451"]),
    tripPalette: Object.freeze(["#E35D4B", "#2B9B96", "#3D8AC7", "#E6A12E"]),
    themeColor: "#FFF9EE",
    cssHref: "styles/themes/ponyo-cove.css",
    googleFontsHref:
      "https://fonts.googleapis.com/css2?family=Fredoka:wght@500;600;700&family=JetBrains+Mono:wght@400;500&family=Nunito:wght@400;600;700;800&display=swap",
    googleMapsStyles: buildGoogleMapsStyles({
      land: "#FFF5DF",
      natural: "#FDF0D2",
      terrain: "#E4ECD0",
      manMade: "#FAECD1",
      water: "#7FD3CE",
      waterText: "#165D5A",
      waterStroke: "#E4F9F7",
      park: "#ACE0B4",
      parkText: "#236245",
      highwayFill: "#F5B869",
      highwayStroke: "#DF9642",
      arterialFill: "#F8D58A",
      arterialStroke: "#E3B962",
      localFill: "#FFFDF6",
      localStroke: "#EFE2C4",
      transit: "#C9C2B0",
      countryStroke: "#488E8B",
      provinceStroke: "#8DBDB9",
      labelFill: "#1B3B40",
      labelStroke: "#FFF9EE",
      localityFill: "#143035",
    }),
  }),
  Object.freeze({
    id: "wind-sketchbook",
    number: 6,
    name: "Wind Rises Aviation Sketchbook",
    filmInspiration: "The Wind Rises",
    tagline: "Vintage drafting vellum, Prussian-blue ink washes, antique brass & double-hairline ruled frames.",
    swatches: Object.freeze(["#F2E7D0", "#34281E", "#2D5175", "#B07C32"]),
    tripPalette: Object.freeze(["#A65038", "#2D5175", "#4D7358", "#B07C32"]),
    themeColor: "#F2E7D0",
    cssHref: "styles/themes/wind-sketchbook.css",
    googleFontsHref:
      "https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500;600&family=Libre+Baskerville:ital,wght@0,400;0,700;1,400&family=Source+Sans+3:wght@400;600;700&display=swap",
    googleMapsStyles: buildGoogleMapsStyles({
      land: "#EFE3C8",
      natural: "#EAE0C3",
      terrain: "#DED6B5",
      manMade: "#E6D8B8",
      water: "#9AB8C9",
      waterText: "#24435E",
      waterStroke: "#E5EEF2",
      park: "#C5CEAE",
      parkText: "#405136",
      highwayFill: "#D4AF72",
      highwayStroke: "#B08949",
      arterialFill: "#DFC391",
      arterialStroke: "#C4A36C",
      localFill: "#FAF3E2",
      localStroke: "#DDD0B2",
      transit: "#B3A48C",
      countryStroke: "#6D5B45",
      provinceStroke: "#9E8D74",
      labelFill: "#34281E",
      labelStroke: "#F5ECD8",
      localityFill: "#2A1F16",
    }),
  }),
  Object.freeze({
    id: "mononoke-forest",
    number: 7,
    name: "Mononoke Ancient Forest",
    filmInspiration: "Princess Mononoke",
    tagline: "Deep cedar-moss canopy headers, warm birch-parchment cards & crimson clay wax seals.",
    swatches: Object.freeze(["#243E32", "#F5EFE2", "#B53B2E", "#4A7C62"]),
    tripPalette: Object.freeze(["#B53B2E", "#2F6E52", "#3E6F84", "#B88430"]),
    themeColor: "#243E32",
    cssHref: "styles/themes/mononoke-forest.css",
    googleFontsHref:
      "https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,500;9..144,700&family=JetBrains+Mono:wght@400;500&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap",
    googleMapsStyles: buildGoogleMapsStyles({
      land: "#EBE7D7",
      natural: "#E2E3CE",
      terrain: "#CBD8BE",
      manMade: "#E5DFCE",
      water: "#8DB4BC",
      waterText: "#234952",
      waterStroke: "#E0ECEF",
      park: "#9BC29E",
      parkText: "#204431",
      highwayFill: "#D9B982",
      highwayStroke: "#BA9458",
      arterialFill: "#E2CC9F",
      arterialStroke: "#C9AE7A",
      localFill: "#F8F4EA",
      localStroke: "#DAD4C2",
      transit: "#A8B0A0",
      countryStroke: "#486958",
      provinceStroke: "#839B8D",
      labelFill: "#192D24",
      labelStroke: "#F5EFE2",
      localityFill: "#14261E",
    }),
  }),
  Object.freeze({
    id: "whisper-dusk",
    number: 8,
    name: "Whisper of the Heart Golden Dusk",
    filmInspiration: "Whisper of the Heart",
    tagline: "Nostalgic golden-hour apricot, honey amber, dusty rose & twilight-violet sunset washes.",
    swatches: Object.freeze(["#FDF5EB", "#DF8649", "#C76D7E", "#6B73A8"]),
    tripPalette: Object.freeze(["#C95D5B", "#DF8649", "#6B73A8", "#8C5E7B"]),
    themeColor: "#FDF5EB",
    cssHref: "styles/themes/whisper-dusk.css",
    googleFontsHref:
      "https://fonts.googleapis.com/css2?family=Fraunces:ital,opsz,wght@0,9..144,500;0,9..144,600;0,9..144,700;1,9..144,400&family=JetBrains+Mono:wght@400;500&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap",
    googleMapsStyles: buildGoogleMapsStyles({
      land: "#FBEEDB",
      natural: "#F8E7D2",
      terrain: "#EDD8C2",
      manMade: "#F4E1CD",
      water: "#A9B5DA",
      waterText: "#3C4675",
      waterStroke: "#EEF0FA",
      park: "#D1D6B0",
      parkText: "#4F5736",
      highwayFill: "#EFA975",
      highwayStroke: "#D4844C",
      arterialFill: "#F2C29B",
      arterialStroke: "#DBA174",
      localFill: "#FFF9F1",
      localStroke: "#ECD9C4",
      transit: "#C9B1B8",
      countryStroke: "#8B6C82",
      provinceStroke: "#B99EAE",
      labelFill: "#332433",
      labelStroke: "#FDF5EB",
      localityFill: "#2B1C2B",
    }),
  }),
  Object.freeze({
    id: "laputa-sky",
    number: 9,
    name: "Laputa Sky Castle",
    filmInspiration: "Castle in the Sky",
    tagline: "Luminous high-altitude cumulus ivory, radiant sky-cerulean washes, moss-stone & antique gold filigree.",
    swatches: Object.freeze(["#F8FAFC", "#4A8AC2", "#5F7F71", "#C69538"]),
    tripPalette: Object.freeze(["#3A7BB5", "#5F7F71", "#C69538", "#7A6999"]),
    themeColor: "#F8FAFC",
    cssHref: "styles/themes/laputa-sky.css",
    googleFontsHref:
      "https://fonts.googleapis.com/css2?family=Cinzel:wght@500;600;700&family=JetBrains+Mono:wght@400;500&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap",
    googleMapsStyles: buildGoogleMapsStyles({
      land: "#F2F5F7",
      natural: "#ECF2F3",
      terrain: "#DCE8E2",
      manMade: "#E8EEF2",
      water: "#8DC2E8",
      waterText: "#215380",
      waterStroke: "#EBF5FC",
      park: "#B8D6C5",
      parkText: "#2F5949",
      highwayFill: "#E5C67E",
      highwayStroke: "#C6A252",
      arterialFill: "#ECE0B8",
      arterialStroke: "#D2C088",
      localFill: "#FFFFFF",
      localStroke: "#DCE4EC",
      transit: "#B3C2CF",
      countryStroke: "#5E7F99",
      provinceStroke: "#9DB2C2",
      labelFill: "#1E3242",
      labelStroke: "#F8FAFC",
      localityFill: "#182938",
    }),
  }),
  Object.freeze({
    id: "arrietty-herbarium",
    number: 10,
    name: "Arrietty Botanical Herbarium",
    filmInspiration: "The Secret World of Arrietty",
    tagline: "Textured oatmeal-linen field journal, pressed-fern olive, chamomile gold & dried-berry specimen frames.",
    swatches: Object.freeze(["#F4EDE0", "#5A7A4C", "#D4A442", "#A65363"]),
    tripPalette: Object.freeze(["#9E4A5A", "#5A7A4C", "#C49334", "#4F7577"]),
    themeColor: "#F4EDE0",
    cssHref: "styles/themes/arrietty-herbarium.css",
    googleFontsHref:
      "https://fonts.googleapis.com/css2?family=EB+Garamond:ital,wght@0,500;0,600;0,700;1,500&family=JetBrains+Mono:wght@400;500&family=Nunito:wght@400;600;700;800&display=swap",
    googleMapsStyles: buildGoogleMapsStyles({
      land: "#EFE7D6",
      natural: "#EAE3CE",
      terrain: "#D9DFC0",
      manMade: "#E8DFCB",
      water: "#A5C7C4",
      waterText: "#2E5A58",
      waterStroke: "#E8F2F0",
      park: "#B8CFA3",
      parkText: "#36542B",
      highwayFill: "#DFBD74",
      highwayStroke: "#C29B4D",
      arterialFill: "#E8D098",
      arterialStroke: "#CFB272",
      localFill: "#FAF5EA",
      localStroke: "#E1D7C2",
      transit: "#BEB5A2",
      countryStroke: "#738262",
      provinceStroke: "#A4AE95",
      labelFill: "#2C3526",
      labelStroke: "#F4EDE0",
      localityFill: "#232B1E",
    }),
  }),
]);

const THEME_BY_ID = new Map(THEMES.map((theme) => [theme.id, theme]));

function normalizeThemeId(rawId) {
  const cleaned = String(rawId ?? "").trim().toLowerCase();
  if (!cleaned) return "";
  if (THEME_BY_ID.has(cleaned)) return cleaned;
  // Also tolerate numeric-prefixed slugs (e.g. "03-spirited-twilight")
  const stripped = cleaned.replace(/^\d{1,2}-/, "");
  return THEME_BY_ID.has(stripped) ? stripped : "";
}

export function getThemeById(id) {
  const resolved = normalizeThemeId(id);
  return THEME_BY_ID.get(resolved) || THEME_BY_ID.get(DEFAULT_THEME_ID);
}

export function getStoredThemeId() {
  try {
    if (typeof window === "undefined" || !window.localStorage) {
      return "";
    }
    return normalizeThemeId(window.localStorage.getItem(STORAGE_KEY));
  } catch {
    return "";
  }
}

export function setStoredThemeId(id) {
  const normalized = normalizeThemeId(id);
  try {
    if (typeof window === "undefined" || !window.localStorage) {
      return normalized;
    }
    if (normalized) {
      window.localStorage.setItem(STORAGE_KEY, normalized);
    } else {
      window.localStorage.removeItem(STORAGE_KEY);
    }
  } catch {
    // Ignore storage quota or private-mode errors gracefully.
  }
  return normalized;
}

export function getEffectiveThemeId() {
  try {
    if (typeof window !== "undefined" && window.location) {
      const fromQuery = normalizeThemeId(new URLSearchParams(window.location.search).get("theme"));
      if (fromQuery) return fromQuery;
    }
  } catch {
    // Ignore malformed query string errors.
  }

  const fromStorage = getStoredThemeId();
  if (fromStorage) return fromStorage;

  return DEFAULT_THEME_ID;
}

function syncStylesheetLink(linkId, href) {
  if (typeof document === "undefined" || !document.head) return;
  let link = document.getElementById(linkId);
  if (!href) {
    if (link) link.remove();
    return;
  }
  if (!link) {
    link = document.createElement("link");
    link.id = linkId;
    link.rel = "stylesheet";
    document.head.appendChild(link);
  }
  if (link.getAttribute("href") !== href) {
    link.setAttribute("href", href);
  }
}

export function applyTheme(themeId) {
  const theme = getThemeById(themeId);
  if (typeof document !== "undefined") {
    if (document.documentElement) {
      document.documentElement.dataset.theme = theme.id;
    }
    const metaThemeColor = document.querySelector('meta[name="theme-color"]');
    if (metaThemeColor && theme.themeColor) {
      metaThemeColor.setAttribute("content", theme.themeColor);
    }
    syncStylesheetLink(THEME_FONTS_LINK_ID, theme.googleFontsHref);
    syncStylesheetLink(THEME_CSS_LINK_ID, theme.cssHref);
  }
  return theme;
}
