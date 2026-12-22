import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

const ROOT = process.cwd();
const BACKUP_DIR = path.join(ROOT, ".work", "admin-build-backup");

// Storefront-only routes live on the static `plusmark-storefront` Cloudflare Assets deployment.
// Moving them out while building `plusmark-admin` keeps the OpenNext Worker slim and well
// within Cloudflare Workers CPU/memory limits (prevents Error 1102).
const STOREFRONT_ONLY_ROUTES = [
  { rel: "src/app/(storefront)", name: "app-storefront" },
  { rel: "src/app/merchant-feed.xml", name: "app-merchant-feed" },
  { rel: "src/app/sitemap.ts", name: "app-sitemap-ts" }
];

function moveEntry(from, to) {
  fs.mkdirSync(path.dirname(to), { recursive: true });
  try {
    fs.renameSync(from, to);
  } catch (err) {
    if (err && (err.code === "EXDEV" || err.code === "EPERM" || err.code === "EBUSY")) {
      fs.cpSync(from, to, { recursive: true });
      fs.rmSync(from, { recursive: true, force: true });
    } else {
      throw err;
    }
  }
}

const moved = [];

function restoreRoutes() {
  for (const entry of [...moved].reverse()) {
    if (fs.existsSync(entry.backup) && !fs.existsSync(entry.original)) {
      moveEntry(entry.backup, entry.original);
    }
  }
  moved.length = 0;
  try {
    fs.rmSync(BACKUP_DIR, { recursive: true, force: true });
  } catch {
    /* ignore cleanup failure */
  }
}

for (const sig of ["SIGINT", "SIGTERM", "SIGHUP"]) {
  process.on(sig, () => {
    restoreRoutes();
    process.exit(130);
  });
}

// Recover cleanly if a previous interrupted build left routes in BACKUP_DIR.
for (const item of STOREFRONT_ONLY_ROUTES) {
  const original = path.join(ROOT, item.rel);
  const backup = path.join(BACKUP_DIR, item.name);
  if (fs.existsSync(backup)) {
    if (fs.existsSync(original)) {
      throw new Error(`Both ${item.rel} and ${backup} exist. Resolve before running admin build.`);
    }
    moveEntry(backup, original);
  }
}

// Guard against a leftover storefront static-build backup too.
if (fs.existsSync(path.join(ROOT, ".work", "static-build-backup"))) {
  throw new Error(".work/static-build-backup exists — restore storefront/admin routes before running build:admin.");
}

let exitCode = 1;
try {
  fs.rmSync(path.join(ROOT, ".next"), { recursive: true, force: true });
  fs.rmSync(path.join(ROOT, ".open-next"), { recursive: true, force: true });

  for (const item of STOREFRONT_ONLY_ROUTES) {
    const original = path.join(ROOT, item.rel);
    const backup = path.join(BACKUP_DIR, item.name);
    if (fs.existsSync(original)) {
      moveEntry(original, backup);
      moved.push({ original, backup });
    }
  }

  console.log("[admin-build] Building slim admin-only OpenNext Cloudflare Worker ...");
  const isWin = process.platform === "win32";
  const result = spawnSync(isWin ? "npx.cmd" : "npx", ["opennextjs-cloudflare", "build"], {
    cwd: ROOT,
    stdio: "inherit",
    shell: isWin,
    env: {
      ...process.env,
      APP_SURFACE: "admin",
      NEXT_PUBLIC_APP_SURFACE: "admin"
    }
  });
  exitCode = result.status ?? 1;

  if (exitCode === 0) {
    const handlerPath = path.join(ROOT, ".open-next", "server-functions", "default", "handler.mjs");
    const ordersCache = path.join(ROOT, ".open-next", "cache");
    if (fs.existsSync(handlerPath)) {
      const kb = (fs.statSync(handlerPath).size / 1024).toFixed(1);
      console.log(`[admin-build] handler.mjs size: ${kb} KB`);
    }
    if (fs.existsSync(ordersCache)) {
      const findOrders = (dir) => {
        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
          const full = path.join(dir, entry.name);
          if (entry.isDirectory()) findOrders(full);
          else if (entry.name === "orders.cache" && full.includes(`${path.sep}admin${path.sep}`)) {
            console.log(`[admin-build] admin/orders.cache size: ${(fs.statSync(full).size / 1024).toFixed(1)} KB`);
          }
        }
      };
      findOrders(ordersCache);
    }
  }
} finally {
  restoreRoutes();
}

process.exit(exitCode);
