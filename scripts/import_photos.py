#!/usr/bin/env python3
"""Scan a folder of JPEG travel photos, extract EXIF GPS & capture date, and
merge pin stubs into Where I Was (`data/pins.json`).

Works with zero third-party dependencies using a pure-Python JPEG/EXIF/TIFF
parser. If Pillow (`PIL`) is installed and `--thumbs-dir` is provided, it also
generates EXIF-oriented, web-sized JPEG thumbnails automatically.
"""

from __future__ import annotations

import argparse
import datetime as dt
import json
import os
import re
import shutil
import struct
import subprocess
import sys
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple
from urllib.parse import urlparse

DEFAULT_TRIP_COLORS = [
    "#C85A3A",
    "#2D6F63",
    "#34628A",
    "#B87D2B",
    "#7D5275",
    "#587846",
]

# TIFF tag constants
TAG_DATE_TIME = 0x0132
TAG_EXIF_IFD_POINTER = 0x8769
TAG_GPS_IFD_POINTER = 0x8825
TAG_DATE_TIME_ORIGINAL = 0x9003
TAG_DATE_TIME_DIGITIZED = 0x9004

GPS_LAT_REF = 0x0001
GPS_LAT = 0x0002
GPS_LNG_REF = 0x0003
GPS_LNG = 0x0004
GPS_DATE_STAMP = 0x001D

# TIFF field type -> (byte_size, struct_code)
TIFF_TYPES: Dict[int, Tuple[int, str]] = {
    1: (1, "B"),   # BYTE
    2: (1, "s"),   # ASCII
    3: (2, "H"),   # SHORT
    4: (4, "I"),   # LONG
    5: (8, "II"),  # RATIONAL
    7: (1, "B"),   # UNDEFINED
    9: (4, "i"),   # SLONG
    10: (8, "ii"), # SRATIONAL
}


def slugify(text: str, fallback: str = "item") -> str:
    slug = re.sub(r"[^a-z0-9]+", "-", text.strip().lower()).strip("-")
    return slug or fallback


def title_from_filename(path: Path) -> str:
    stem = path.stem
    cleaned = re.sub(r"[_-]+", " ", stem).strip()
    if not cleaned:
        return "Untitled Memory"
    return " ".join(word.capitalize() if word.islower() else word for word in cleaned.split())


def detect_album_provider(url: str) -> str:
    raw = (url or "").strip()
    if not raw:
        return "link"
    candidate = raw if re.match(r"^[a-zA-Z][a-zA-Z0-9+.-]*://", raw) else f"https://{raw}"
    try:
        parsed = urlparse(candidate)
        host = (parsed.hostname or "").lower()
        path = (parsed.path or "").lower()
    except ValueError:
        return "link"

    if host in ("photos.app.goo.gl", "photos.google.com") or (
        host == "goo.gl" and path.startswith("/photos")
    ):
        return "google-photos"
    if host == "icloud.com" or host.endswith(".icloud.com"):
        return "icloud"
    if host in ("drive.google.com", "docs.google.com"):
        return "google-drive"
    if host == "flickr.com" or host.endswith(".flickr.com") or host == "flic.kr":
        return "flickr"
    return "link"


def _read_ifd(
    buf: bytes, tiff_start: int, ifd_offset: int, endian: str
) -> Dict[int, Any]:
    tags: Dict[int, Any] = {}
    pos = tiff_start + ifd_offset
    if pos < tiff_start or pos + 2 > len(buf):
        return tags

    (entry_count,) = struct.unpack_from(endian + "H", buf, pos)
    pos += 2

    for _ in range(entry_count):
        if pos + 12 > len(buf):
            break
        tag, field_type, count = struct.unpack_from(endian + "HHI", buf, pos)
        value_bytes_inline = buf[pos + 8 : pos + 12]
        pos += 12

        type_info = TIFF_TYPES.get(field_type)
        if not type_info or count <= 0:
            continue

        unit_size, fmt_code = type_info
        total_size = unit_size * count
        if total_size <= 4:
            raw_data = value_bytes_inline[:total_size]
        else:
            (value_offset,) = struct.unpack(endian + "I", value_bytes_inline)
            data_start = tiff_start + value_offset
            data_end = data_start + total_size
            if data_start < tiff_start or data_end > len(buf):
                continue
            raw_data = buf[data_start:data_end]

        if field_type == 2:  # ASCII
            tags[tag] = raw_data.split(b"\x00", 1)[0].decode("utf-8", errors="replace").strip()
        elif field_type in (5, 10):  # RATIONAL / SRATIONAL
            values: List[float] = []
            for idx in range(count):
                num, den = struct.unpack_from(endian + fmt_code, raw_data, idx * 8)
                values.append((num / den) if den != 0 else 0.0)
            tags[tag] = values[0] if count == 1 else values
        elif field_type == 7:  # UNDEFINED
            tags[tag] = raw_data
        else:
            unpacked = struct.unpack(endian + fmt_code * count, raw_data)
            tags[tag] = unpacked[0] if count == 1 else list(unpacked)

    return tags


