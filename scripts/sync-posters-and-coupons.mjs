#!/usr/bin/env node
/**
 * Uploads all poster assets in `public/images/plusmark/posters` into Supabase Storage (`product-media/posters/...`),
 * syncs `hero_config` & `mid_banner_config` into `site_content`, and ensures promo coupon `BOARD10` is active.
 *
 * Usage:
 *   node scripts/sync-posters-and-coupons.mjs           # dry-run summary
 *   node scripts/sync-posters-and-coupons.mjs --apply   # uploads assets & updates Supabase
 */
import { createClient } from "@supabase/supabase-js";
import { build } from "esbuild";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import process from "node:process";

const ROOT = process.cwd();
const apply = process.argv.includes("--apply");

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

function walkFiles(dir) {
  if (!existsSync(dir)) return [];
  const out = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) out.push(...walkFiles(full));
    else out.push(full);
  }
  return out;
}

async function loadHeroConfigModule() {
  mkdirSync(resolve(ROOT, ".work"), { recursive: true });
  const out = resolve(ROOT, ".work/sync-posters.bundle.mjs");
  await build({
    stdin: {
      contents: `export * from "./src/lib/hero-content.ts";`,
      resolveDir: ROOT,
      loader: "ts"
    },
    bundle: true,
    format: "esm",
    platform: "node",
    outfile: out,
    alias: { "@": resolve(ROOT, "src") },
    logLevel: "error"
  });
  const mod = await import(pathToFileURL(out).href + "?t=" + Date.now());
  rmSync(out, { force: true });
  return mod;
}

async function main() {
  const env = loadEnv();
  const url = (env.SUPABASE_URL || env.NEXT_PUBLIC_SUPABASE_URL || "").trim();
  const key = (env.SUPABASE_SECRET_KEY || env.SUPABASE_SERVICE_ROLE_KEY || "").trim();

  const posterDir = resolve(ROOT, "public/images/plusmark/posters");
  const files = walkFiles(posterDir).filter((f) => f.toLowerCase().endsWith(".webp"));
  const { buildDefaultHeroConfig, buildDefaultMidBannerConfig } = await loadHeroConfigModule();
  const heroConfig = buildDefaultHeroConfig();
  const midBannerConfig = buildDefaultMidBannerConfig();

  console.log(
    `Prepared ${files.length} WebP posters, hero_config (${heroConfig.slides.length} slides), mid_banner_config (${midBannerConfig.slides.length} slides), and BOARD10 coupon.`
  );

  if (!apply) {
    console.log("Dry-run only. Re-run with --apply to push to Supabase.");
    return;
  }

  if (!url || !key) {
    console.error("Missing SUPABASE_URL or SUPABASE_SECRET_KEY.");
    process.exit(1);
  }

  const supabase = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

  // 1. Upload all 52 poster WebPs into product-media bucket under posters/...
  let uploaded = 0;
  for (const abs of files) {
    const rel = relative(posterDir, abs).replace(/\\/g, "/");
    const storagePath = `posters/${rel}`;
    const body = readFileSync(abs);
    const { error } = await supabase.storage
      .from("product-media")
      .upload(storagePath, body, { contentType: "image/webp", upsert: true });
    if (error) throw new Error(`storage.upload(${storagePath}): ${error.message}`);
    uploaded += 1;
  }
  console.log(`Uploaded ${uploaded} WebP posters to product-media/posters/...`);

  // 2. Sync hero_config & mid_banner_config into site_content
  const now = new Date().toISOString();
  const { error: scErr } = await supabase.from("site_content").upsert(
    [
      { key: "hero_config", value: heroConfig, updated_at: now },
      { key: "mid_banner_config", value: midBannerConfig, updated_at: now }
    ],
    { onConflict: "key" }
  );
  if (scErr) throw new Error(`site_content.upsert: ${scErr.message}`);
  console.log("Synced hero_config and mid_banner_config to site_content.");

  // 3. Upsert active BOARD10 coupon (10% off Whiteboards)
  const { data: existingCoupon } = await supabase
    .from("coupons")
    .select("id")
    .eq("code", "BOARD10")
    .maybeSingle();

  if (existingCoupon?.id) {
    const { error: cErr } = await supabase
      .from("coupons")
      .update({
        description: "10% off all whiteboards",
        kind: "percent",
        value: 10,
        min_order_inr: 0,
        audience: "all",
        category_ids: ["white-boards"],
        active: true
      })
      .eq("id", existingCoupon.id);
    if (cErr) throw new Error(`coupons.update(BOARD10): ${cErr.message}`);
    console.log("Updated active BOARD10 coupon (10% off white-boards).");
  } else {
    const { error: cErr } = await supabase.from("coupons").insert({
      code: "BOARD10",
      description: "10% off all whiteboards",
      kind: "percent",
      value: 10,
      min_order_inr: 0,
      starts_at: now,
      audience: "all",
      category_ids: ["white-boards"],
      per_user_limit: 10,
      active: true
    });
    if (cErr) throw new Error(`coupons.insert(BOARD10): ${cErr.message}`);
    console.log("Created active BOARD10 coupon (10% off white-boards).");
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
