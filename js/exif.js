/**
 * Pure-JS Client-Side JPEG EXIF Parser
 * Reads EXIF APP1 TIFF tags (GPSLatitude/Ref, GPSLongitude/Ref, DateTimeOriginal/DateTime)
 * directly from an ArrayBuffer with strict bounds checking and zero external dependencies.
 */

const EXIF_TAG_DATETIME = 0x0132;
const EXIF_TAG_EXIF_IFD = 0x8769;
const EXIF_TAG_GPS_IFD = 0x8825;
const EXIF_TAG_DATETIME_ORIGINAL = 0x9003;
const EXIF_TAG_DATETIME_DIGITIZED = 0x9004;

const GPS_TAG_LAT_REF = 0x0001;
const GPS_TAG_LAT = 0x0002;
const GPS_TAG_LNG_REF = 0x0003;
const GPS_TAG_LNG = 0x0004;

/**
 * Safely reads an ASCII string from a DataView.
 * @param {DataView} view
 * @param {number} offset
 * @param {number} length
 * @returns {string}
 */
function readAscii(view, offset, length) {
  if (offset < 0 || length <= 0 || offset + length > view.byteLength) {
    return "";
  }
  let out = "";
  for (let i = 0; i < length; i++) {
    const code = view.getUint8(offset + i);
    if (code === 0) break;
    out += String.fromCharCode(code);
  }
  return out.trim();
}

/**
 * Safely reads a 16-bit unsigned integer.
 */
function safeUint16(view, offset, littleEndian) {
  if (offset < 0 || offset + 2 > view.byteLength) return null;
  return view.getUint16(offset, littleEndian);
}

/**
 * Safely reads a 32-bit unsigned integer.
 */
function safeUint32(view, offset, littleEndian) {
  if (offset < 0 || offset + 4 > view.byteLength) return null;
  return view.getUint32(offset, littleEndian);
}

/**
 * Reads an EXIF ASCII tag value (handles <=4 byte inline and >4 byte offset values).
 */
function readIfdAscii(view, tiffStart, entryOffset, count, littleEndian) {
  if (count <= 0) return "";
  if (count <= 4) {
    return readAscii(view, entryOffset + 8, count);
  }
  const valueOffset = safeUint32(view, entryOffset + 8, littleEndian);
  if (valueOffset === null) return "";
  return readAscii(view, tiffStart + valueOffset, count);
}

/**
 * Reads a TIFF RATIONAL array (type 5 = unsigned rational, type 10 = signed rational).
 */
function readIfdRationals(view, tiffStart, entryOffset, type, count, littleEndian) {
  if (count <= 0 || count > 16) return null;
  const valueOffset = safeUint32(view, entryOffset + 8, littleEndian);
  if (valueOffset === null) return null;
  const base = tiffStart + valueOffset;
  if (base < 0 || base + count * 8 > view.byteLength) return null;

  const signed = type === 10;
  const values = [];
  for (let i = 0; i < count; i++) {
    const pos = base + i * 8;
    const num = signed
      ? view.getInt32(pos, littleEndian)
      : view.getUint32(pos, littleEndian);
    const den = signed
      ? view.getInt32(pos + 4, littleEndian)
      : view.getUint32(pos + 4, littleEndian);
    if (den === 0) return null;
    values.push(num / den);
  }
  return values;
}

/**
 * Reads a single integer pointer tag (LONG or SHORT).
 */
function readIfdPointer(view, entryOffset, type, littleEndian) {
  if (type === 4) {
    return safeUint32(view, entryOffset + 8, littleEndian);
  }
  if (type === 3) {
    return safeUint16(view, entryOffset + 8, littleEndian);
  }
  return safeUint32(view, entryOffset + 8, littleEndian);
}

/**
 * Parses an IFD table and invokes a visitor for each valid entry.
 */
function walkIfd(view, tiffStart, ifdRelOffset, littleEndian, onEntry) {
  const ifdStart = tiffStart + ifdRelOffset;
  const entryCount = safeUint16(view, ifdStart, littleEndian);
  if (entryCount === null || entryCount > 512) return;

  for (let i = 0; i < entryCount; i++) {
    const entryOffset = ifdStart + 2 + i * 12;
    if (entryOffset + 12 > view.byteLength) break;

    const tag = view.getUint16(entryOffset, littleEndian);
    const type = view.getUint16(entryOffset + 2, littleEndian);
    const count = view.getUint32(entryOffset + 4, littleEndian);
    onEntry({ tag, type, count, entryOffset });
  }
}

