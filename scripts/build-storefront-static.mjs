import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

const ROOT = process.cwd();
const BACKUP_DIR = path.join(ROOT, ".work", "static-build-backup");

const SERVER_ONLY_ROUTES = [
  { rel: "src/app/admin", name: "app-admin" },
  { rel: "src/app/api", name: "app-api" },
  { rel: "src/app/(storefront)/account/orders/[id]", name: "storefront-order-id" }
];

function moveDir(from, to) {
  fs.mkdirSync(path.dirname(to), { recursive: true });
  try {
    fs.renameSync(from, to);
  } catch (err) {
    // Fallback for cross-device or brief Windows AV/indexer handle hiccups
    if (err && (err.code === "EXDEV" || err.code === "EPERM" || err.code === "EBUSY")) {
      fs.cpSync(from, to, { recursive: true });
      fs.rmSync(from, { recursive: true, force: true });
    } else {
      throw err;
    }
  }
}

function walkStats(dir, stats = { files: 0, html: 0, bytes: 0, maxBytes: 0, maxFile: "" }) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkStats(full, stats);
    } else if (entry.isFile()) {
      const size = fs.statSync(full).size;
      stats.files += 1;
      if (entry.name.endsWith(".html")) stats.html += 1;
      stats.bytes += size;
      if (size > stats.maxBytes) {
        stats.maxBytes = size;
        stats.maxFile = path.relative(path.join(ROOT, "out"), full);
      }
    }
  }
  return stats;
}

const moved = [];

function restoreRoutes() {
  for (const entry of [...moved].reverse()) {
    if (fs.existsSync(entry.backup) && !fs.existsSync(entry.original)) {
      moveDir(entry.backup, entry.original);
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
for (const item of SERVER_ONLY_ROUTES) {
  const original = path.join(ROOT, item.rel);
  const backup = path.join(BACKUP_DIR, item.name);
  if (fs.existsSync(backup)) {
    if (fs.existsSync(original)) {
      throw new Error(`Both ${item.rel} and ${backup} exist. Resolve before running static export.`);
    }
    moveDir(backup, original);
  }
}

let exitCode = 1;
try {
  fs.rmSync(path.join(ROOT, ".next"), { recursive: true, force: true });
  fs.rmSync(path.join(ROOT, "out"), { recursive: true, force: true });

  for (const item of SERVER_ONLY_ROUTES) {
    const original = path.join(ROOT, item.rel);
    const backup = path.join(BACKUP_DIR, item.name);
    if (fs.existsSync(original)) {
      moveDir(original, backup);
      moved.push({ original, backup });
    }
  }

  console.log("[static-build] Running Next.js static export into ./out ...");
  const isWin = process.platform === "win32";
  const result = spawnSync(isWin ? "npx.cmd" : "npx", ["next", "build"], {
    cwd: ROOT,
    stdio: "inherit",
    shell: isWin,
    env: {
      ...process.env,
      NEXT_OUTPUT_MODE: "export",
      NEXT_PUBLIC_STOREFRONT_STATIC: "1"
    }
  });
  exitCode = result.status ?? 1;
} finally {
  restoreRoutes();
}

if (exitCode !== 0) {
  process.exit(exitCode);
}

const outDir = path.join(ROOT, "out");
if (!fs.existsSync(outDir)) {
  console.error("[static-build] Build completed without generating ./out.");
  process.exit(1);
}

const stats = walkStats(outDir);
console.log(
  `[static-build] Complete: ${stats.files} total files (${stats.html} HTML pages), ` +
    `${(stats.bytes / (1024 * 1024)).toFixed(2)} MiB total, ` +
    `largest file ${(stats.maxBytes / 1024).toFixed(1)} KB (${stats.maxFile}).`
);