def _parse_exif_date(raw_date: Any) -> Optional[str]:
    if not raw_date or not isinstance(raw_date, str):
        return None
    match = re.search(r"(\d{4})[:\-](\d{2})[:\-](\d{2})", raw_date.strip())
    if not match:
        return None
    year, month, day = (int(match.group(1)), int(match.group(2)), int(match.group(3)))
    try:
        dt.date(year, month, day)
    except ValueError:
        return None
    return f"{year:04d}-{month:02d}-{day:02d}"


def _dms_to_decimal(dms: Any, ref: Any) -> Optional[float]:
    if isinstance(dms, (int, float)):
        decimal = float(dms)
    elif isinstance(dms, (list, tuple)) and len(dms) >= 3:
        deg, minutes, seconds = float(dms[0]), float(dms[1]), float(dms[2])
        decimal = deg + (minutes / 60.0) + (seconds / 3600.0)
    else:
        return None

    ref_str = str(ref or "").strip().upper()
    if ref_str in ("S", "W") and decimal > 0:
        decimal = -decimal
    elif ref_str in ("N", "E") and decimal < 0:
        decimal = abs(decimal)
    return round(decimal, 6)


def extract_exif_metadata(jpeg_path: Path) -> Dict[str, Optional[Any]]:
    """Pure-Python JPEG APP1 EXIF reader returning lat, lng, and YYYY-MM-DD date."""
    result: Dict[str, Optional[Any]] = {"lat": None, "lng": None, "date": None}

    try:
        data = jpeg_path.read_bytes()
    except OSError:
        return result

    if len(data) < 4 or data[0:2] != b"\xFF\xD8":
        return result

    offset = 2
    length = len(data)

    while offset < length:
        if data[offset] != 0xFF:
            break
        while offset < length and data[offset] == 0xFF:
            offset += 1
        if offset >= length:
            break

        marker = data[offset]
        offset += 1

        # End of image or start of compressed scan data
        if marker in (0xD9, 0xDA):
            break
        # Standalone markers without length
        if marker == 0x01 or 0xD0 <= marker <= 0xD8:
            continue

        if offset + 2 > length:
            break
        (seg_len,) = struct.unpack_from(">H", data, offset)
        if seg_len < 2 or offset + seg_len > length:
            break

        payload_start = offset + 2
        payload_end = offset + seg_len
        offset = payload_end

        if marker != 0xE1:
            continue
        if data[payload_start : payload_start + 6] != b"Exif\x00\x00":
            continue

        tiff_start = payload_start + 6
        if tiff_start + 8 > payload_end:
            continue

        byte_order = data[tiff_start : tiff_start + 2]
        if byte_order == b"II":
            endian = "<"
        elif byte_order == b"MM":
            endian = ">"
        else:
            continue

        (magic,) = struct.unpack_from(endian + "H", data, tiff_start + 2)
        if magic != 42:
            continue

        (ifd0_offset,) = struct.unpack_from(endian + "I", data, tiff_start + 4)
        segment_slice = data[:payload_end]

        ifd0 = _read_ifd(segment_slice, tiff_start, ifd0_offset, endian)
        exif_ifd: Dict[int, Any] = {}
        gps_ifd: Dict[int, Any] = {}

        if isinstance(ifd0.get(TAG_EXIF_IFD_POINTER), int):
            exif_ifd = _read_ifd(
                segment_slice, tiff_start, ifd0[TAG_EXIF_IFD_POINTER], endian
            )
        if isinstance(ifd0.get(TAG_GPS_IFD_POINTER), int):
            gps_ifd = _read_ifd(
                segment_slice, tiff_start, ifd0[TAG_GPS_IFD_POINTER], endian
            )

        date_str = (
            _parse_exif_date(exif_ifd.get(TAG_DATE_TIME_ORIGINAL))
            or _parse_exif_date(exif_ifd.get(TAG_DATE_TIME_DIGITIZED))
            or _parse_exif_date(ifd0.get(TAG_DATE_TIME))
            or _parse_exif_date(gps_ifd.get(GPS_DATE_STAMP))
        )
        result["date"] = date_str

        if GPS_LAT in gps_ifd and GPS_LNG in gps_ifd:
            lat = _dms_to_decimal(gps_ifd.get(GPS_LAT), gps_ifd.get(GPS_LAT_REF))
            lng = _dms_to_decimal(gps_ifd.get(GPS_LNG), gps_ifd.get(GPS_LNG_REF))
            if (
                lat is not None
                and lng is not None
                and -90.0 <= lat <= 90.0
                and -180.0 <= lng <= 180.0
            ):
                result["lat"] = lat
                result["lng"] = lng

        return result

    return result


