#!/usr/bin/env node
/**
 * Uploads all optimized `.webp` catalog assets from `public/images/plusmark/media/...`
 * into Supabase Storage (`product-media/media/...`) and optionally rewrites
 * `src/data/drive-media-manifest.json` & `src/data/catalog.json` to canonical edge paths.
 *
 * Usage:
 *   node scripts/sync-media-to-supabase.mjs            # dry-run verification
 *   node scripts/sync-media-to-supabase.mjs --rewire   # rewrite JSON manifests only
 *   node scripts/sync-media-to-supabase.mjs --apply    # upload all WebPs to Supabase Storage
 */
import { createClient } from "@supabase/supabase-js";
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import process from "node:process";

const ROOT = process.cwd();
const apply = process.argv.includes("--apply");
const rewire = process.argv.includes("--rewire");
const MEDIA_ROOT = resolve(ROOT, "public/images/plusmark/media");
const MAP_PATH = resolve(ROOT, ".work/media-migration-map.json");
const MANIFEST_PATH = resolve(ROOT, "src/data/drive-media-manifest.json");
const CATALOG_PATH = resolve(ROOT, "src/data/catalog.json");

function loadEnv() {
  const env = { ...process.env };
  for (const file of [".env.local", ".env"]) {
    const abs = resolve(ROOT, file);
    if (!existsSync(abs)) continue;
    for (const line of readFileSync(abs, "utf8").split(/\r?\n/)) {
      const m = /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/.exec(line);
      if (!m || line.trim().startsWith("#")) continue;
      if (!env[m[1]]) env[m[1]] = m[2].replace(/^["']|["']$/g, "").trim();
    }
  }
  return env;
}

function walkWebp(dir) {
  if (!existsSync(dir)) return [];
  const out = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) out.push(...walkWebp(full));
    else if (full.toLowerCase().endsWith(".webp")) out.push(full);
  }
  return out;
}

function rewriteValues(node, map) {
  if (typeof node === "string") return map[node] ?? node;
  if (Array.isArray(node)) return node.map((v) => rewriteValues(v, map));
  if (node && typeof node === "object") {
    const next = {};
    for (const [k, v] of Object.entries(node)) next[k] = rewriteValues(v, map);
    return next;
  }
  return node;
}

async function main() {
  const files = walkWebp(MEDIA_ROOT);
  let totalBytes = 0;
  let maxBytes = 0;
  for (const f of files) {
    const sz = statSync(f).size;
    totalBytes += sz;
    if (sz > maxBytes) maxBytes = sz;
  }
  console.log(`Prepared ${files.length} WebP media files (${(totalBytes / 1024 / 1024).toFixed(2)} MB, max=${(maxBytes / 1024).toFixed(1)} KB).`);
  if (maxBytes > 5 * 1024 * 1024) {
    throw new Error(`File exceeds Supabase product-media 5MB bucket limit (${maxBytes} bytes).`);
  }

  if (rewire) {
    if (!existsSync(MAP_PATH)) throw new Error(`Missing map file: ${MAP_PATH}`);
    const { mapping } = JSON.parse(readFileSync(MAP_PATH, "utf8"));
    const manifest = JSON.parse(readFileSync(MANIFEST_PATH, "utf8"));
    const catalog = JSON.parse(readFileSync(CATALOG_PATH, "utf8"));
    writeFileSync(MANIFEST_PATH, JSON.stringify(rewriteValues(manifest, mapping), null, 2) + "\n", "utf8");
    writeFileSync(CATALOG_PATH, JSON.stringify(rewriteValues(catalog, mapping), null, 2) + "\n", "utf8");
    console.log(`Rewrote manifest & catalog.json using ${Object.keys(mapping).length} verified edge paths.`);
  }

  if (!apply) {
    if (!rewire) console.log("Dry-run only. Pass --rewire and/or --apply.");
    return;
  }

  const env = loadEnv();
  const url = (env.SUPABASE_URL || env.NEXT_PUBLIC_SUPABASE_URL || "").trim();
  const key = (env.SUPABASE_SECRET_KEY || env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
  if (!url || !key) {
    throw new Error("Missing SUPABASE_URL or SUPABASE_SECRET_KEY / SUPABASE_SERVICE_ROLE_KEY.");
  }

  const supabase = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const CONCURRENCY = 12;
  let idx = 0;
  let uploaded = 0;

  async function worker() {
    while (idx < files.length) {
      const abs = files[idx++];
      const rel = relative(MEDIA_ROOT, abs).replace(/\\/g, "/");
      const storagePath = `media/${rel}`;
      const body = readFileSync(abs);
      let lastErr = null;
      for (let attempt = 0; attempt < 2; attempt++) {
        const { error } = await supabase.storage
          .from("product-media")
          .upload(storagePath, body, { contentType: "image/webp", upsert: true });
        if (!error) {
          lastErr = null;
          break;
        }
        lastErr = error.message;
      }
      if (lastErr) throw new Error(`storage.upload(${storagePath}): ${lastErr}`);
      uploaded += 1;
      if (uploaded % 200 === 0 || uploaded === files.length) {
        console.log(`Uploaded ${uploaded}/${files.length} WebP media files to product-media/media/...`);
      }
    }
  }

  await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));
  console.log(`Supabase Storage upload complete: ${uploaded} WebPs in product-media/media/...`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
