#!/usr/bin/env python3
"""
Downloads all active Google Drive (`gdrive:<ID>`) and Cloudinary product/category/brand photos,
normalizes them to crisp WebP (<=1400px, quality=84), writes them into:
  public/images/plusmark/media/drive/<ID>.webp
  public/images/plusmark/media/cloud/<rel>.webp
and records verified local edge paths in `.work/media-migration-map.json`.
"""
import concurrent.futures
import io
import json
import os
import re
import time
import urllib.error
import urllib.request
from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
MANIFEST_PATH = ROOT / "src/data/drive-media-manifest.json"
CATALOG_PATH = ROOT / "src/data/catalog.json"
LOCAL_ASSETS_PATH = ROOT / "src/lib/local-assets.ts"
OUT_DRIVE = ROOT / "public/images/plusmark/media/drive"
OUT_CLOUD = ROOT / "public/images/plusmark/media/cloud"
MAP_OUT = ROOT / ".work/media-migration-map.json"
CLOUDINARY_CLOUD = "drt0rpkn2"

OUT_DRIVE.mkdir(parents=True, exist_ok=True)
OUT_CLOUD.mkdir(parents=True, exist_ok=True)
(ROOT / ".work").mkdir(parents=True, exist_ok=True)


def load_env():
    env = dict(os.environ)
    for fname in [".env.local", ".env"]:
        p = ROOT / fname
        if not p.exists():
            continue
        for line in p.read_text(encoding="utf-8").splitlines():
            line = line.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            k, v = line.split("=", 1)
            k = k.strip()
            v = v.strip().strip('"').strip("'")
            if k and k not in env:
                env[k] = v
    return env


def collect_targets():
    drive_ids = set()
    cloud_ids = {"plusmark/plusmark-logo"}

    def inspect_val(val):
        if not isinstance(val, str) or not val.strip():
            return
        v = val.strip()
        if v.startswith("gdrive:"):
            drive_ids.add(v[7:].strip())
        elif v.startswith("/") or v.startswith("http://") or v.startswith("https://"):
            return
        elif not v.startswith("plusmark/videos/"):
            cloud_ids.add(v)

    manifest = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
    for entry in manifest.values():
        for v in entry.get("media") or []:
            inspect_val(v)
        for v in entry.get("aPlusMedia") or []:
            inspect_val(v)
        for arr in (entry.get("bySize") or {}).values():
            for v in arr or []:
                inspect_val(v)
        for v in (entry.get("byPack") or {}).values():
            inspect_val(v)
        for c in (entry.get("byColour") or {}).values():
            for v in c.get("default") or []:
                inspect_val(v)
            for arr in (c.get("bySize") or {}).values():
                for v in arr or []:
                    inspect_val(v)

    catalog = json.loads(CATALOG_PATH.read_text(encoding="utf-8"))
    for c in catalog.get("categories") or []:
        inspect_val(c.get("image"))
        for sub in c.get("subcategories") or []:
            inspect_val(sub.get("image"))
    for p in catalog.get("products") or []:
        for v in p.get("images") or []:
            inspect_val(v)
        for v in p.get("aPlusMedia") or []:
            inspect_val(v)

    la_text = LOCAL_ASSETS_PATH.read_text(encoding="utf-8")
    for m in re.finditer(r'"([a-z0-9-]+)"\s*:\s*\["([^"]+)"\]', la_text):
        val = m.group(2)
        if not val.startswith("/"):
            cloud_ids.add(f"plusmark/products/{val}")

    # Also query live Supabase product_media / categories / series for any extra custom IDs
    env = load_env()
    sb_url = env.get("NEXT_PUBLIC_SUPABASE_URL", "").strip()
    anon = env.get("NEXT_PUBLIC_SUPABASE_ANON_KEY", "").strip()
    if sb_url and anon:
        headers = {"apikey": anon, "Authorization": f"Bearer {anon}"}
        for endpoint in [
            "/rest/v1/product_media?select=public_id&limit=1000",
            "/rest/v1/categories?select=image&limit=200",
            "/rest/v1/series?select=image&limit=100",
        ]:
            try:
                req = urllib.request.Request(sb_url + endpoint, headers=headers)
                with urllib.request.urlopen(req, timeout=12) as res:
                    rows = json.loads(res.read().decode("utf-8"))
                    for row in rows:
                        inspect_val(row.get("public_id") or row.get("image"))
            except Exception:
                pass

    return sorted(drive_ids), sorted(cloud_ids)