def generate_thumbnail(
    src_path: Path, thumbs_dir: Path, slug: str, max_size: int = 800
) -> Optional[Path]:
    """Create a resized JPEG thumbnail using Pillow if available, falling back
    to ImageMagick `convert` if installed."""
    thumbs_dir.mkdir(parents=True, exist_ok=True)
    dest = thumbs_dir / f"{slug}.jpg"

    try:
        from PIL import Image, ImageOps  # type: ignore

        with Image.open(src_path) as img:
            img = ImageOps.exif_transpose(img)
            if img.mode not in ("RGB", "L"):
                img = img.convert("RGB")
            img.thumbnail((max_size, max_size))
            img.save(dest, format="JPEG", quality=82, optimize=True, progressive=True)
        return dest
    except ImportError:
        pass
    except Exception as exc:
        print(f"  [warn] Pillow thumbnail failed for {src_path.name}: {exc}", file=sys.stderr)
        return None

    convert_bin = shutil.which("convert")
    if convert_bin:
        try:
            subprocess.run(
                [
                    convert_bin,
                    str(src_path),
                    "-auto-orient",
                    "-resize",
                    f"{max_size}x{max_size}>",
                    "-strip",
                    "-interlace",
                    "Plane",
                    "-quality",
                    "82",
                    str(dest),
                ],
                check=True,
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
            )
            return dest
        except subprocess.SubprocessError:
            pass

    print(
        f"  [info] Pillow not installed; skipping thumbnail generation for {src_path.name}",
        file=sys.stderr,
    )
    return None


def compute_web_relative_path(target_path: Path, output_json_path: Path) -> str:
    """Compute a clean POSIX path relative to the site root (parent of `data/`
    when writing `data/pins.json`, otherwise relative to CWD)."""
    resolved_target = target_path.resolve()
    output_resolved = output_json_path.resolve()
    site_root = (
        output_resolved.parent.parent
        if output_resolved.parent.name == "data"
        else output_resolved.parent
    )
    for base in (site_root, Path.cwd().resolve()):
        try:
            return resolved_target.relative_to(base).as_posix()
        except ValueError:
            continue
    return os.path.relpath(resolved_target, start=site_root).replace(os.sep, "/")


def load_or_init_dataset(output_path: Path) -> Dict[str, Any]:
    if output_path.exists():
        raw = json.loads(output_path.read_text(encoding="utf-8"))
        if isinstance(raw, dict):
            raw.setdefault("version", 1)
            raw.setdefault("updatedAt", dt.date.today().isoformat())
            raw.setdefault("trips", [])
            raw.setdefault("pins", [])
            return raw
    return {
        "version": 1,
        "updatedAt": dt.date.today().isoformat(),
        "trips": [],
        "pins": [],
    }


