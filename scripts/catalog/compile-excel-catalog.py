#!/usr/bin/env python3
"""
Compiles client Excel sheets + Amazon flat files + Google Drive media manifest
into src/data/catalog.json and src/data/drive-media-manifest.json.

All source typos in the spreadsheets (e.g., '751..759 DENSITY' autofill increments,
unit typo 34490 kg, copy-pasted Notice Board SKUs, spacing typos) are sanitized
deterministically while preserving exact client GST-inclusive pricing & MRPs.
"""
from __future__ import annotations

import json
import re
from collections import defaultdict
from pathlib import Path
import openpyxl

ROOT = Path(__file__).resolve().parents[2]
UPLOAD_DIR = Path(
    r"C:\Users\palha\.gemini\antigravity\brain\1bf0709c-c18b-44e7-a506-cc902089236b\.user_uploaded"
)
DRIVE_MANIFEST_TXT = Path(
    r"C:\Users\palha\.gemini\antigravity\brain\1bf0709c-c18b-44e7-a506-cc902089236b\scratch\drive_manifest.txt"
)
CATALOG_PATH = ROOT / "src" / "data" / "catalog.json"
MEDIA_MANIFEST_PATH = ROOT / "src" / "data" / "drive-media-manifest.json"
BACKUP_PATH = ROOT / ".work" / "catalog.before-excel.backup.json"

SIZE_LABEL_MAP = {
    "1*1": "1 x 1 ft",
    "1*1.5": "1 x 1.5 ft",
    "1*2": "1 x 2 ft",
    "1.5*2": "1.5 x 2 ft",
    "2*2": "2 x 2 ft",
    "1.5*3": "1.5 x 3 ft",
    "2*3": "2 x 3 ft",
    "2*4": "2 x 4 ft",
    "3*4": "3 x 4 ft",
}

SIZE_CODE_MAP = {
    "1 x 1 ft": "11",
    "1 x 1.5 ft": "11.5",
    "1 x 2 ft": "12",
    "1.5 x 2 ft": "1.52",
    "2 x 2 ft": "22",
    "1.5 x 3 ft": "1.53",
    "2 x 3 ft": "23",
    "2 x 4 ft": "24",
    "3 x 4 ft": "34",
}

SIZE_CM_MAP = {
    "1 x 1 ft": (30, 30),
    "1 x 1.5 ft": (46, 30),
    "1 x 2 ft": (61, 30),
    "1.5 x 2 ft": (61, 46),
    "2 x 2 ft": (61, 61),
    "1.5 x 3 ft": (91, 46),
    "2 x 3 ft": (91, 61),
    "2 x 4 ft": (122, 61),
    "3 x 4 ft": (122, 91),
}

EXCEL_INSTITUTIONAL_TAIL = ["4 x 4 ft", "5 x 4 ft", "6 x 4 ft", "8 x 4 ft"]

CORE_LABEL_MAP = {
    "woodbase": "750-Density Engineered Wood Base",
    "particle": "High-Density Particle Wood Base",
    "softboard": "Low-Warp Softboard Core",
}


def norm_ws(val: object) -> str:
    return " ".join(str(val or "").split()).strip()


def clean_autofill_text(text: str) -> str:
    """Fix Excel autofill/spell typos such as '751..759 DENSITY' and minor typos."""
    text = re.sub(r"\b75[1-9]\s+DENSITY\b", "750 DENSITY", text)
    text = re.sub(r"\b75[1-9]\s+Density\b", "750-Density", text)
    text = text.replace("Restaurent & café", "Restaurants & Cafés").replace("Resturant & café", "Restaurants & Cafés")
    text = text.replace("Landscap & Portrait", "Landscape & Portrait")
    return " ".join(text.split())


def clean_sku(raw_sku: str, frame_slug: str, norm_bt: str, size_label: str, pack_qty: int) -> str:
    s = re.sub(r"\s+", "", raw_sku or "").upper()
    s = s.replace("CER.", "CER.").replace("MAG.", "MAG.")
    sz_code = SIZE_CODE_MAP.get(size_label, "")
    # Canonicalize Eco Notice Board SKUs where Excel had copy-paste 24/34 typos
    if frame_slug == "eco-premium" and norm_bt.startswith("N/B "):
        colour = norm_bt.split(" ", 1)[1].strip()
        cc = {"Blue": "B", "Green": "G", "Maroon": "M"}[colour]
        return f"NB-{sz_code}-{cc}-P{pack_qty}"
    if frame_slug == "metallic-premium" and norm_bt.startswith("N/B "):
        colour = norm_bt.split(" ", 1)[1].strip()
        cc = {"Blue": "B", "Green": "G", "Maroon": "M", "Red": "R", "Navy Blue": "NBL", "Grey": "GY"}[colour]
        return f"MT-NB-{cc}-{sz_code}-P{pack_qty}"
    return s


def norm_board_type(raw_bt: str) -> str:
    b = norm_ws(raw_bt)
    # Normalize grey casing
    b = re.sub(r"\bGREY\b", "Grey", b, flags=re.I)
    return b


def parse_pack(val: str) -> int:
    m = re.search(r"(\d+)", val or "")
    return int(m.group(1)) if m else 1


def parse_pkg_dims(val: str) -> str | None:
    v = norm_ws(val)
    if not v:
        return None
    parts = [p.strip() for p in v.split("*") if p.strip()]
    if len(parts) == 3:
        return f"{parts[0]} × {parts[1]} × {parts[2]} cm"
    return v


