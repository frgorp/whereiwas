/**
 * Where I Was — Lazily loaded opt-in Demo Content Mode dataset.
 *
 * Imported dynamically ONLY when the user clicks "Preview Sample Content" in
 * Settings or loads the page with `?demo=1`, keeping default production page
 * loads completely clean (`data/pins.json` empty, zero demo bytes fetched).
 *
 * All travel illustrations are self-contained 600×400 Studio Ghibli–inspired
 * watercolor SVG postcards (zero external image dependencies, zero PII).
 */

import { normalizeDataset } from "./data.js";

function svgToDataUri(svgMarkup) {
  const compact = svgMarkup.replace(/>\s+</g, "><").replace(/\s{2,}/g, " ").trim();
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(compact)}`;
}

/**
 * Shared soft paper-wash overlay giving each 600×400 postcard a warm
 * hand-painted gouache borderless print feel.
 */
function buildPostcard(idPrefix, bodyMarkup) {
  return svgToDataUri(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 400" width="600" height="400">
      <defs>
        <radialGradient id="${idPrefix}-vignette" cx="50%" cy="48%" r="65%">
          <stop offset="68%" stop-color="#fff8ea" stop-opacity="0"/>
          <stop offset="100%" stop-color="#2b261e" stop-opacity="0.16"/>
        </radialGradient>
        <linearGradient id="${idPrefix}-sunwash" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#fff5da" stop-opacity="0.16"/>
          <stop offset="100%" stop-color="#d89f5c" stop-opacity="0.06"/>
        </linearGradient>
      </defs>
      ${bodyMarkup}
      <rect width="600" height="400" fill="url(#${idPrefix}-sunwash)"/>
      <rect width="600" height="400" fill="url(#${idPrefix}-vignette)"/>
    </svg>
  `);
}

