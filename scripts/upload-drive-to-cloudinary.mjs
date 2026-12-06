#!/usr/bin/env node
/**
 * Migrates Google Drive catalog assets (`gdrive:<FILE_ID>`) referenced in
 * `src/data/drive-media-manifest.json` and `src/data/catalog.json` to Cloudinary.
 *
 * Usage:
 *   node scripts/upload-drive-to-cloudinary.mjs            # plan / count only
 *   node scripts/upload-drive-to-cloudinary.mjs --apply    # download + upload to Cloudinary
 *   node scripts/upload-drive-to-cloudinary.mjs --apply --rewire
 *                                                          # also rewrite manifest & catalog.json IDs
 */
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import process from "node:process";

const ROOT = process.cwd();
const MANIFEST_PATH = resolve(ROOT, "src/data/drive-media-manifest.json");
const CATALOG_PATH = resolve(ROOT, "src/data/catalog.json");
const MAP_PATH = resolve(ROOT, "scripts/drive-cloudinary-map.json");

const apply = process.argv.includes("--apply");
const rewire = process.argv.includes("--rewire");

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

function collectDriveTargets(manifest) {
  /** @type {Map<string, { driveId: string, folder: string, slug: string }>} */
  const targets = new Map();
  const addId = (rawId, slug, kind) => {
    if (typeof rawId !== "string" || !rawId.startsWith("gdrive:")) return;
    if (targets.has(rawId)) return;
    targets.set(rawId, {
      driveId: rawId.slice("gdrive:".length),
      slug,
      folder: kind === "aplus" ? `plusmark/aplus/${slug}` : `plusmark/products/${slug}`
    });
  };

  for (const [slug, entry] of Object.entries(manifest)) {
    for (const id of entry.media ?? []) addId(id, slug, "product");
    for (const id of entry.aPlusMedia ?? []) addId(id, slug, "aplus");
    for (const list of Object.values(entry.bySize ?? {})) {
      for (const id of list ?? []) addId(id, slug, "product");
    }
    for (const id of Object.values(entry.byPack ?? {})) addId(id, slug, "product");
    for (const cEntry of Object.values(entry.byColour ?? {})) {
      for (const id of cEntry.default ?? []) addId(id, slug, "product");
      for (const list of Object.values(cEntry.bySize ?? {})) {
        for (const id of list ?? []) addId(id, slug, "product");
      }
    }
  }
  return targets;
}

function cloudinarySignature(params, apiSecret) {
  const sorted = Object.keys(params)
    .filter((k) => params[k] !== undefined && params[k] !== "")
    .sort()
    .map((k) => `${k}=${params[k]}`)
    .join("&");
  return createHash("sha1").update(sorted + apiSecret).digest("hex");
}

async function uploadOne(cfg, item) {
  const srcUrl = `https://lh3.googleusercontent.com/d/${item.driveId}=w1600`;
  const imgRes = await fetch(srcUrl);
  if (!imgRes.ok) {
    throw new Error(`Drive fetch HTTP ${imgRes.status} for ${item.driveId}`);
  }
  const bytes = Buffer.from(await imgRes.arrayBuffer());
  const contentType = imgRes.headers.get("content-type") || "image/jpeg";
  const timestamp = String(Math.floor(Date.now() / 1000));
  const publicId = `${item.folder}/${item.driveId}`;
  const signParams = { overwrite: "false", public_id: publicId, timestamp };
  const signature = cloudinarySignature(signParams, cfg.apiSecret);

  const form = new FormData();
  form.set("file", new Blob([bytes], { type: contentType }), `${item.driveId}.jpg`);
  form.set("public_id", publicId);
  form.set("overwrite", "false");
  form.set("timestamp", timestamp);
  form.set("api_key", cfg.apiKey);
  form.set("signature", signature);

  const upRes = await fetch(`https://api.cloudinary.com/v1_1/${cfg.cloud}/image/upload`, {
    method: "POST",
    body: form
  });
  const json = await upRes.json();
  if (!upRes.ok) {
    throw new Error(json?.error?.message || `Cloudinary HTTP ${upRes.status}`);
  }
  return json.public_id;
}

function rewriteStrings(obj, map) {
  if (typeof obj === "string") return map[obj] ?? obj;
  if (Array.isArray(obj)) return obj.map((item) => rewriteStrings(item, map));
  if (obj && typeof obj === "object") {
    const out = {};
    for (const [k, v] of Object.entries(obj)) out[k] = rewriteStrings(v, map);
    return out;
  }
  return obj;
}

async function main() {
  const env = loadEnv();
  const cfg = {
    cloud: (env.CLOUDINARY_CLOUD_NAME || env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME || "").trim(),
    apiKey: (env.CLOUDINARY_API_KEY || "").trim(),
    apiSecret: (env.CLOUDINARY_API_SECRET || "").trim()
  };

  const manifest = JSON.parse(readFileSync(MANIFEST_PATH, "utf8"));
  const targets = collectDriveTargets(manifest);
  const map = existsSync(MAP_PATH) ? JSON.parse(readFileSync(MAP_PATH, "utf8")) : {};
  const pending = [...targets.entries()].filter(([rawId]) => !map[rawId]);

  console.log(`Drive media targets: ${targets.size} unique files (${Object.keys(map).length} already mapped, ${pending.length} pending).`);
  console.log(`Cloudinary cloud: ${cfg.cloud || "(unset)"} | API key set: ${Boolean(cfg.apiKey && cfg.apiSecret)}`);

  if (!apply) {
    console.log("Plan mode only. Run with --apply when CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET are set.");
    return;
  }
  if (!cfg.cloud || !cfg.apiKey || !cfg.apiSecret) {
    console.error("Missing CLOUDINARY_CLOUD_NAME / CLOUDINARY_API_KEY / CLOUDINARY_API_SECRET.");
    process.exit(1);
  }

  let uploaded = 0;
  for (const [rawId, item] of pending) {
    const cldId = await uploadOne(cfg, item);
    map[rawId] = cldId;
    uploaded++;
    if (uploaded % 10 === 0 || uploaded === pending.length) {
      writeFileSync(MAP_PATH, JSON.stringify(map, null, 2) + "\n", "utf8");
      console.log(`Uploaded ${uploaded}/${pending.length} (${cldId})`);
    }
  }
  writeFileSync(MAP_PATH, JSON.stringify(map, null, 2) + "\n", "utf8");

  if (rewire) {
    const nextManifest = rewriteStrings(manifest, map);
    writeFileSync(MANIFEST_PATH, JSON.stringify(nextManifest, null, 2) + "\n", "utf8");
    const catalog = JSON.parse(readFileSync(CATALOG_PATH, "utf8"));
    const nextCatalog = rewriteStrings(catalog, map);
    writeFileSync(CATALOG_PATH, JSON.stringify(nextCatalog, null, 2) + "\n", "utf8");
    console.log("Rewired src/data/drive-media-manifest.json and src/data/catalog.json to Cloudinary public IDs.");
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