def ensure_trip(
    dataset: Dict[str, Any], trip_arg: str, trip_color: Optional[str]
) -> str:
    trips: List[Dict[str, Any]] = dataset.setdefault("trips", [])
    wanted = trip_arg.strip()
    wanted_slug = slugify(wanted, "imported-trip")

    for trip in trips:
        if trip.get("id") == wanted or trip.get("id") == wanted_slug:
            return str(trip["id"])
        if str(trip.get("name", "")).strip().lower() == wanted.lower():
            return str(trip["id"])

    color = (
        trip_color.strip()
        if trip_color and re.match(r"^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$", trip_color.strip())
        else DEFAULT_TRIP_COLORS[len(trips) % len(DEFAULT_TRIP_COLORS)]
    )
    name = (
        wanted
        if (" " in wanted or any(ch.isupper() for ch in wanted))
        else " ".join(w.capitalize() for w in wanted_slug.split("-"))
    )
    trips.append({"id": wanted_slug, "name": name, "color": color})
    return wanted_slug


def collect_jpegs(input_path: Path, recursive: bool) -> List[Path]:
    if input_path.is_file():
        return [input_path] if input_path.suffix.lower() in (".jpg", ".jpeg") else []
    pattern = "**/*" if recursive else "*"
    files = [
        p
        for p in input_path.glob(pattern)
        if p.is_file() and p.suffix.lower() in (".jpg", ".jpeg")
    ]
    return sorted(files)


def build_arg_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="import_photos.py",
        description=(
            "Scan a directory of JPEG travel photos, extract EXIF GPS coordinates "
            "and DateTimeOriginal (pure Python, zero external dependencies), and "
            "merge pin stubs into Where I Was data/pins.json."
        ),
        epilog=(
            "Examples:\n"
            "  python3 scripts/import_photos.py --input ~/Photos/Kyoto --trip 'Japan Autumn' --author Maya\n"
            "  python3 scripts/import_photos.py --input ./trip_jpegs --output data/pins.json \\\n"
            "      --trip patagonia-2026 --author Alex \\\n"
            "      --album-url 'https://photos.app.goo.gl/your-shared-album' \\\n"
            "      --thumbs-dir assets/thumbs"
        ),
        formatter_class=argparse.RawDescriptionHelpFormatter,
    )
    parser.add_argument(
        "--input",
        required=True,
        help="Directory containing JPEG photos (or path to a single .jpg/.jpeg file).",
    )
    parser.add_argument(
        "--output",
        default="data/pins.json",
        help="Target pins.json file to create or merge into (default: data/pins.json).",
    )
    parser.add_argument(
        "--trip",
        default="imported-trip",
        help="Trip ID or display name to assign imported pins to (default: imported-trip).",
    )
    parser.add_argument(
        "--trip-color",
        default=None,
        help="Optional hex color (e.g. #C85A3A) if creating a new trip entry.",
    )
    parser.add_argument(
        "--author",
        default="Friend",
        help="Friend/author name recorded on imported pins (default: Friend).",
    )
    parser.add_argument(
        "--album-url",
        default="",
        help="Optional shared album URL (Google Photos, iCloud, Drive, Flickr) attached to each pin.",
    )
    parser.add_argument(
        "--album-title",
        default="",
        help="Optional display title for --album-url (defaults to '<Trip> Shared Album').",
    )
    parser.add_argument(
        "--access-note",
        default="Shared album — access controlled by provider.",
        help="Access note displayed alongside --album-url.",
    )
    parser.add_argument(
        "--thumbs-dir",
        default=None,
        help=(
            "Optional directory for generated web thumbnails (requires Pillow or ImageMagick). "
            "Omit to keep imported pins privacy-by-ACL (thumbnail: '')."
        ),
    )
    parser.add_argument(
        "--thumb-max-size",
        type=int,
        default=800,
        help="Maximum width/height in pixels for generated thumbnails (default: 800).",
    )
    parser.add_argument(
        "--recursive",
        action="store_true",
        help="Recursively scan subdirectories inside --input.",
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Parse EXIF and print summary without modifying --output or creating thumbnails.",
    )
    return parser