/**
 * Converts EXIF date string ("YYYY:MM:DD HH:MM:SS") to "YYYY-MM-DD".
 */
function normalizeExifDate(raw) {
  if (!raw || typeof raw !== "string") return null;
  const match = raw.trim().match(/^(\d{4})[:\-](\d{2})[:\-](\d{2})/);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (year < 1900 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
    return null;
  }
  return `${match[1]}-${match[2]}-${match[3]}`;
}

/**
 * Converts DMS rationals [deg, min, sec] + hemisphere ref into decimal degrees.
 */
function dmsToDecimal(dms, ref) {
  if (!Array.isArray(dms) || dms.length < 3) return null;
  const [deg, min, sec] = dms;
  if (![deg, min, sec].every((v) => typeof v === "number" && Number.isFinite(v))) {
    return null;
  }
  let dec = Math.abs(deg) + min / 60 + sec / 3600;
  const upperRef = (ref || "").toUpperCase();
  if (upperRef === "S" || upperRef === "W") {
    dec = -dec;
  }
  return Number(dec.toFixed(6));
}

/**
 * Parses a TIFF header & EXIF/GPS IFDs starting at tiffStart within view.
 */
function parseTiffExif(view, tiffStart) {
  if (tiffStart < 0 || tiffStart + 8 > view.byteLength) {
    return { lat: null, lng: null, date: null };
  }

  const byteOrder = safeUint16(view, tiffStart, false);
  let littleEndian;
  if (byteOrder === 0x4949) {
    littleEndian = true; // "II" Intel
  } else if (byteOrder === 0x4d4d) {
    littleEndian = false; // "MM" Motorola
  } else {
    return { lat: null, lng: null, date: null };
  }

  const magic = safeUint16(view, tiffStart + 2, littleEndian);
  if (magic !== 0x002a) {
    return { lat: null, lng: null, date: null };
  }

  const firstIfdOffset = safeUint32(view, tiffStart + 4, littleEndian);
  if (firstIfdOffset === null || firstIfdOffset < 8) {
    return { lat: null, lng: null, date: null };
  }

  let exifIfdOffset = null;
  let gpsIfdOffset = null;
  let dateTimeFallback = null;
  let dateTimeOriginal = null;
  let dateTimeDigitized = null;

  walkIfd(view, tiffStart, firstIfdOffset, littleEndian, ({ tag, type, count, entryOffset }) => {
    if (tag === EXIF_TAG_EXIF_IFD) {
      exifIfdOffset = readIfdPointer(view, entryOffset, type, littleEndian);
    } else if (tag === EXIF_TAG_GPS_IFD) {
      gpsIfdOffset = readIfdPointer(view, entryOffset, type, littleEndian);
    } else if (tag === EXIF_TAG_DATETIME && type === 2) {
      dateTimeFallback = readIfdAscii(view, tiffStart, entryOffset, count, littleEndian);
    }
  });

  if (exifIfdOffset !== null && exifIfdOffset >= 8) {
    walkIfd(view, tiffStart, exifIfdOffset, littleEndian, ({ tag, type, count, entryOffset }) => {
      if (tag === EXIF_TAG_DATETIME_ORIGINAL && type === 2) {
        dateTimeOriginal = readIfdAscii(view, tiffStart, entryOffset, count, littleEndian);
      } else if (tag === EXIF_TAG_DATETIME_DIGITIZED && type === 2) {
        dateTimeDigitized = readIfdAscii(view, tiffStart, entryOffset, count, littleEndian);
      }
    });
  }

  let latRef = null;
  let latDms = null;
  let lngRef = null;
  let lngDms = null;

  if (gpsIfdOffset !== null && gpsIfdOffset >= 8) {
    walkIfd(view, tiffStart, gpsIfdOffset, littleEndian, ({ tag, type, count, entryOffset }) => {
      if (tag === GPS_TAG_LAT_REF && type === 2) {
        latRef = readIfdAscii(view, tiffStart, entryOffset, count, littleEndian);
      } else if (tag === GPS_TAG_LAT && (type === 5 || type === 10)) {
        latDms = readIfdRationals(view, tiffStart, entryOffset, type, count, littleEndian);
      } else if (tag === GPS_TAG_LNG_REF && type === 2) {
        lngRef = readIfdAscii(view, tiffStart, entryOffset, count, littleEndian);
      } else if (tag === GPS_TAG_LNG && (type === 5 || type === 10)) {
        lngDms = readIfdRationals(view, tiffStart, entryOffset, type, count, littleEndian);
      }
    });
  }

  let lat = dmsToDecimal(latDms, latRef);
  let lng = dmsToDecimal(lngDms, lngRef);

  if (lat !== null && (lat < -90 || lat > 90)) lat = null;
  if (lng !== null && (lng < -180 || lng > 180)) lng = null;
  if (lat === null || lng === null) {
    lat = null;
    lng = null;
  }

  const date =
    normalizeExifDate(dateTimeOriginal) ||
    normalizeExifDate(dateTimeDigitized) ||
    normalizeExifDate(dateTimeFallback) ||
    null;

  return { lat, lng, date };
}