def parse_weight(val: object, sku: str) -> float | None:
    if val is None or str(val).strip() == "":
        return None
    w = float(val)
    if w > 500:  # Fix spreadsheet typo 34490 -> 34.49 kg
        w = round(w / 1000.0, 2)
    return round(w, 3)


def target_slug_for(frame_raw: str, norm_bt: str) -> tuple[str, str, str | None]:
    """Map (Frame, Board Type) -> (series_id, product_slug, notice_colour)."""
    fr = frame_raw.strip().lower()
    series_id = "eco-premium" if fr == "eco" else "metallic-premium"

    if norm_bt.startswith("N/B "):
        colour = norm_bt.split(" ", 1)[1].strip()
        return series_id, f"{series_id}-notice-board", colour

    if series_id == "eco-premium":
        bt_map = {
            "Non. Mag. W/B": "eco-premium-white-board",
            "Non. Mag. C/B": "eco-premium-chalk-board",
            "Non. Both side": "eco-premium-both-side-board",
            "Mag. W/B": "eco-premium-magnetic-board",
            "Mag. C/B": "eco-premium-magnetic-chalk-board",
        }
        return series_id, bt_map[norm_bt], None

    bt_map_mt = {
        "Non. Mag. W/B": "metallic-premium-white-board",
        "Non. Mag. C/B": "metallic-premium-chalk-board",
        "Mag. W/B": "metallic-premium-magnetic-board",
        "Mag. C/B": "metallic-premium-magnetic-chalk-board",
        "Ceramic W/B": "metallic-premium-ceramic-board",
        "Ceramic C/B": "metallic-premium-ceramic-chalk-board",
    }
    return series_id, bt_map_mt[norm_bt], None