def fetch_and_convert(urls, out_path: Path):
    if out_path.exists() and out_path.stat().st_size > 250:
        return True, out_path.stat().st_size, "cached"

    last_err = None
    for url in urls:
        for attempt in range(2):
            try:
                req = urllib.request.Request(
                    url,
                    headers={"User-Agent": "Mozilla/5.0", "Accept": "image/*,*/*;q=0.8"},
                )
                with urllib.request.urlopen(req, timeout=18) as resp:
                    raw = resp.read()
                im = Image.open(io.BytesIO(raw))
                if max(im.size) > 1400:
                    im.thumbnail((1400, 1400), Image.Resampling.LANCZOS)
                if im.mode in ("RGBA", "LA") or (im.mode == "P" and "transparency" in im.info):
                    im = im.convert("RGBA")
                else:
                    im = im.convert("RGB")
                out_path.parent.mkdir(parents=True, exist_ok=True)
                buf = io.BytesIO()
                im.save(buf, format="WEBP", quality=84, method=4)
                data = buf.getvalue()
                out_path.write_bytes(data)
                return True, len(data), "downloaded"
            except Exception as exc:
                last_err = str(exc)
                time.sleep(0.25 * (attempt + 1))
    return False, 0, last_err or "failed"


def main():
    drive_ids, cloud_ids = collect_targets()
    print(f"Discovered {len(drive_ids)} Drive IDs and {len(cloud_ids)} Cloudinary IDs.")

    jobs = []
    for fid in drive_ids:
        out_file = OUT_DRIVE / f"{fid}.webp"
        rel_web = f"/images/plusmark/media/drive/{fid}.webp"
        urls = [
            f"https://lh3.googleusercontent.com/d/{fid}=w1400",
            f"https://drive.google.com/uc?export=view&id={fid}",
        ]
        jobs.append((f"gdrive:{fid}", rel_web, out_file, urls))

    for cid in cloud_ids:
        clean_rel = cid.removeprefix("plusmark/")
        out_file = OUT_CLOUD / f"{clean_rel}.webp"
        rel_web = f"/images/plusmark/media/cloud/{clean_rel}.webp"
        urls = [
            f"https://res.cloudinary.com/{CLOUDINARY_CLOUD}/image/upload/w_1400,c_limit,q_auto/{cid}",
        ]
        jobs.append((cid, rel_web, out_file, urls))

    mapping = {}
    failed = []
    stats = {"cached": 0, "downloaded": 0, "total_bytes": 0}

    with concurrent.futures.ThreadPoolExecutor(max_workers=20) as pool:
        futs = {pool.submit(fetch_and_convert, job[3], job[2]): job for job in jobs}
        done = 0
        for fut in concurrent.futures.as_completed(futs):
            orig_id, rel_web, _out_file, _urls = futs[fut]
            ok, nbytes, status = fut.result()
            done += 1
            if ok:
                mapping[orig_id] = rel_web
                stats[status] = stats.get(status, 0) + 1
                stats["total_bytes"] += nbytes
            else:
                failed.append({"id": orig_id, "reason": status})
            if done % 150 == 0 or done == len(jobs):
                print(f"Progress {done}/{len(jobs)} | ok={len(mapping)} fail={len(failed)} totalMB={stats['total_bytes']/1024/1024:.2f}")

    MAP_OUT.write_text(
        json.dumps({"mapping": mapping, "failed": failed, "stats": stats}, indent=2),
        encoding="utf-8",
    )
    print(f"Done. Mapped {len(mapping)}/{len(jobs)} images ({stats['total_bytes']/1024/1024:.2f} MB). Failures: {len(failed)}.")
    if failed:
        print("Sample failures:", failed[:10])


if __name__ == "__main__":
    main()