const POSTCARDS = {
  kyotoBamboo: buildPostcard(
    "kyoto",
    `
      <defs>
        <linearGradient id="ky-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#d9edd0"/>
          <stop offset="48%" stop-color="#f5ecc4"/>
          <stop offset="100%" stop-color="#a8c99a"/>
        </linearGradient>
        <radialGradient id="ky-glow" cx="50%" cy="32%" r="44%">
          <stop offset="0%" stop-color="#fffbe0" stop-opacity="0.95"/>
          <stop offset="60%" stop-color="#e5f0be" stop-opacity="0.45"/>
          <stop offset="100%" stop-color="#7ba376" stop-opacity="0"/>
        </radialGradient>
        <linearGradient id="ky-path" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#dfd0ad"/>
          <stop offset="100%" stop-color="#a79573"/>
        </linearGradient>
      </defs>
      <rect width="600" height="400" fill="url(#ky-sky)"/>
      <rect width="600" height="400" fill="url(#ky-glow)"/>
      <!-- Distant misty bamboo stalks -->
      <g stroke="#7ca679" stroke-width="5" opacity="0.45">
        <line x1="175" y1="0" x2="185" y2="340"/><line x1="210" y1="0" x2="218" y2="320"/>
        <line x1="248" y1="0" x2="254" y2="300"/><line x1="352" y1="0" x2="346" y2="300"/>
        <line x1="388" y1="0" x2="380" y2="320"/><line x1="425" y1="0" x2="415" y2="340"/>
      </g>
      <!-- Distant vermilion shrine roof peeking through the mist -->
      <g opacity="0.72">
        <path d="M262 212 Q300 198 338 212 L328 220 L272 220 Z" fill="#c85c41"/>
        <rect x="282" y="220" width="36" height="24" fill="#e9dec3"/>
        <path d="M254 242 Q300 228 346 242 L334 250 L266 250 Z" fill="#ba4f36"/>
      </g>
      <!-- Sunlit gravel path -->
      <polygon points="274,254 326,254 435,400 165,400" fill="url(#ky-path)"/>
      <!-- Woven bamboo fences lining the path -->
      <polygon points="0,285 268,255 262,282 0,342" fill="#8e744c"/>
      <polygon points="600,285 332,255 338,282 600,342" fill="#876d47"/>
      <path d="M0 305 L266 266 M0 326 L263 274 M600 305 L334 266 M600 326 L337 274" stroke="#634f31" stroke-width="2" opacity="0.55"/>
      <!-- Midground & foreground emerald bamboo grove -->
      <g stroke="#44734d" stroke-width="11" stroke-linecap="round">
        <line x1="32" y1="0" x2="44" y2="365"/><line x1="78" y1="0" x2="90" y2="345"/>
        <line x1="126" y1="0" x2="142" y2="325"/><line x1="472" y1="0" x2="458" y2="325"/>
        <line x1="520" y1="0" x2="508" y2="345"/><line x1="566" y1="0" x2="554" y2="365"/>
      </g>
      <g stroke="#649967" stroke-width="7" stroke-linecap="round">
        <line x1="56" y1="0" x2="66" y2="352"/><line x1="104" y1="0" x2="116" y2="332"/>
        <line x1="154" y1="0" x2="168" y2="310"/><line x1="444" y1="0" x2="432" y2="310"/>
        <line x1="494" y1="0" x2="484" y2="332"/><line x1="544" y1="0" x2="534" y2="352"/>
      </g>
      <!-- Bamboo node rings -->
      <g stroke="#c6dfb3" stroke-width="2" opacity="0.7">
        <line x1="28" y1="90" x2="42" y2="90"/><line x1="74" y1="140" x2="88" y2="140"/>
        <line x1="126" y1="185" x2="140" y2="185"/><line x1="460" y1="165" x2="474" y2="165"/>
        <line x1="510" y1="115" x2="524" y2="115"/><line x1="556" y1="190" x2="570" y2="190"/>
      </g>
      <!-- Canopy foliage watercolor dabs -->
      <g fill="#538659" opacity="0.58">
        <ellipse cx="95" cy="30" rx="110" ry="38"/><ellipse cx="505" cy="28" rx="115" ry="40"/>
        <ellipse cx="195" cy="14" rx="85" ry="26"/><ellipse cx="405" cy="14" rx="85" ry="26"/>
      </g>
      <!-- Warm sunlit dust motes -->
      <g fill="#fffbe0" opacity="0.78">
        <circle cx="298" cy="145" r="3"/><circle cx="318" cy="176" r="2.2"/><circle cx="275" cy="168" r="2.5"/>
        <circle cx="305" cy="296" r="2.2"/><circle cx="264" cy="222" r="2"/>
      </g>
    `
  ),

  fujiPagoda: buildPostcard(
    "fuji",
    `
      <defs>
        <linearGradient id="fj-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#8bbad9"/>
          <stop offset="52%" stop-color="#f2d5b8"/>
          <stop offset="100%" stop-color="#f7c4a5"/>
        </linearGradient>
        <linearGradient id="fj-mtn" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#5d7ea6"/>
          <stop offset="100%" stop-color="#3a5273"/>
        </linearGradient>
      </defs>
      <rect width="600" height="400" fill="url(#fj-sky)"/>
      <!-- Soft Ghibli cumulus clouds -->
      <g fill="#fff8ee" opacity="0.88">
        <ellipse cx="120" cy="96" rx="68" ry="24"/><ellipse cx="166" cy="92" rx="48" ry="20"/>
        <ellipse cx="465" cy="78" rx="64" ry="22"/><ellipse cx="515" cy="84" rx="45" ry="18"/>
      </g>
      <!-- Mount Fuji silhouette & fresh snowcap -->
      <path d="M18 320 Q168 232 232 142 L286 142 Q352 234 504 320 Z" fill="url(#fj-mtn)"/>
      <path d="M232 142 L286 142 L318 190 Q296 182 282 198 Q265 180 248 196 Q230 184 202 192 Z" fill="#fffaf2"/>
      <!-- Mist valley & distant town hills -->
      <path d="M0 300 Q150 278 300 296 T600 288 L600 400 L0 400 Z" fill="#6f8776" opacity="0.65"/>
      <path d="M0 332 Q180 308 360 328 T600 318 L600 400 L0 400 Z" fill="#3a5547"/>
      <!-- Five-story vermilion Chureito Pagoda -->
      <g transform="translate(362, 66)">
        <rect x="74" y="0" width="4" height="36" fill="#3a2f2a"/>
        <path d="M36 48 Q76 34 116 48 L106 58 L46 58 Z" fill="#2d3b42"/>
        <rect x="52" y="58" width="48" height="24" fill="#c94f3a"/>
        <path d="M28 84 Q76 70 124 84 L112 95 L40 95 Z" fill="#2d3b42"/>
        <rect x="46" y="95" width="60" height="26" fill="#c94f3a"/>
        <path d="M20 123 Q76 108 132 123 L118 135 L34 135 Z" fill="#2d3b42"/>
        <rect x="42" y="135" width="68" height="28" fill="#c94f3a"/>
        <path d="M12 165 Q76 148 140 165 L125 178 L27 178 Z" fill="#2d3b42"/>
        <rect x="38" y="178" width="76" height="32" fill="#b8422f"/>
        <path d="M2 212 Q76 194 150 212 L134 226 L18 226 Z" fill="#26333a"/>
        <rect x="32" y="226" width="88" height="62" fill="#9c3828"/>
        <rect x="64" y="246" width="24" height="34" fill="#f5e6c8" opacity="0.85"/>
      </g>
      <!-- Foreground sakura / autumn maple blossoms -->
      <g fill="#f4b6bc" opacity="0.92">
        <circle cx="48" cy="340" r="36"/><circle cx="96" cy="356" r="42"/><circle cx="156" cy="376" r="38"/>
        <circle cx="28" cy="296" r="28"/><circle cx="128" cy="322" r="26"/>
      </g>
      <g fill="#fad4d7" opacity="0.88">
        <circle cx="72" cy="332" r="22"/><circle cx="118" cy="352" r="24"/><circle cx="168" cy="364" r="20"/>
      </g>
      <!-- Drifting blossom petals -->
      <g fill="#ffe8eb" opacity="0.9">
        <ellipse cx="218" cy="242" rx="4" ry="2.2" transform="rotate(-24 218 242)"/>
        <ellipse cx="268" cy="280" rx="3.5" ry="2" transform="rotate(18 268 280)"/>
        <ellipse cx="322" cy="212" rx="4" ry="2" transform="rotate(-14 322 212)"/>
      </g>
    `
  ),

  dolomitesBraies: buildPostcard(
    "braies",
    `
      <defs>
        <linearGradient id="db-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#87b8d8"/>
          <stop offset="65%" stop-color="#e9e4cf"/>
          <stop offset="100%" stop-color="#f7dfb8"/>
        </linearGradient>
        <linearGradient id="db-water" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#5da8a2"/>
          <stop offset="55%" stop-color="#3c8384"/>
          <stop offset="100%" stop-color="#295d62"/>
        </linearGradient>
      </defs>
      <rect width="600" height="400" fill="url(#db-sky)"/>
      <!-- Jagged limestone Dolomites catching morning alpenglow -->
      <polygon points="0,230 90,118 158,158 248,66 322,126 392,76 472,148 552,102 600,148 600,240 0,240" fill="#a8b4be"/>
      <polygon points="248,66 286,158 322,126 392,76 424,162 472,148 392,188 212,188" fill="#ebd3b5" opacity="0.72"/>
      <polygon points="90,118 118,162 158,158 124,205 42,205" fill="#7d8f9d" opacity="0.65"/>
      <!-- Alpine pine slopes flanking the basin -->
      <path d="M0 194 L168 238 L0 250 Z" fill="#3a634b"/>
      <path d="M600 182 L418 236 L600 248 Z" fill="#325943"/>
      <!-- Emerald mirror lake -->
      <rect x="0" y="232" width="600" height="168" fill="url(#db-water)"/>
      <!-- Mountain reflection on calm water -->
      <polygon points="90,340 160,300 248,378 324,322 392,368 470,302 520,232 100,232" fill="#d8e3da" opacity="0.28"/>
      <!-- Timber alpine boathouse on stilts -->
      <g transform="translate(366, 178)">
        <g stroke="#4b3526" stroke-width="4">
          <line x1="18" y1="68" x2="18" y2="104"/><line x1="58" y1="68" x2="58" y2="104"/>
          <line x1="108" y1="68" x2="108" y2="104"/><line x1="154" y1="68" x2="154" y2="104"/>
        </g>
        <rect x="10" y="64" width="156" height="8" fill="#8b6948"/>
        <rect x="34" y="24" width="118" height="42" fill="#6f4f37"/>
        <polygon points="22,26 94,0 164,26" fill="#4f3929"/>
        <rect x="54" y="36" width="18" height="16" fill="#f7dca3"/>
        <rect x="92" y="36" width="18" height="16" fill="#f7dca3"/>
      </g>
      <!-- Wooden rowboats moored in emerald water -->
      <g fill="#b86b42" stroke="#5c3621" stroke-width="1.5">
        <path d="M126 308 Q162 322 198 308 L188 318 Q162 326 136 318 Z"/>
        <path d="M214 316 Q254 332 294 316 L284 328 Q254 336 224 328 Z"/>
      </g>
      <!-- Water shimmer ripples -->
      <g stroke="#d5f0ea" stroke-width="1.8" opacity="0.45" stroke-linecap="round">
        <line x1="48" y1="274" x2="128" y2="274"/><line x1="252" y1="286" x2="342" y2="286"/>
        <line x1="92" y1="352" x2="218" y2="352"/><line x1="398" y1="344" x2="532" y2="344"/>
      </g>
    `
  ),

  amalfiPositano: buildPostcard(
    "amalfi",
    `
      <defs>
        <linearGradient id="am-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#69a9d6"/>
          <stop offset="56%" stop-color="#c9e2ed"/>
          <stop offset="100%" stop-color="#f7d6a8"/>
        </linearGradient>
        <linearGradient id="am-sea" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#3586b5"/>
          <stop offset="100%" stop-color="#1f5c87"/>
        </linearGradient>
      </defs>
      <rect width="600" height="400" fill="url(#am-sky)"/>
      <!-- Sunlit Mediterranean horizon & sea -->
      <rect x="0" y="236" width="600" height="164" fill="url(#am-sea)"/>
      <!-- Distant Capri headland -->
      <path d="M368 238 Q422 206 488 214 Q538 220 572 238 Z" fill="#6b96b5" opacity="0.72"/>
      <!-- Dramatic green coastal cliffside -->
      <path d="M0 78 Q128 96 226 164 Q298 212 362 292 L318 400 L0 400 Z" fill="#527b56"/>
      <path d="M0 116 Q116 140 206 208 Q266 254 316 332 L272 400 L0 400 Z" fill="#6b8f5c" opacity="0.7"/>
      <!-- Stacked pastel Positano cliff villas -->
      <g stroke="#8e6c54" stroke-width="1">
        <rect x="26" y="138" width="54" height="44" fill="#f7e7cc"/>
        <polygon points="22,138 53,122 84,138" fill="#c95b42"/>
        <rect x="86" y="156" width="58" height="48" fill="#f2bfa0"/>
        <polygon points="82,156 115,140 148,156" fill="#d46a4c"/>
        <rect x="148" y="182" width="56" height="46" fill="#fae1a8"/>
        <polygon points="144,182 176,167 208,182" fill="#c7573d"/>
        <rect x="52" y="198" width="64" height="54" fill="#f9efe0"/>
        <polygon points="48,198 84,182 120,198" fill="#be523a"/>
        <rect x="122" y="218" width="68" height="56" fill="#f3c6a8"/>
        <polygon points="118,218 156,200 194,218" fill="#d46a4c"/>
        <rect x="196" y="236" width="58" height="50" fill="#fcebc7"/>
        <polygon points="192,236 225,220 258,236" fill="#c7583e"/>
      </g>
      <!-- Majolica church dome -->
      <ellipse cx="222" cy="272" rx="22" ry="18" fill="#d9a338"/>
      <rect x="200" y="272" width="44" height="32" fill="#fbf3e2"/>
      <!-- Tiny white sailboats in the cobalt bay -->
      <g fill="#fffdf8">
        <polygon points="412,286 420,262 426,286"/><rect x="408" y="287" width="22" height="4" rx="2"/>
        <polygon points="496,314 503,294 508,314"/><rect x="492" y="315" width="20" height="4" rx="2"/>
      </g>
      <!-- Foreground vibrant magenta bougainvillea terrace frame -->
      <g fill="#c9466d" opacity="0.92">
        <circle cx="24" cy="378" r="34"/><circle cx="72" cy="388" r="38"/><circle cx="122" cy="396" r="32"/>
        <circle cx="566" cy="46" r="38"/><circle cx="524" cy="22" r="30"/>
      </g>
      <g fill="#e36d91" opacity="0.88">
        <circle cx="48" cy="368" r="18"/><circle cx="96" cy="382" r="18"/><circle cx="552" cy="42" r="18"/>
      </g>
      <!-- Sea sparkles -->
      <g stroke="#d8f2fc" stroke-width="1.6" opacity="0.55" stroke-linecap="round">
        <line x1="362" y1="264" x2="432" y2="264"/><line x1="452" y1="336" x2="544" y2="336"/>
      </g>
    `
  ),

  icelandKirkjufell: buildPostcard(
    "iceland",
    `
      <defs>
        <linearGradient id="ic-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#3c627a"/>
          <stop offset="48%" stop-color="#d89452"/>
          <stop offset="100%" stop-color="#f7cf7c"/>
        </linearGradient>
        <linearGradient id="ic-mtn" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#d68b3e"/>
          <stop offset="55%" stop-color="#5a5e44"/>
          <stop offset="100%" stop-color="#2c3a34"/>
        </linearGradient>
        <linearGradient id="ic-pool" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#6c8c94"/>
          <stop offset="100%" stop-color="#2d474f"/>
        </linearGradient>
      </defs>
      <rect width="600" height="400" fill="url(#ic-sky)"/>
      <!-- Low golden sub-arctic sun glow -->
      <circle cx="436" cy="184" r="56" fill="#fff2c2" opacity="0.48"/>
      <circle cx="436" cy="184" r="24" fill="#fff8de" opacity="0.88"/>
      <!-- Iconic arrowhead Kirkjufell mountain -->
      <path d="M22 246 Q142 184 218 68 Q232 52 246 68 Q310 156 416 238 L22 246 Z" fill="url(#ic-mtn)"/>
      <!-- Sedimentary rock strata highlights -->
      <g stroke="#f0b664" stroke-width="2" opacity="0.42">
        <path d="M172 132 L286 132"/><path d="M138 164 L322 164"/><path d="M96 198 L362 198"/>
      </g>
      <!-- Mossy basalt highlands & cliff ledge -->
      <path d="M0 232 Q210 218 420 236 L600 218 L600 326 L0 326 Z" fill="#4f6c47"/>
      <path d="M298 228 L600 214 L600 340 L276 340 Z" fill="#3b4d38"/>
      <!-- Glacial pool -->
      <path d="M0 308 Q200 294 388 312 L600 304 L600 400 L0 400 Z" fill="url(#ic-pool)"/>
      <!-- Twin Kirkjufellsfoss misty waterfalls -->
      <path d="M356 236 Q348 286 334 342 L378 342 Q382 288 386 236 Z" fill="#eef6f8" opacity="0.9"/>
      <path d="M482 228 Q476 284 462 346 L508 346 Q512 286 516 228 Z" fill="#eef6f8" opacity="0.88"/>
      <!-- Waterfall spray mist -->
      <g fill="#f5fafb" opacity="0.58">
        <ellipse cx="354" cy="346" rx="44" ry="14"/><ellipse cx="486" cy="350" rx="48" ry="15"/>
      </g>
      <!-- Foreground mossy river stones -->
      <g fill="#3a4c3b">
        <ellipse cx="78" cy="364" rx="54" ry="22"/><ellipse cx="164" cy="382" rx="44" ry="18"/>
        <ellipse cx="556" cy="378" rx="52" ry="22"/>
      </g>
    `
  ),

  patagoniaPaine: buildPostcard(
    "patagonia",
    `
      <defs>
        <linearGradient id="pt-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#607ea8"/>
          <stop offset="44%" stop-color="#e5977c"/>
          <stop offset="100%" stop-color="#f7cf92"/>
        </linearGradient>
        <linearGradient id="pt-lake" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#4e9cb0"/>
          <stop offset="100%" stop-color="#2c6f85"/>
        </linearGradient>
      </defs>
      <rect width="600" height="400" fill="url(#pt-sky)"/>
      <!-- Swept Patagonian lenticular clouds -->
      <g fill="#ffdfc2" opacity="0.72">
        <ellipse cx="220" cy="72" rx="135" ry="18" transform="rotate(-6 220 72)"/>
        <ellipse cx="442" cy="86" rx="115" ry="16" transform="rotate(5 442 86)"/>
      </g>
      <!-- Cuernos del Paine dramatic granite horns -->
      <polygon points="18,226 88,128 148,158 202,116 254,196 318,98 358,122 388,82 426,144 474,104 548,188 600,224 600,238 0,238" fill="#526278"/>
      <!-- Dark slate horn caps & glowing sunlit faces -->
      <polygon points="318,98 340,126 358,122 336,154 294,154" fill="#2c3544"/>
      <polygon points="388,82 414,132 426,144 378,162 362,126" fill="#283140"/>
      <polygon points="88,128 118,176 148,158 122,208 62,208" fill="#f3c5a2" opacity="0.65"/>
      <polygon points="388,82 426,144 468,184 398,196" fill="#f5b88c" opacity="0.58"/>
      <!-- Turquoise Lago Pehoe -->
      <rect x="0" y="228" width="600" height="172" fill="url(#pt-lake)"/>
      <!-- Golden steppe meadow shore -->
      <path d="M0 308 Q168 272 342 304 Q482 328 600 286 L600 400 L0 400 Z" fill="#6b7e48"/>
      <path d="M0 344 Q190 318 395 344 L600 326 L600 400 L0 400 Z" fill="#4f6336"/>
      <!-- Wooden Patagonian boardwalk curving toward the view -->
      <polygon points="388,314 446,314 396,400 258,400" fill="#c7b293"/>
      <g stroke="#8a7456" stroke-width="2.2" opacity="0.7">
        <line x1="378" y1="326" x2="438" y2="326"/><line x1="358" y1="342" x2="428" y2="342"/>
        <line x1="334" y1="360" x2="416" y2="360"/><line x1="302" y1="380" x2="404" y2="380"/>
      </g>
    `
  ),

  patagoniaGlacier: buildPostcard(
    "glacier",
    `
      <defs>
        <linearGradient id="gl-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#6fa2c7"/>
          <stop offset="65%" stop-color="#d8ecf5"/>
          <stop offset="100%" stop-color="#eef7fa"/>
        </linearGradient>
        <linearGradient id="gl-ice" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#f4fbff"/>
          <stop offset="55%" stop-color="#9ad4eb"/>
          <stop offset="100%" stop-color="#4e9bc2"/>
        </linearGradient>
        <linearGradient id="gl-water" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#437d99"/>
          <stop offset="100%" stop-color="#214c63"/>
        </linearGradient>
      </defs>
      <rect width="600" height="400" fill="url(#gl-sky)"/>
      <!-- Misty fjord cliffs -->
      <polygon points="0,84 142,158 198,236 0,236" fill="#4f6473"/>
      <polygon points="600,72 442,152 382,236 600,236" fill="#425866"/>
      <!-- Towering sculpted wall of Glacier Grey -->
      <path d="M124 236 L146 154 L204 166 L248 134 L314 148 L366 126 L426 158 L468 144 L484 236 Z" fill="url(#gl-ice)"/>
      <g fill="#5ea8cc" opacity="0.48">
        <polygon points="204,166 232,236 258,236 248,134"/>
        <polygon points="342,138 366,236 396,236 366,126"/>
      </g>
      <!-- Deep glacial fjord water -->
      <rect x="0" y="234" width="600" height="166" fill="url(#gl-water)"/>
      <!-- Sculpted drifting turquoise icebergs -->
      <polygon points="64,316 96,274 148,284 168,318" fill="#d9f4ff"/>
      <polygon points="118,280 148,284 168,318 128,318" fill="#7dc6e3"/>
      <polygon points="418,326 456,282 522,296 544,328" fill="#e6f7ff"/>
      <polygon points="484,288 522,296 544,328 492,328" fill="#74bede"/>
      <!-- Tiny explorer coral kayak & paddle -->
      <path d="M254 344 Q298 358 342 344 Q298 334 254 344 Z" fill="#d95d43"/>
      <circle cx="298" cy="336" r="5" fill="#22342e"/>
      <line x1="274" y1="348" x2="322" y2="332" stroke="#f5dfa8" stroke-width="2.5" stroke-linecap="round"/>
      <!-- Water shimmer -->
      <g stroke="#bfe8f7" stroke-width="1.6" opacity="0.42" stroke-linecap="round">
        <line x1="56" y1="324" x2="178" y2="324"/><line x1="408" y1="336" x2="554" y2="336"/>
      </g>
    `
  ),

  bigSurBixby: buildPostcard(
    "bigsur",
    `
      <defs>
        <linearGradient id="bs-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#6b93b8"/>
          <stop offset="52%" stop-color="#f2ba85"/>
          <stop offset="100%" stop-color="#fae0a8"/>
        </linearGradient>
        <linearGradient id="bs-sea" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#457d9c"/>
          <stop offset="100%" stop-color="#224c66"/>
        </linearGradient>
      </defs>
      <rect width="600" height="400" fill="url(#bs-sky)"/>
      <!-- Setting Pacific sun & reflection -->
      <circle cx="496" cy="176" r="32" fill="#fff4cf" opacity="0.88"/>
      <rect x="0" y="218" width="600" height="182" fill="url(#bs-sea)"/>
      <ellipse cx="496" cy="256" rx="68" ry="18" fill="#fbd89c" opacity="0.34"/>
      <!-- Golden coastal headlands -->
      <path d="M0 132 Q122 146 214 218 L242 296 L0 368 Z" fill="#8e6c45"/>
      <path d="M276 226 Q356 176 456 216 L396 318 L256 292 Z" fill="#735b3d"/>
      <!-- Sandy cove & Pacific whitewater surf -->
      <path d="M226 286 Q324 278 414 328 L352 400 L158 400 Z" fill="#e8cfa0"/>
      <path d="M352 400 Q402 328 456 308" fill="none" stroke="#fff9ee" stroke-width="6" opacity="0.82"/>
      <!-- Iconic concrete arch of Bixby Creek Bridge -->
      <rect x="0" y="182" width="388" height="12" fill="#f7eedb"/>
      <path d="M98 292 Q212 152 324 278" fill="none" stroke="#f7eedb" stroke-width="11"/>
      <g stroke="#e3d5ba" stroke-width="4">
        <line x1="68" y1="192" x2="68" y2="286"/><line x1="118" y1="192" x2="118" y2="262"/>
        <line x1="164" y1="192" x2="164" y2="220"/><line x1="258" y1="192" x2="258" y2="218"/>
        <line x1="306" y1="192" x2="306" y2="256"/><line x1="348" y1="192" x2="348" y2="274"/>
      </g>
      <!-- Foreground coastal cypress & cliff grass -->
      <path d="M0 248 Q112 288 188 400 L0 400 Z" fill="#4f5f37"/>
      <path d="M0 296 Q82 328 134 400 L0 400 Z" fill="#3a4a2a"/>
    `
  ),

  banffMoraine: buildPostcard(
    "banff",
    `
      <defs>
        <linearGradient id="bn-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#6fa5cf"/>
          <stop offset="68%" stop-color="#cbe4f2"/>
          <stop offset="100%" stop-color="#f7ebd2"/>
        </linearGradient>
        <linearGradient id="bn-lake" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#2ea8b0"/>
          <stop offset="55%" stop-color="#1d8594"/>
          <stop offset="100%" stop-color="#146373"/>
        </linearGradient>
      </defs>
      <rect width="600" height="400" fill="url(#bn-sky)"/>
      <!-- Cumulus alpine clouds -->
      <g fill="#ffffff" opacity="0.82">
        <ellipse cx="148" cy="64" rx="74" ry="20"/><ellipse cx="446" cy="54" rx="66" ry="18"/>
      </g>
      <!-- Valley of the Ten Peaks snow-dusted wall -->
      <polygon points="0,230 62,118 118,154 176,84 234,142 292,74 352,136 414,82 478,144 536,102 600,168 600,240 0,240" fill="#6f8091"/>
      <!-- Glacial snowfields in the couloirs -->
      <g fill="#f5f9fc" opacity="0.86">
        <polygon points="176,84 196,138 158,146"/><polygon points="292,74 316,136 270,144"/>
        <polygon points="414,82 438,140 392,146"/><polygon points="536,102 558,156 516,162"/>
      </g>
      <!-- Dense spruce treeline -->
      <path d="M0 218 Q180 202 360 218 T600 206 L600 256 L0 256 Z" fill="#294e3f"/>
      <!-- Vivid glacial-turquoise Moraine Lake -->
      <rect x="0" y="242" width="600" height="158" fill="url(#bn-lake)"/>
      <!-- Subtle peak reflection -->
      <polygon points="118,242 176,340 234,274 292,356 352,276 414,344 478,242" fill="#9ee5e8" opacity="0.26"/>
      <!-- Foreground spruce silhouettes & driftwood logs -->
      <polygon points="22,400 54,264 86,400" fill="#1d3b2f"/>
      <polygon points="528,400 562,274 596,400" fill="#1d3b2f"/>
      <g stroke="#b89d79" stroke-width="5" stroke-linecap="round">
        <line x1="122" y1="364" x2="218" y2="380"/><line x1="164" y1="378" x2="254" y2="368"/>
      </g>
      <!-- Tiny sunlit ochre canoe -->
      <path d="M352 318 Q384 328 416 318 Q384 310 352 318 Z" fill="#e5a63e"/>
    `
  ),
};