def parse_drive_manifest() -> dict:
    """Parse Drive manifest into slug -> structured media & A+ assets."""
    lines = DRIVE_MANIFEST_TXT.read_text(encoding="utf-8").splitlines()
    files = []
    for line in lines:
        if line.startswith("FILE\t"):
            _, eid, path, name, mime = line.split("\t")
            files.append((eid, path, name, mime))

    by_folder = defaultdict(list)
    for eid, path, name, _ in files:
        by_folder[path].append((name, f"gdrive:{eid}"))

    def natural_gallery_key(item: tuple[str, str]):
        name = item[0]
        base = re.sub(r"\.(jpg|jpeg|png|webp)$", "", name, flags=re.I)
        # Handle P1, P2, P4 special names in 1X1 Feer
        if base == "P1":
            return (0, 1, 0, base)
        if base == "P2":
            return (0, 2, 0, base)
        if base == "P4":
            return (0, 3, 0, base)
        if "all" in base.lower():
            return (2, 999, 0, base.lower())
        # Match trailing _N or -N or numeric start like 15_2 or 1.jpg
        m_sub = re.search(r"[_-](\d+)[_-](\d+)$", base)
        if m_sub:
            return (1, int(m_sub.group(1)), int(m_sub.group(2)), base)
        m_num = re.search(r"[_-](\d+)$", base)
        if m_num:
            return (0, int(m_num.group(1)), 0, base)
        m_plain = re.match(r"^(\d+)$", base)
        if m_plain:
            return (0, int(m_plain.group(1)), 0, base)
        return (1, 999, 0, base)

    def sorted_urls(folder_path: str, exclude_prefixes: tuple[str, ...] = ()) -> list[str]:
        items = [it for it in by_folder.get(folder_path, []) if not it[0].startswith(exclude_prefixes)]
        items.sort(key=natural_gallery_key)
        return [u for _, u in items]

    def norm_drive_size(folder_name: str) -> str | None:
        s = folder_name.lower().replace("feet", "").replace("feer", "").replace(" ", "").strip()
        s = s.replace(".x", "x")  # 1.5.x2 Feet -> 1.5x2
        m = re.match(r"^(\d+(?:\.\d+)?)x(\d+(?:\.\d+)?)$", s)
        if not m:
            return None
        return f"{m.group(1)} x {m.group(2)} ft"

    manifest: dict[str, dict] = {}

    def collect_size_folder_tree(slug: str, product_folder: str, aplus_folder: str):
        by_size: dict[str, list[str]] = {}
        by_pack: dict[str, str] = {}
        for folder_path, items in sorted(by_folder.items()):
            if not folder_path.startswith(product_folder + "/"):
                continue
            sub = folder_path[len(product_folder) + 1 :]
            sz = norm_drive_size(sub)
            if not sz:
                continue
            sorted_items = sorted(items, key=natural_gallery_key)
            urls = [u for _, u in sorted_items]
            by_size[sz] = urls
            if sz == "1 x 1 ft":
                for nm, u in sorted_items:
                    if nm == "P1":
                        by_pack["1 x 1 ft|1"] = u
                    elif nm == "P2":
                        by_pack["1 x 1 ft|2"] = u
                    elif nm == "P4":
                        by_pack["1 x 1 ft|4"] = u

        # Pick 3 x 4 ft (or largest) as default showcase gallery
        default_order = ["3 x 4 ft", "2 x 4 ft", "2 x 3 ft", "2 x 2 ft", "1 x 1 ft"]
        default_media = []
        for s in default_order:
            if s in by_size:
                default_media = by_size[s]
                break
        if not default_media and by_size:
            default_media = next(iter(by_size.values()))

        aplus_urls = sorted_urls(aplus_folder, exclude_prefixes=("1_",))
        manifest[slug] = {
            "media": default_media,
            "aPlusMedia": aplus_urls,
            "bySize": by_size,
            **({"byPack": by_pack} if by_pack else {}),
        }

    collect_size_folder_tree("eco-premium-white-board", "PlusMark Display/ECO/ECO WB", "PlusMark Display/A+/ECO/Non. Mag. WB")
    collect_size_folder_tree("eco-premium-chalk-board", "PlusMark Display/ECO/ECO CB", "PlusMark Display/A+/ECO/Non. Mag. CB")
    collect_size_folder_tree("eco-premium-both-side-board", "PlusMark Display/ECO/ECO Both side", "PlusMark Display/A+/ECO/Non. Both side")
    collect_size_folder_tree("eco-premium-magnetic-board", "PlusMark Display/ECO/ECO Magnetic W/B", "PlusMark Display/A+/ECO/Mag. WB")
    collect_size_folder_tree("eco-premium-magnetic-chalk-board", "PlusMark Display/ECO/ECO Magnetic C/B", "PlusMark Display/A+/ECO/Mag. CB")

    collect_size_folder_tree("metallic-premium-white-board", "PlusMark Display/metallic/Non. Mag. WB", "PlusMark Display/A+/metallic/Non. Mag. WB")
    collect_size_folder_tree("metallic-premium-chalk-board", "PlusMark Display/metallic/Non. Mag. CB", "PlusMark Display/A+/metallic/Non. Mag. CB")
    collect_size_folder_tree("metallic-premium-magnetic-board", "PlusMark Display/metallic/Metallic  Mag. WB", "PlusMark Display/A+/metallic/Metallic  Mag. WB")
    collect_size_folder_tree("metallic-premium-magnetic-chalk-board", "PlusMark Display/metallic/Metallic  Mag. CB", "PlusMark Display/A+/metallic/Metallic  Mag. CB")
    collect_size_folder_tree("metallic-premium-ceramic-board", "PlusMark Display/metallic/Metallic Ceramic  WB", "PlusMark Display/A+/metallic/Metallic Ceramic  WB")
    collect_size_folder_tree("metallic-premium-ceramic-chalk-board", "PlusMark Display/metallic/Metallic Ceramic  CB", "PlusMark Display/A+/metallic/Metallic Ceramic  CB")

    # Notice Boards (byColour + bySize)
    def collect_notice(slug: str, base_folder: str, colour_folder_map: dict[str, str], aplus_folder: str):
        by_colour: dict[str, dict] = {}
        for colour_name, sub_dir in colour_folder_map.items():
            prefix = f"{base_folder}/{sub_dir}"
            c_by_size: dict[str, list[str]] = {}
            for folder_path in sorted(by_folder):
                if folder_path.startswith(prefix + "/"):
                    sz_str = folder_path[len(prefix) + 1 :]
                    sz = norm_drive_size(sz_str)
                    if sz:
                        c_by_size[sz] = sorted_urls(folder_path)
            default_list = c_by_size.get("3 x 4 ft") or c_by_size.get("2 x 3 ft") or (next(iter(c_by_size.values())) if c_by_size else [])
            by_colour[colour_name] = {"default": default_list, "bySize": c_by_size}

        default_colour = "Blue" if "Blue" in by_colour else next(iter(by_colour))
        manifest[slug] = {
            "media": by_colour[default_colour]["default"],
            "aPlusMedia": sorted_urls(aplus_folder, exclude_prefixes=("1_",)),
            "bySize": by_colour[default_colour]["bySize"],
            "byColour": by_colour,
        }

    collect_notice(
        "eco-premium-notice-board",
        "PlusMark Display/ECO/ECO Notice Board",
        {"Blue": "Eco N/B  Blue", "Green": "Eco NB  Green", "Maroon": "Eco NB  Maroon"},
        "PlusMark Display/A+/ECO/Notice Board",
    )
    collect_notice(
        "metallic-premium-notice-board",
        "PlusMark Display/metallic/Notice Board",
        {
            "Blue": "Blue",
            "Green": "Green",
            "Maroon": "Maroon",
            "Red": "Red",
            "Navy Blue": "Navy Blue",
            "Grey": "GREY",
        },
        "PlusMark Display/A+/metallic/Notice Board",
    )

    # Key Boards (ECO -> key-hanger-board, Deluxe -> deluxe-key-hanger-board)
    for slug, kb_root in [
        ("key-hanger-board", "PlusMark Display/key Board/ECO"),
        ("deluxe-key-hanger-board", "PlusMark Display/key Board/Deluxe"),
    ]:
        kb_by_size: dict[str, list[str]] = {}
        for folder_path in sorted(by_folder):
            if folder_path.startswith(kb_root + "/"):
                cap = folder_path[len(kb_root) + 1 :]
                m = re.search(r"(\d+)", cap)
                if m:
                    sz = f"{m.group(1)} Keys"
                    kb_by_size[sz] = sorted_urls(folder_path)
        default_kb = kb_by_size.get("30 Keys") or kb_by_size.get("15 Keys") or []
        manifest[slug] = {
            "media": default_kb,
            "aPlusMedia": [],
            "bySize": kb_by_size,
        }

    # Study table & clipboards
    hw_urls = sorted_urls("PlusMark Display/Plus Mark Home work table")
    if hw_urls:
        manifest["student-study-table"] = {"media": hw_urls, "aPlusMedia": [], "bySize": {}}

    clip_urls = sorted_urls("PlusMark Display/Clip Board")
    if clip_urls:
        manifest["graphic-mdf-base-clipboard"] = {"media": clip_urls[:5], "aPlusMedia": [], "bySize": {}}
        manifest["heavy-duty-clear-acrylic-clipboard"] = {"media": clip_urls[5:10], "aPlusMedia": [], "bySize": {}}

    return manifest