/**
 * Extracts GPS coordinates and capture date from a JPEG File, Blob, ArrayBuffer, or Uint8Array.
 * Never throws on non-JPEG or malformed files; returns nulls for missing fields.
 *
 * @param {File|Blob|ArrayBuffer|Uint8Array} file
 * @returns {Promise<{ lat: number | null, lng: number | null, date: string | null }>}
 */
export async function extractPhotoExif(file) {
  const empty = { lat: null, lng: null, date: null };
  if (!file) return empty;

  let buffer;
  try {
    if (file instanceof ArrayBuffer) {
      buffer = file;
    } else if (ArrayBuffer.isView(file)) {
      buffer = file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength);
    } else if (typeof file.arrayBuffer === "function") {
      // Read only the first 512 KB if huge — EXIF APP1 is near the start of the JPEG
      const slice = typeof file.slice === "function" ? file.slice(0, 512 * 1024) : file;
      buffer = await slice.arrayBuffer();
    } else {
      return empty;
    }
  } catch {
    return empty;
  }

  if (!buffer || buffer.byteLength < 12) return empty;

  const view = new DataView(buffer);

  // Check JPEG SOI marker 0xFFD8
  if (view.getUint16(0, false) !== 0xffd8) {
    return empty;
  }

  let offset = 2;
  const maxBytes = view.byteLength;

  while (offset + 2 <= maxBytes) {
    // Skip any 0xFF fill bytes
    if (view.getUint8(offset) !== 0xff) {
      break;
    }
    while (offset < maxBytes && view.getUint8(offset) === 0xff) {
      offset++;
    }
    if (offset >= maxBytes) break;

    const marker = view.getUint8(offset);
    offset++;

    // End of image (EOI) or Start of Scan (SOS) — metadata precedes image data
    if (marker === 0xd9 || marker === 0xda) {
      break;
    }

    // Standalone markers without payload length (RST0-RST7, TEM, SOI)
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd8)) {
      continue;
    }

    if (offset + 2 > maxBytes) break;
    const segmentLength = view.getUint16(offset, false);
    if (segmentLength < 2) break;

    const segmentDataStart = offset + 2;
    const nextSegmentOffset = offset + segmentLength;

    // APP1 marker (0xE1) with "Exif\0\0" header
    if (marker === 0xe1 && segmentDataStart + 6 <= maxBytes) {
      const isExif =
        view.getUint8(segmentDataStart) === 0x45 && // E
        view.getUint8(segmentDataStart + 1) === 0x78 && // x
        view.getUint8(segmentDataStart + 2) === 0x69 && // i
        view.getUint8(segmentDataStart + 3) === 0x66 && // f
        view.getUint8(segmentDataStart + 4) === 0x00 &&
        view.getUint8(segmentDataStart + 5) === 0x00;

      if (isExif) {
        return parseTiffExif(view, segmentDataStart + 6);
      }
    }

    if (nextSegmentOffset > maxBytes) break;
    offset = nextSegmentOffset;
  }

  return empty;
}