const RAW_DEMO_DATASET = {
  version: 1,
  updatedAt: "2026-12-29",
  trips: [
    {
      id: "japan-autumn-2025",
      name: "Japan Autumn Trail",
      color: "#D46A4C",
    },
    {
      id: "italian-horizons-2025",
      name: "Dolomites & Amalfi",
      color: "#588E68",
    },
    {
      id: "nordic-patagonia-2026",
      name: "Iceland & Patagonia",
      color: "#4B8FB2",
    },
    {
      id: "pacific-coast-2026",
      name: "Pacific Coast & Rockies",
      color: "#D4953B",
    },
  ],
  pins: [
    {
      id: "kyoto-arashiyama",
      title: "Arashiyama Bamboo Dawn",
      location: "Kyoto, Japan",
      lat: 35.0168,
      lng: 135.6713,
      date: "2025-11-08",
      tripId: "japan-autumn-2025",
      author: "Maya",
      notes:
        "Caught the first San-in Line train out of Kyoto Station before sunrise. With the mist still hanging between the towering stalks, you could hear every breeze rattling the bamboo canopy before the morning crowds arrived.",
      thumbnail: POSTCARDS.kyotoBamboo,
      photos: [
        {
          url: POSTCARDS.kyotoBamboo,
          caption: "Morning light pouring down the Arashiyama bamboo grove just past Tenryu-ji's north gate.",
        },
      ],
      albums: [
        {
          title: "Kyoto & Uji — Full RAW Selects (184 photos)",
          url: "https://photos.google.com/share/sample-kyoto-autumn-2025",
          provider: "google-photos",
          accessNote:
            "Shared with our 4-person travel circle on Google Photos — sign in with an invited Google account to view full-resolution albums.",
        },
      ],
      videos: [],
    },
    {
      id: "fuji-chureito",
      title: "Chureito Pagoda & First Snow on Fuji",
      location: "Fujiyoshida, Yamanashi, Japan",
      lat: 35.5011,
      lng: 138.8014,
      date: "2025-11-12",
      tripId: "japan-autumn-2025",
      author: "Alex",
      notes:
        "Climbed all 398 stone steps to Arakurayama Sengen Park with hot canned coffee from the station vending machine. The cloud deck parted for barely twenty minutes, framing Fuji's fresh snowcap behind the five-story pagoda.",
      thumbnail: POSTCARDS.fujiPagoda,
      photos: [
        {
          url: POSTCARDS.fujiPagoda,
          caption: "Clear autumn visibility over Fujiyoshida with the vermilion eaves of Chureito Pagoda in the foreground.",
        },
      ],
      albums: [
        {
          title: "Five Lakes & Hakone Daybook",
          url: "https://photos.google.com/share/sample-fuji-five-lakes",
          provider: "google-photos",
          accessNote: "Shared Google Photos album — access controlled by our group invite.",
        },
      ],
      videos: [
        {
          title: "Japan Autumn Highlights — 4K Scenic Reel",
          url: "https://www.youtube.com/watch?v=htjeboGn8zg",
          videoId: "htjeboGn8zg",
          visibility: "unlisted",
          thumbnail: "",
          accessNote: "Unlisted YouTube video — plays inline right here for anyone with the atlas link.",
        },
      ],
    },
    {
      id: "tokyo-golden-gai",
      title: "Late-Night Ramen & Lantern Alleys",
      location: "Shinjuku, Tokyo, Japan",
      lat: 35.694,
      lng: 139.7047,
      date: "2025-11-15",
      tripId: "japan-autumn-2025",
      author: "Sam",
      notes:
        "Ducking out of a cold November drizzle into a six-seat yuzu-shio ramen counter and trading stories until the last Yamanote train. All portraits and candid clips from this evening stay gated behind our private Google Photos and YouTube invites.",
      thumbnail: "",
      photos: [],
      albums: [
        {
          title: "Tokyo Night Walk & Izakaya Portraits",
          url: "https://photos.google.com/share/sample-tokyo-night-portraits",
          provider: "google-photos",
          accessNote:
            "ACL-only pin — candid group photos are never stored in this repo; view exclusively inside our invited Google Photos album.",
        },
      ],
      videos: [
        {
          title: "Golden Gai Rain Walk & Karaoke Clip (Friends Only)",
          url: "https://www.youtube.com/watch?v=htjeboGn8zg",
          videoId: "htjeboGn8zg",
          visibility: "private",
          thumbnail: "",
          accessNote: "Private YouTube video — sign into an invited Google account on YouTube to watch.",
        },
      ],
    },
    {
      id: "dolomites-lago-di-braies",
      title: "Mirror Reflection at Lago di Braies",
      location: "Prags, South Tyrol, Italy",
      lat: 46.6943,
      lng: 12.0854,
      date: "2025-09-19",
      tripId: "italian-horizons-2025",
      author: "Jordan",
      notes:
        "Zero wind at dawn turned the entire emerald basin into liquid glass beneath Croda del Becco. We hiked the full lakeshore loop before renting one of the wooden rowboats and heading up toward Rifugio Biella for polenta.",
      thumbnail: POSTCARDS.dolomitesBraies,
      photos: [
        {
          url: POSTCARDS.dolomitesBraies,
          caption: "First golden alpenglow hitting the eastern limestone ridge above the historic boathouse.",
        },
      ],
      albums: [
        {
          title: "Dolomites Alta Via — Shared Google Photos",
          url: "https://photos.google.com/share/sample-dolomites-braies",
          provider: "google-photos",
          accessNote: "Full 4-day mountain album shared with invited friends & family.",
        },
      ],
      videos: [
        {
          title: "Northern Italy & Dolomites 4K Scenic Reel",
          url: "https://www.youtube.com/watch?v=liLezZSyyEQ",
          videoId: "liLezZSyyEQ",
          visibility: "unlisted",
          thumbnail: "",
          accessNote: "Unlisted YouTube cut — plays inline directly inside the atlas.",
        },
        {
          title: "Rifugio Dinner Toasts & Uncut Trail Commentary",
          url: "https://www.youtube.com/watch?v=liLezZSyyEQ",
          videoId: "liLezZSyyEQ",
          visibility: "private",
          thumbnail: "",
          accessNote: "Private YouTube upload — restricted to invited Google accounts.",
        },
      ],
    },
    {
      id: "amalfi-positano",
      title: "Bougainvillea Terraces Above Positano",
      location: "Positano, Campania, Italy",
      lat: 40.6281,
      lng: 14.485,
      date: "2025-09-25",
      tripId: "italian-horizons-2025",
      author: "Maya",
      notes:
        "Finished the Sentiero degli Dei ridge hike from Bomerano and descended the final 1,700 limestone steps into Positano just as the ferry horns echoed across the cove. Cold lemon granita never tasted better.",
      thumbnail: POSTCARDS.amalfiPositano,
      photos: [
        {
          url: POSTCARDS.amalfiPositano,
          caption: "Pastel cliffside houses and the majolica dome of Santa Maria Assunta framed by bougainvillea.",
        },
      ],
      albums: [
        {
          title: "Amalfi Coast & Capri Boat Day",
          url: "https://photos.google.com/share/sample-amalfi-positano",
          provider: "google-photos",
          accessNote: "Shared Google Photos album — requires our travel group invite.",
        },
        {
          title: "Maya's iCloud Shared Stream",
          url: "https://www.icloud.com/sharedalbum/#sampleAmalfi2025",
          provider: "icloud",
          accessNote: "Apple iCloud Shared Album synced for family iPhones.",
        },
      ],
      videos: [],
    },
    {
      id: "venice-burano-lagoon",
      title: "Quiet Morning in the Venetian Lagoon",
      location: "Burano, Venice, Italy",
      lat: 45.4853,
      lng: 12.4167,
      date: "2025-09-21",
      tripId: "italian-horizons-2025",
      author: "Alex",
      notes:
        "Took the early vaporetto out to Burano for espresso and fresh bussolai biscuits along the painted canals. No public thumbnails are committed for this stop — every family portrait lives solely in our shared album.",
      thumbnail: "",
      photos: [],
      albums: [
        {
          title: "Burano & Murano Family Portraits",
          url: "https://photos.google.com/share/sample-venice-burano-family",
          provider: "google-photos",
          accessNote: "ACL-only metadata pin — zero images hosted on GitHub; sign into Google Photos to browse.",
        },
      ],
      videos: [],
    },
    {
      id: "iceland-kirkjufell",
      title: "Golden Hour at Kirkjufellsfoss",
      location: "Snaefellsnes Peninsula, Iceland",
      lat: 64.9261,
      lng: -23.3119,
      date: "2026-02-14",
      tripId: "nordic-patagonia-2026",
      author: "Sam",
      notes:
        "Low sub-arctic sun skimmed the horizon for nearly an hour, bathing Kirkjufell in deep amber while meltwater thundered past the mossy basalt ledge. We warmed back up with lamb soup in Grundarfjordur afterward.",
      thumbnail: POSTCARDS.icelandKirkjufell,
      photos: [
        {
          url: POSTCARDS.icelandKirkjufell,
          caption: "Long-exposure cascade at Kirkjufellsfoss facing the western shoulder of Kirkjufell.",
        },
      ],
      albums: [
        {
          title: "Ring Road Winter Drive (Snaefellsnes to Vik)",
          url: "https://photos.google.com/share/sample-iceland-ring-road",
          provider: "google-photos",
          accessNote: "Shared Google Photos album for the winter road trip crew.",
        },
      ],
      videos: [
        {
          title: "Iceland 4K Landscapes & Natural Waterfall Ambience",
          url: "https://www.youtube.com/watch?v=8G61a19Kk5U",
          videoId: "8G61a19Kk5U",
          visibility: "unlisted",
          thumbnail: "",
          accessNote: "Unlisted YouTube film — click Play to stream inline.",
        },
      ],
    },
    {
      id: "iceland-reynisfjara-aurora",
      title: "Midnight Aurora Watch on the South Coast",
      location: "Vik i Myrdal, Iceland",
      lat: 63.4057,
      lng: -19.0453,
      date: "2026-02-17",
      tripId: "nordic-patagonia-2026",
      author: "Jordan",
      notes:
        "KP-5 solar storm lit up the entire sky directly above our turf-roof cabin just after 11:30 PM. Kept as an ACL-only pin with raw astro timelapses in Google Drive and our uncut voiceover reel locked on Private YouTube.",
      thumbnail: "",
      photos: [],
      albums: [
        {
          title: "Raw 4K Aurora Timelapse Archive",
          url: "https://drive.google.com/drive/folders/sample-iceland-aurora-raw",
          provider: "google-drive",
          accessNote: "Google Drive folder shared strictly with invited friend emails.",
        },
      ],
      videos: [
        {
          title: "Cabin Porch Northern Lights — Uncut Voiceover",
          url: "https://www.youtube.com/watch?v=8G61a19Kk5U",
          videoId: "8G61a19Kk5U",
          visibility: "private",
          thumbnail: "",
          accessNote: "Private YouTube video — requires signing into an invited Google account on YouTube.",
        },
      ],
    },
    {
      id: "patagonia-lago-pehoe",
      title: "Alpenglow Over Cuernos del Paine",
      location: "Torres del Paine, Magallanes, Chile",
      lat: -51.0977,
      lng: -73.0355,
      date: "2026-03-11",
      tripId: "nordic-patagonia-2026",
      author: "Alex",
      notes:
        "After two days of fierce Patagonian crosswinds, the clouds blew clear at dusk and lit up the granite horns like embers above glacial-blue Lago Pehoe. Still the best campsite view any of us have ever woken up to.",
      thumbnail: POSTCARDS.patagoniaPaine,
      photos: [
        {
          url: POSTCARDS.patagoniaPaine,
          caption: "Boardwalk overlook above Lago Pehoe looking straight across at Paine Grande and the Cuernos.",
        },
      ],
      albums: [
        {
          title: "Patagonia W-Trek & Lago Pehoe",
          url: "https://photos.google.com/share/sample-patagonia-w-trek",
          provider: "google-photos",
          accessNote: "Shared Google Photos album for our trekking group.",
        },
      ],
      videos: [
        {
          title: "Patagonia 4K — Granite Peaks & Turquoise Lakes",
          url: "https://www.youtube.com/watch?v=DsXMR7dY35w",
          videoId: "DsXMR7dY35w",
          visibility: "unlisted",
          thumbnail: "",
          accessNote: "Unlisted travel reel — plays inline directly inside the viewer.",
        },
      ],
    },
    {
      id: "patagonia-grey-glacier",
      title: "Kayaking Through Glacier Grey Icebergs",
      location: "Lago Grey, Patagonia, Chile",
      lat: -51.0012,
      lng: -73.1758,
      date: "2026-03-14",
      tripId: "nordic-patagonia-2026",
      author: "Maya",
      notes:
        "Paddled out in drysuits among house-sized electric-blue icebergs drifting down from the Southern Patagonian Ice Field. Filmed the whole crossing on action cams — tap play below for the 4K fjord montage.",
      thumbnail: POSTCARDS.patagoniaGlacier,
      photos: [],
      albums: [
        {
          title: "Glacier Grey Kayaking & Suspension Bridges",
          url: "https://photos.google.com/share/sample-patagonia-grey-glacier",
          provider: "google-photos",
          accessNote: "Shared Google Photos album — access controlled by link invite.",
        },
      ],
      videos: [
        {
          title: "Fjords & Glaciers of Patagonia — 4K Scenic Film",
          url: "https://www.youtube.com/watch?v=xm68tbtPWGg",
          videoId: "xm68tbtPWGg",
          visibility: "unlisted",
          thumbnail: "",
          accessNote: "Unlisted YouTube video — click Play for inline playback.",
        },
      ],
    },
    {
      id: "bigsur-bixby-bridge",
      title: "Bixby Creek Bridge at Golden Hour",
      location: "Big Sur, California, USA",
      lat: 36.3714,
      lng: -121.9017,
      date: "2026-05-03",
      tripId: "pacific-coast-2026",
      author: "Sam",
      notes:
        "Rolled south out of Monterey with the windows down as the afternoon marine layer peeled back right at Bixby Canyon. Pulled onto the Old Coast Road turnout just in time to watch the Pacific swell turn silver.",
      thumbnail: POSTCARDS.bigSurBixby,
      photos: [
        {
          url: POSTCARDS.bigSurBixby,
          caption: "Bixby Creek's concrete arch spanning the canyon floor above crashing Pacific surf.",
        },
      ],
      albums: [
        {
          title: "Highway 1 Road Trip — Monterey to Cambria",
          url: "https://photos.google.com/share/sample-bigsur-pch",
          provider: "google-photos",
          accessNote: "Shared Google Photos album for our coastal road trip.",
        },
      ],
      videos: [
        {
          title: "Big Sur Highway 1 — 4K Pacific Coast Scenic Drive",
          url: "https://www.youtube.com/watch?v=N5UoK8H3GTE",
          videoId: "N5UoK8H3GTE",
          visibility: "unlisted",
          thumbnail: "",
          accessNote: "Unlisted driving reel — click Play to watch inline.",
        },
      ],
    },
    {
      id: "banff-moraine-lake",
      title: "Sunrise Paddle on Moraine Lake",
      location: "Banff National Park, Alberta, Canada",
      lat: 51.3217,
      lng: -116.186,
      date: "2026-07-19",
      tripId: "pacific-coast-2026",
      author: "Jordan",
      notes:
        "Caught the 5:00 AM alpine shuttle into the Valley of the Ten Peaks and scrambled up the Rockpile before breakfast. The glacial flour makes the lake glow an impossible shade of turquoise the moment sunlight clears the ridge.",
      thumbnail: POSTCARDS.banffMoraine,
      photos: [
        {
          url: POSTCARDS.banffMoraine,
          caption: "Valley of the Ten Peaks rising directly behind Moraine Lake's glacial-turquoise shoreline.",
        },
      ],
      albums: [
        {
          title: "Banff, Yoho & Icefields Parkway",
          url: "https://photos.google.com/share/sample-banff-moraine-lake",
          provider: "google-photos",
          accessNote: "Shared Google Photos album — invited friends & family only.",
        },
      ],
      videos: [
        {
          title: "Moraine Lake Canoe Trip & Camp Stories (Friends Only)",
          url: "https://www.youtube.com/watch?v=8-Gkt2gmQMw",
          videoId: "8-Gkt2gmQMw",
          visibility: "private",
          thumbnail: "",
          accessNote: "Private YouTube video — sign into an invited Google account on YouTube to watch.",
        },
      ],
    },
  ],
};

export function getDemoDataset() {
  return normalizeDataset(RAW_DEMO_DATASET);
}