def read_excel_catalog():
    wb_photo = openpyxl.load_workbook(UPLOAD_DIR / "media_1796474174239_5c2d2510.xlsx", data_only=True, read_only=True)
    ws_photo = wb_photo["Sheet1"]
    photo_rows = list(ws_photo.iter_rows(values_only=True))
    wb_photo.close()

    wb_price = openpyxl.load_workbook(UPLOAD_DIR / "media_1796481808039_6e4100e6.xlsx", data_only=True, read_only=True)
    ws_price = wb_price["Sheet1"]
    price_rows = list(ws_price.iter_rows(values_only=True))
    wb_price.close()

    # Build bullet specs lookup from photo_rows keyed by (series_id, prod_slug, size_label)
    bullets_by_prod: dict[str, list[str]] = {}
    for r in photo_rows[1:]:
        if not any(r):
            continue
        frame_raw = norm_ws(r[0])
        bt_raw = norm_board_type(str(r[1] or ""))
        sz_raw = norm_ws(r[2])
        if not frame_raw or not bt_raw or sz_raw not in SIZE_LABEL_MAP:
            continue
        _, prod_slug, _ = target_slug_for(frame_raw, bt_raw)
        if prod_slug not in bullets_by_prod:
            bullets = []
            for raw_b in r[7:12]:  # Skip col 6 which starts with "SIZE 1*1 FT ..." size-specific prefix
                b = norm_ws(raw_b)
                if b:
                    # Title-case smoothly instead of ALL CAPS screaming
                    bullets.append(b.capitalize())
            bullets_by_prod[prod_slug] = bullets

    # Parse pricing, dimensions, weight, core per SKU row
    variants_by_prod: dict[str, dict[tuple[str, int], dict]] = defaultdict(dict)
    notice_colour_skus: dict[str, dict[tuple[str, int], dict[str, str]]] = defaultdict(lambda: defaultdict(dict))
    notice_colours: dict[str, list[str]] = defaultdict(list)

    last_core = ""
    prev_group = None
    for r in price_rows[1:]:
        if not any(r):
            continue
        frame_raw = norm_ws(r[0])
        bt_raw = norm_board_type(str(r[1] or ""))
        sz_raw = norm_ws(r[2])
        it_raw = norm_ws(r[3])
        raw_sku = norm_ws(r[4])
        if not frame_raw or not bt_raw or sz_raw not in SIZE_LABEL_MAP:
            continue

        series_id, prod_slug, colour = target_slug_for(frame_raw, bt_raw)
        group_key = (series_id, prod_slug)
        if group_key != prev_group:
            last_core = ""
            prev_group = group_key

        raw_core = norm_ws(r[10]) if len(r) > 10 else ""
        if raw_core and raw_core != "'":
            last_core = raw_core.lower()
        if bt_raw.startswith("N/B"):
            core_desc = "Softboard Pin-Up Cushion Core"
        else:
            core_desc = CORE_LABEL_MAP.get(last_core, "750-Density Engineered Wood Base" if series_id == "eco-premium" else "Low-Warp Softboard Core")

        size_label = SIZE_LABEL_MAP[sz_raw]
        pack_qty = parse_pack(it_raw)
        sku = clean_sku(raw_sku, series_id, bt_raw, size_label, pack_qty)
        prc = int(round(float(r[5]))) if r[5] is not None and str(r[5]).strip() != "" else None
        mrp = int(round(float(r[6]))) if r[6] is not None and str(r[6]).strip() != "" else None
        pkg_cm = parse_pkg_dims(str(r[7] or ""))
        wt_kg = parse_weight(r[8], sku)

        if colour:
            if colour not in notice_colours[prod_slug]:
                notice_colours[prod_slug].append(colour)
            notice_colour_skus[prod_slug][(size_label, pack_qty)][colour] = sku

        key = (size_label, pack_qty)
        if key not in variants_by_prod[prod_slug]:
            variants_by_prod[prod_slug][key] = {
                "sizeLabel": size_label,
                "packQty": pack_qty,
                "sku": sku,
                "priceInr": prc,
                "compareAtInr": mrp,
                "packageCm": pkg_cm,
                "weightKg": wt_kg,
                "coreType": core_desc,
            }

    return bullets_by_prod, variants_by_prod, notice_colour_skus, notice_colours


def read_amazon_copy() -> dict[str, dict]:
    """Extract sanitized descriptions, bullets, keywords, uses & warranty from Amazon sheets."""
    out = {}
    specs = [
        ("eco-premium-chalk-board", "media_1796474196290_30c82fc0.xlsx"),
        ("eco-premium-both-side-board", "media_1796474203128_45d1401a.xlsm"),
    ]
    for slug, fn in specs:
        wb = openpyxl.load_workbook(UPLOAD_DIR / fn, data_only=True, read_only=True)
        ws = wb["Template"]
        rows = list(ws.iter_rows(values_only=True))
        keys = [str(v).strip() if v else f"c{i}" for i, v in enumerate(rows[4])]
        r = rows[7]  # Parent row with master generic copy
        d = {
            keys[i].replace("[marketplace_id=A21TJRUUN4KGV]", "").replace("[language_tag=en_IN]", ""): str(r[i]).strip()
            for i in range(min(len(keys), len(r)))
            if r[i] is not None and str(r[i]).strip() != ""
        }
        wb.close()

        bullets = [clean_autofill_text(d[f"bullet_point#{n}.value"]) for n in range(1, 6) if f"bullet_point#{n}.value" in d]
        specials = [clean_autofill_text(d[f"special_feature#{n}.value"]) for n in range(1, 6) if f"special_feature#{n}.value" in d]
        keywords = [clean_autofill_text(k) for k in d.get("generic_keyword#1.value", "").split(";") if k.strip()]
        uses = [clean_autofill_text(d[f"recommended_uses_for_product#{n}.value"]) for n in range(1, 6) if f"recommended_uses_for_product#{n}.value" in d]
        audience = [clean_autofill_text(d[f"target_audience#{n}.value"]) for n in range(1, 6) if f"target_audience#{n}.value" in d]
        out[slug] = {
            "amazonTitle": clean_autofill_text(d.get("item_name#1.value", "")),
            "description": clean_autofill_text(d.get("product_description#1.value", "")),
            "highlights": bullets,
            "specialFeatures": specials,
            "keywords": keywords,
            "recommendedUses": uses,
            "targetAudience": audience,
            "warranty": clean_autofill_text(d.get("warranty_description#1.value", "")),
            "hsnCode": d.get("external_product_information#1.value", "96100000"),
        }
    return out