def main(argv: Optional[List[str]] = None) -> int:
    parser = build_arg_parser()
    args = parser.parse_args(argv)

    input_path = Path(args.input).expanduser()
    if not input_path.exists():
        print(f"Error: input path does not exist: {input_path}", file=sys.stderr)
        return 1

    output_path = Path(args.output).expanduser()
    thumbs_dir = Path(args.thumbs_dir).expanduser() if args.thumbs_dir else None

    jpegs = collect_jpegs(input_path, recursive=args.recursive)
    if not jpegs:
        print(f"No JPEG files found in {input_path}.")
        if not args.dry_run and not output_path.exists():
            dataset = load_or_init_dataset(output_path)
            output_path.parent.mkdir(parents=True, exist_ok=True)
            output_path.write_text(json.dumps(dataset, indent=2) + "\n", encoding="utf-8")
        return 0

    dataset = load_or_init_dataset(output_path)
    trip_id = ensure_trip(dataset, args.trip, args.trip_color)
    trip_name = next(
        (t["name"] for t in dataset["trips"] if t["id"] == trip_id), args.trip
    )

    existing_by_id: Dict[str, int] = {
        str(pin.get("id")): idx for idx, pin in enumerate(dataset["pins"])
    }

    album_url = args.album_url.strip()
    album_provider = detect_album_provider(album_url) if album_url else ""
    album_title = args.album_title.strip() or f"{trip_name} Shared Album"

    added = 0
    updated = 0
    skipped_no_gps: List[str] = []

    for jpg in jpegs:
        meta = extract_exif_metadata(jpg)
        lat = meta["lat"]
        lng = meta["lng"]
        capture_date = meta["date"] or ""

        if lat is None or lng is None:
            skipped_no_gps.append(jpg.name)
            continue

        pin_id = slugify(f"{trip_id}-{jpg.stem}", f"pin-{len(dataset['pins']) + 1}")
        thumbnail_ref = ""
        photos_list: List[Dict[str, str]] = []

        if thumbs_dir and not args.dry_run:
            thumb_file = generate_thumbnail(
                jpg, thumbs_dir, pin_id, max_size=max(120, args.thumb_max_size)
            )
            if thumb_file is not None:
                thumbnail_ref = compute_web_relative_path(thumb_file, output_path)
                photos_list = [
                    {"url": thumbnail_ref, "caption": title_from_filename(jpg)}
                ]

        albums_list = (
            [
                {
                    "title": album_title,
                    "url": album_url,
                    "provider": album_provider,
                    "accessNote": args.access_note.strip(),
                }
            ]
            if album_url
            else []
        )

        pin_stub: Dict[str, Any] = {
            "id": pin_id,
            "title": title_from_filename(jpg),
            "location": "",
            "lat": lat,
            "lng": lng,
            "date": capture_date,
            "tripId": trip_id,
            "author": args.author.strip() or "Friend",
            "notes": f"Imported from {jpg.name}.",
            "thumbnail": thumbnail_ref,
            "photos": photos_list,
            "albums": albums_list,
            "videos": [],
        }

        if pin_id in existing_by_id:
            idx = existing_by_id[pin_id]
            existing = dataset["pins"][idx]
            # Preserve hand-edited narrative fields while refreshing coordinates/date
            pin_stub["title"] = existing.get("title") or pin_stub["title"]
            pin_stub["location"] = existing.get("location") or pin_stub["location"]
            pin_stub["notes"] = existing.get("notes") or pin_stub["notes"]
            if not pin_stub["thumbnail"] and existing.get("thumbnail"):
                pin_stub["thumbnail"] = existing["thumbnail"]
            if not pin_stub["photos"] and existing.get("photos"):
                pin_stub["photos"] = existing["photos"]
            if not pin_stub["albums"] and existing.get("albums"):
                pin_stub["albums"] = existing["albums"]
            if existing.get("videos"):
                pin_stub["videos"] = existing["videos"]
            dataset["pins"][idx] = pin_stub
            updated += 1
        else:
            existing_by_id[pin_id] = len(dataset["pins"])
            dataset["pins"].append(pin_stub)
            added += 1

        print(
            f"  [ok] {jpg.name} -> {pin_id} (lat={lat:.6f}, lng={lng:.6f}, date={capture_date or 'unknown'})"
        )

    for skipped in skipped_no_gps:
        print(f"  [skip] {skipped} (no GPS EXIF coordinates)")

    dataset["updatedAt"] = dt.date.today().isoformat()

    if args.dry_run:
        print(
            f"Dry run complete: {added} would be added, {updated} updated, "
            f"{len(skipped_no_gps)} skipped (no GPS)."
        )
        return 0

    output_path.parent.mkdir(parents=True, exist_ok=True)
    output_path.write_text(json.dumps(dataset, indent=2) + "\n", encoding="utf-8")
    print(
        f"Wrote {output_path}: {added} added, {updated} updated, "
        f"{len(skipped_no_gps)} skipped (total pins: {len(dataset['pins'])})."
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