def seo_bundle_for_product(p: dict, amazon_data: dict[str, dict], notice_colours_list: list[str], extra_keywords: list[str]) -> dict:
    slug = p["slug"]
    cat = p["categoryId"]
    ser = p.get("seriesId")
    name = p["name"]
    frame_label = {
        "metallic-premium": "Metallic Premium Heavy-Duty Anodized Aluminium Frame",
        "eco-premium": "Eco Premium Anodized Aluminium Frame with ABS Dual-Tone Corners",
        "deluxe-standard": "Deluxe Standard Anodized Aluminium Frame with Chrome Corners",
        "eco-regular": "Eco Regular Lightweight Anodized Aluminium Frame",
    }.get(ser or "", p.get("frame") or "Anodized Frame")

    tags: list[str] = []
    keywords: list[str] = []

    if ser:
        tags.append(ser.replace("-", " "))
    cat_tag_map = {
        "white-boards": ["whiteboard", "dry erase board", "marker board", "writing board"],
        "chalk-boards": ["chalkboard", "green board", "blackboard", "chalk writing board"],
        "double-sided-boards": ["double sided board", "two side board", "whiteboard chalkboard combo", "both side board"],
        "notice-boards": ["notice board", "pin up board", "bulletin board", "soft board", "display board"],
        "acrylic-door-cover-notice-boards": ["lockable notice board", "acrylic door notice board", "adc notice board"],
        "board-study-essentials": ["study essentials", "key hanger board", "study table", "practice board"],
        "clipboards": ["clipboard", "exam pad", "writing pad"],
        "board-stands": ["board stand", "display easel", "revolving stand"],
        "school-benches": ["school bench", "classroom desk", "institutional furniture"],
        "schedule-boards": ["schedule board", "custom planner board", "roster board"],
        "display-boards": ["display board", "grooved board", "perforated letter board"],
        "specialty-boards": ["folder display board", "specialty display board"],
    }
    tags.extend(cat_tag_map.get(cat, []))
    if p.get("magnetic"):
        tags.extend(["magnetic", "magnetic board", "accepts magnets"])
    if p.get("boardType") == "ceramic":
        tags.extend(["ceramic steel", "e3 ceramic", "porcelain enamel"])
    if p.get("doubleSided"):
        tags.append("double sided")
    if notice_colours_list:
        for c in notice_colours_list:
            tags.append(c.lower())
            keywords.append(f"{c.lower()} notice board")
            keywords.append(f"{c.lower()} pin up board")

    # Size & pack search tokens
    for sz in p.get("sizes", []):
        clean_sz = sz.replace(" x ", "x").replace(" ft", "")
        keywords.append(f"{sz.lower()} {cat.replace('-', ' ')}")
        tags.append(clean_sz)

    if slug in amazon_data:
        keywords.extend(amazon_data[slug]["keywords"])

    keywords.extend(extra_keywords)
    keywords.extend([
        f"{name.lower()}",
        f"plusmark {name.lower()}",
        f"{name.lower()} price",
        f"{name.lower()} ahmedabad",
        f"{frame_label.lower()}",
        "pan india dispatch",
        "gst invoice hsn 96100000" if cat in ("white-boards", "chalk-boards", "double-sided-boards", "notice-boards", "acrylic-door-cover-notice-boards", "schedule-boards", "display-boards", "specialty-boards") else "plusmark boards",
    ])

    # Deduplicate preserving order
    def dedup(seq):
        seen = set()
        out = []
        for s in seq:
            k = s.strip()
            if k and k.lower() not in seen:
                seen.add(k.lower())
                out.append(k)
        return out

    # Craft strong concise SEO title & description
    board_family_title = name
    size_span = f"{p['sizes'][0]} to {p['sizes'][-1]}" if len(p.get("sizes", [])) > 1 else (p["sizes"][0] if p.get("sizes") else "Custom Sizes")
    seo_title = f"{board_family_title} ({size_span}) | Plusmark"
    surf = p.get("surface") or "writing surface"
    seo_desc = (
        f"Buy {board_family_title} direct from Plusmark in {size_span}. "
        f"Built with {surf} and {frame_label}. Pack options & GST invoice with Pan-India dispatch from Ahmedabad."
    )[:160]

    return {
        "tags": dedup(tags)[:24],
        "keywords": dedup(keywords)[:40],
        "seoTitle": seo_title,
        "seoDescription": seo_desc,
    }


def main():
    catalog = json.loads(CATALOG_PATH.read_text(encoding="utf-8"))
    BACKUP_PATH.parent.mkdir(parents=True, exist_ok=True)
    BACKUP_PATH.write_text(json.dumps(catalog, indent=2, ensure_ascii=False), encoding="utf-8")

    drive_manifest = parse_drive_manifest()
    bullets_by_prod, variants_by_prod, notice_colour_skus, notice_colours = read_excel_catalog()
    amazon_data = read_amazon_copy()

    # Update series size lists to cover all sizes present across Excel + institutional range
    catalog["series"]["eco-premium"]["sizes"] = [
        "1 x 1 ft", "1 x 1.5 ft", "1 x 2 ft", "1.5 x 2 ft", "2 x 2 ft",
        "1.5 x 3 ft", "2 x 3 ft", "2 x 4 ft", "3 x 4 ft",
        "4 x 4 ft", "5 x 4 ft", "6 x 4 ft", "8 x 4 ft",
    ]
    catalog["series"]["eco-premium"]["frame"] = "Ribbed anodized aluminium frame with ABS dual-tone corners"
    catalog["series"]["metallic-premium"]["sizes"] = [
        "2 x 3 ft", "2 x 4 ft", "3 x 4 ft", "4 x 4 ft", "5 x 4 ft", "6 x 4 ft", "8 x 4 ft",
    ]

    # Ensure new products exist in catalog["products"] cleanly
    existing_slugs = {p["slug"]: p for p in catalog["products"]}

    new_products = [
        {
            "slug": "eco-premium-magnetic-board",
            "name": "Eco Premium Magnetic White Board",
            "categoryId": "white-boards",
            "seriesId": "eco-premium",
            "subcategoryIds": ["white-boards-magnetic"],
            "magnetic": True,
            "doubleSided": False,
            "sizes": list(SIZE_CODE_MAP.keys()) + EXCEL_INSTITUTIONAL_TAIL,
            "images": drive_manifest.get("eco-premium-magnetic-board", {}).get("media", [])[:4],
            "imageSource": "product",
            "videoId": None,
            "surface": "Magnetic Steel Dry-Erase Writing Face",
            "frame": "Ribbed anodized aluminium frame",
            "corners": "ABS Dual-Tone corners",
            "boardType": "magnetic",
            "surfaceKind": "marker",
            "enquiryOnly": False,
            "needsData": False,
            "published": True,
            "sourceDescription": (
                "Plusmark Eco Premium Magnetic White Board pairs a smooth magnetic dry-erase steel surface with a silver anodized aluminium frame and dual-tone ABS corners. "
                "Supports magnets, magnetic dusters and dry-erase markers across 9 sizes from 1 × 1 ft to 3 × 4 ft and larger institutional builds."
            ),
            "specs": [
                {"label": "Core", "value": "750-Density Engineered Wood / Softboard Core (No honeycomb core)"},
                {"label": "Backing", "value": "Protective rear sheet with rust-resistant finish"},
                {"label": "Mounting", "value": "Horizontal & vertical wall mount"},
                {"label": "Warranty", "value": "1-year manufacturer warranty against manufacturing defects"},
            ],
        },
        {
            "slug": "eco-premium-magnetic-chalk-board",
            "name": "Eco Premium Magnetic Chalk Board",
            "categoryId": "chalk-boards",
            "seriesId": "eco-premium",
            "subcategoryIds": ["chalk-boards-magnetic"],
            "magnetic": True,
            "doubleSided": False,
            "sizes": list(SIZE_CODE_MAP.keys()) + EXCEL_INSTITUTIONAL_TAIL,
            "images": drive_manifest.get("eco-premium-magnetic-chalk-board", {}).get("media", [])[:4],
            "imageSource": "product",
            "videoId": None,
            "surface": "Glare-Free Magnetic Chalkboard Surface",
            "frame": "Ribbed anodized aluminium frame",
            "corners": "ABS Dual-Tone corners",
            "boardType": "magnetic",
            "surfaceKind": "chalk",
            "enquiryOnly": False,
            "needsData": False,
            "published": True,
            "sourceDescription": (
                "Plusmark Eco Premium Magnetic Chalk Board combines a low-glare magnetic green chalkboard writing face with an anodized aluminium frame and ABS dual-tone corners. "
                "Ideal for classrooms, coaching centres, studios and home learning with magnet compatibility."
            ),
            "specs": [
                {"label": "Core", "value": "750-Density Engineered Wood / Softboard Core (No honeycomb core)"},
                {"label": "Visibility", "value": "Low-glare matte surface clear from all classroom angles"},
                {"label": "Mounting", "value": "Horizontal & vertical wall mount"},
                {"label": "Warranty", "value": "1-year manufacturer warranty against manufacturing defects"},
            ],
        },
        {
            "slug": "deluxe-key-hanger-board",
            "name": "Deluxe Standard Key Hanger Board",
            "categoryId": "board-study-essentials",
            "seriesId": None,
            "frameSeries": "deluxe-standard",
            "frameGroupKey": "key-hanger-board",
            "subcategoryIds": [],
            "magnetic": False,
            "doubleSided": False,
            "sizes": ["15 Keys", "20 Keys", "30 Keys", "50 Keys", "100 Keys"],
            "images": drive_manifest.get("deluxe-key-hanger-board", {}).get("media", []),
            "imageSource": "product",
            "videoId": None,
            "surface": "Lockable key hook panel with numbered tags",
            "frame": "Deluxe anodized aluminium frame with chrome corners",
            "corners": "Electroplated chrome corners",
            "boardType": "n/a",
            "surfaceKind": "other",
            "enquiryOnly": True,
            "needsData": False,
            "published": True,
            "sourceDescription": (
                "Plusmark Deluxe Standard Key Hanger Board secures 15 to 100 keys inside an anodized aluminium lockable cabinet for offices, hotels, schools, hostels and facilities."
            ),
            "specs": [
                {"label": "Capacities", "value": "15 Keys, 20 Keys, 30 Keys, 50 Keys, 100 Keys"},
                {"label": "Locking", "value": "Key-locked front door"},
                {"label": "Frame", "value": "Deluxe anodized aluminium with chrome corners"},
            ],
        },
    ]

    for np in new_products:
        if np["slug"] not in existing_slugs:
            catalog["products"].append(np)
            existing_slugs[np["slug"]] = np

    # Enrich ALL products in catalog["products"]
    board_cats = {
        "white-boards", "chalk-boards", "double-sided-boards", "notice-boards",
        "acrylic-door-cover-notice-boards", "schedule-boards", "display-boards", "specialty-boards"
    }

    for p in catalog["products"]:
        slug = p["slug"]
        cat = p["categoryId"]

        # Map frameGroupKey & frameSeries for 4-frame switching across board families
        if slug in ("key-hanger-board", "deluxe-key-hanger-board"):
            p["frameGroupKey"] = "key-hanger-board"
            p["frameSeries"] = "deluxe-standard" if "deluxe" in slug else "eco-premium"
            if slug == "key-hanger-board":
                p["sizes"] = ["15 Keys", "20 Keys", "30 Keys", "50 Keys", "100 Keys"]
                p["frame"] = "Eco anodized aluminium frame with ABS dual-tone corners"
                p["corners"] = "ABS Dual-Tone corners"
        elif cat == "white-boards" and p.get("seriesId"):
            p["frameGroupKey"] = f"white-board--{p.get('boardType', 'non-magnetic')}"
            p["frameSeries"] = p["seriesId"]
        elif cat == "chalk-boards" and p.get("seriesId"):
            p["frameGroupKey"] = f"chalk-board--{p.get('boardType', 'non-magnetic')}"
            p["frameSeries"] = p["seriesId"]
        elif cat == "notice-boards" and p.get("seriesId"):
            p["frameGroupKey"] = "notice-board--pin-up"
            p["frameSeries"] = p["seriesId"]
        elif cat == "double-sided-boards" and p.get("seriesId"):
            p["frameGroupKey"] = "double-sided-board"
            p["frameSeries"] = p["seriesId"]
        elif cat == "acrylic-door-cover-notice-boards" and p.get("seriesId"):
            door_kind = "double-door" if "double" in slug else "single-door"
            p["frameGroupKey"] = f"adc-notice-board--{door_kind}"
            p["frameSeries"] = p["seriesId"]

        if cat in board_cats:
            p["hsnCode"] = "96100000"
            p["gstRatePercent"] = 12
        else:
            p.setdefault("hsnCode", None)
            p.setdefault("gstRatePercent", 12)

        # Attach Drive media to catalog product record (primary gallery)
        dmedia = drive_manifest.get(slug)
        if dmedia:
            if dmedia.get("media"):
                p["images"] = dmedia["media"]
                p["imageSource"] = "product"
            if dmedia.get("aPlusMedia"):
                p["aPlusMedia"] = dmedia["aPlusMedia"]

        # Update ECO & Metallic sizes & variantData from Excel spreadsheets
        vmap = variants_by_prod.get(slug)
        if vmap:
            excel_sizes_order = [s for s in SIZE_CODE_MAP if any(k[0] == s for k in vmap)]
            extra_tail = [s for s in EXCEL_INSTITUTIONAL_TAIL if s not in excel_sizes_order]
            p["sizes"] = excel_sizes_order + extra_tail

            variant_list = []
            for sz in p["sizes"]:
                # Check which pack quantities exist in Excel for this size
                packs_for_sz = sorted(k[1] for k in vmap if k[0] == sz)
                if not packs_for_sz:
                    # Institutional larger size (4x4..8x4): single Price on request
                    variant_list.append({
                        "sizeLabel": sz,
                        "packQty": 1,
                        "priceInr": None,
                        "compareAtInr": None,
                        "coreType": "Particle Wood / Honeycomb Institutional Core",
                    })
                    continue

                for pq in packs_for_sz:
                    vd = dict(vmap[(sz, pq)])
                    if slug in notice_colour_skus and (sz, pq) in notice_colour_skus[slug]:
                        vd["colourSkus"] = notice_colour_skus[slug][(sz, pq)]
                    variant_list.append(vd)
            p["variantData"] = variant_list

            if slug in notice_colours:
                p["colours"] = notice_colours[slug]

        # Any product with Excel SKU pricing is immediately orderable online
        if vmap and any(vd.get("priceInr") is not None for vd in vmap.values()):
            p["enquiryOnly"] = False
            p["needsData"] = False

        # Merge highlights / Amazon rich copy / specs
        highlights = list(bullets_by_prod.get(slug, []))
        if slug in amazon_data:
            amz = amazon_data[slug]
            p["sourceDescription"] = amz["description"]
            highlights = amz["highlights"]
            p["warranty"] = amz["warranty"]
            p["recommendedUses"] = amz["recommendedUses"]
            p["targetAudience"] = amz["targetAudience"]
            if amz["specialFeatures"]:
                existing_spec_labels = {s["label"].lower() for s in p.get("specs", [])}
                if "warranty" not in existing_spec_labels and amz["warranty"]:
                    p.setdefault("specs", []).append({"label": "Warranty", "value": amz["warranty"]})
                if "ideal for" not in existing_spec_labels and amz["recommendedUses"]:
                    p.setdefault("specs", []).append({"label": "Ideal for", "value": ", ".join(amz["recommendedUses"])})
        elif vmap:
            # Add rich spec & copy from Excel core / frame / bullets
            if "notice-board" in slug:
                p["colours"] = notice_colours.get(slug, p.get("colours", []))
                if p["seriesId"] == "eco-premium":
                    p["surface"] = "Super Fine Velvet Pin-Up Cloth Surface"
                    p["sourceDescription"] = (
                        "Plusmark Eco Premium Notice Board is built with a soft pin-friendly cushion core and super fine velvet fabric in Blue, Green and Maroon, "
                        "framed in anodized aluminium with ABS dual-tone corners for offices, schools, hostels and notice corridors."
                    )
                else:
                    p["surface"] = "Premium 2 mm Blazer Cloth Pin-Up Surface"
                    p["sourceDescription"] = (
                        "Plusmark Metallic Premium Notice Board features heavy-duty anodized aluminium framing with signature Dual-Tone corners and a 2 mm blazer cloth surface "
                        "built for repeated daily pinning in schools, institutions and corporate spaces."
                    )
            elif slug == "eco-premium-white-board":
                p["surface"] = "High Gloss Marker Grade HPL Sheet"
                p["sourceDescription"] = (
                    "Plusmark Eco Premium Non-Magnetic White Board features a smooth high-gloss marker-grade laminate surface for effortless dry-erase writing without ghosting. "
                    "Constructed with a ribbed silver anodized aluminium frame, dual-tone ABS safety corners and a rigid 750-density engineered wood / particle wood core (no honeycomb core)."
                )
            p["warranty"] = "1-year manufacturer warranty against manufacturing defects."

        if highlights:
            p["highlights"] = highlights

        if slug == "eco-premium-white-board":
            extra_kw = [
                "non magnetic whiteboard", "single sided whiteboard", "office whiteboard", "teaching board",
                "study whiteboard", "kids whiteboard", "wall mount whiteboard", "1 x 1 feet whiteboard",
                "2 x 3 feet whiteboard", "3 x 4 feet whiteboard", "marker writing board", "750 density wood base board",
            ]
        elif "notice-board" in slug:
            extra_kw = [
                "velvet notice board", "pin up notice board", "blazer cloth pin board", "softboard notice board",
                "bulletin board for office", "school notice board", "wall mount pin board",
            ]
        elif "magnetic" in slug:
            extra_kw = [
                "magnetic writing board", "magnetic whiteboard", "magnetic green chalkboard",
                "accepts magnets", "classroom magnetic board", "planning magnetic board",
            ]
        elif "ceramic" in slug:
            extra_kw = [
                "ceramic steel board", "e3 ceramic writing board", "porcelain enamel whiteboard",
                "scratch resistant whiteboard", "heavy duty ceramic board",
            ]
        else:
            extra_kw = []

        # Ensure chalk, double-sided, and notice surfaces never inherit an inverted whiteboard/melamine default
        if "both-side" in slug:
            p["surface"] = "High Gloss Whiteboard + Matte Green Chalkboard"
        elif "ceramic-chalk" in slug:
            p["surface"] = "P3 Vitreous Enamel Green Ceramic Steel"
        elif "magnetic-chalk" in slug:
            p["surface"] = "Magnetic Glare-Free Green Chalk Surface"
        elif p.get("surfaceKind") == "chalk" or "chalk-board" in slug:
            p["surface"] = "Glare-Free Matte Green Chalk Surface"
        elif "adc-notice-board" in slug:
            p["surface"] = "Softboard Pin-Up Cloth inside Lockable Acrylic Door"
        elif "notice-board" in slug and p.get("seriesId") in ("eco-regular", "deluxe-standard"):
            p["surface"] = "Softboard Pin-Up Surface with Velvet Cloth"

        seo = seo_bundle_for_product(p, amazon_data, p.get("colours", []), extra_kw)
        p["tags"] = seo["tags"]
        p["keywords"] = seo["keywords"]
        p["seoTitle"] = seo["seoTitle"]
        p["seoDescription"] = seo["seoDescription"]

    # Share verified ceramic chalk Drive photography with deluxe-standard-ceramic-chalk-board
    # (which has no Cloudinary file yet) so zero catalog products return broken 404 hero images.
    ceramic_chalk_drive = drive_manifest.get("metallic-premium-ceramic-chalk-board")
    if ceramic_chalk_drive and ceramic_chalk_drive.get("media"):
        for p in catalog["products"]:
            if p["slug"] == "deluxe-standard-ceramic-chalk-board" and not p.get("images"):
                p["images"] = [ceramic_chalk_drive["media"][0]]
                drive_manifest.setdefault(p["slug"], {
                    "media": ceramic_chalk_drive["media"][:4],
                    "aPlusMedia": ceramic_chalk_drive.get("aPlusMedia", []),
                    "bySize": {},
                    "byPack": {},
                    "byColour": {},
                })

    CATALOG_PATH.write_text(json.dumps(catalog, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    MEDIA_MANIFEST_PATH.write_text(json.dumps(drive_manifest, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")

    # Summary stats
    total_prods = len(catalog["products"])
    excel_prods = sum(1 for p in catalog["products"] if "variantData" in p)
    priced_skus = sum(
        (len(vd["colourSkus"]) if "colourSkus" in vd else 1)
        for p in catalog["products"]
        for vd in p.get("variantData", [])
        if vd.get("priceInr") is not None
    )
    drive_linked = sum(1 for p in catalog["products"] if any(img.startswith("gdrive:") for img in p.get("images", [])))
    print(f"Catalog updated: {total_prods} products ({excel_prods} enriched from Excel, {priced_skus} priced SKUs, {drive_linked} products with Drive photos).")


if __name__ == "__main__":
    main()
