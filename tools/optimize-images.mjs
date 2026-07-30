/**
 * Generates responsive AVIF / WebP / JPEG variants from the master images.
 *
 * Masters live in `assets-src/images`, output goes to `docs/assets/images`.
 * Requires ImageMagick 7 (`magick`) on PATH. Re-runnable: existing outputs are
 * overwritten, so the build is deterministic.
 *
 *   node tools/optimize-images.mjs
 */
import { execFile } from "node:child_process";
import { mkdir, readdir, stat } from "node:fs/promises";
import { promisify } from "node:util";
import path from "node:path";
import { fileURLToPath } from "node:url";

const run = promisify(execFile);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SRC = path.join(root, "assets-src", "images");
const OUT = path.join(root, "docs", "assets", "images");

/**
 * `widths` are capped at the master's intrinsic width — we never upscale.
 * `formats` order matters only for logging; the markup decides preference.
 */
const RECIPES = [
  { master: "gatekeeper.jpg", name: "gatekeeper", role: "card", widths: [640, 1024, 1600] },
  { master: "dreadmoor.jpeg", name: "dreadmoor", role: "card", widths: [640, 1024, 1600] },
  { master: "casual.png", name: "casual", role: "card", widths: [640, 1024, 1600] },
  { master: "ilya-nasyrov.jpg", name: "ilya-nasyrov", role: "portrait", widths: [420, 640, 900] },
  { master: "gatekeeper.jpg", name: "gatekeeper-thumb", role: "thumb", widths: [180, 360] },
  { master: "dreadmoor.jpeg", name: "dreadmoor-thumb", role: "thumb", widths: [180, 360] },
  { master: "casual.png", name: "casual-thumb", role: "thumb", widths: [180, 360] }
];

const QUALITY = {
  avif: { card: 48, portrait: 50, thumb: 45 },
  webp: { card: 72, portrait: 74, thumb: 68 },
  jpg: { card: 78, portrait: 80, thumb: 74 }
};

async function intrinsicWidth(file) {
  const { stdout } = await run("magick", ["identify", "-format", "%w", file]);
  return Number(stdout.trim());
}

async function encode(master, out, width, format, quality, role) {
  const args = [
    master,
    "-auto-orient",
    "-strip",
    "-resize", `${width}x`,
    "-quality", String(quality)
  ];
  // Thumbnails are displayed tiny; a touch of sharpening survives the downscale.
  if (role === "thumb") args.push("-unsharp", "0x0.6+0.7+0.02");
  if (format === "jpg") args.push("-sampling-factor", "4:2:0", "-interlace", "Plane");
  args.push(`${format}:${out}`);
  await run("magick", args, { maxBuffer: 1 << 26 });
}

async function main() {
  await mkdir(OUT, { recursive: true });

  const results = [];
  for (const recipe of RECIPES) {
    const master = path.join(SRC, recipe.master);
    const max = await intrinsicWidth(master);
    const widths = [...new Set(recipe.widths.map(w => Math.min(w, max)))].sort((a, b) => a - b);

    for (const width of widths) {
      for (const format of ["avif", "webp", "jpg"]) {
        const file = path.join(OUT, `${recipe.name}-${width}.${format}`);
        await encode(master, file, width, format, QUALITY[format][recipe.role], recipe.role);
        results.push({ file: path.basename(file), bytes: (await stat(file)).size });
      }
    }
  }

  const total = results.reduce((sum, r) => sum + r.bytes, 0);
  for (const r of results.sort((a, b) => b.bytes - a.bytes)) {
    console.log(`${String(Math.round(r.bytes / 1024)).padStart(5)} KB  ${r.file}`);
  }
  console.log(`\n${results.length} files, ${Math.round(total / 1024)} KB total`);

  const masters = await readdir(SRC);
  const masterBytes = (await Promise.all(masters.map(f => stat(path.join(SRC, f))))).reduce((s, f) => s + f.size, 0);
  console.log(`masters: ${Math.round(masterBytes / 1024)} KB`);
}

main().catch(error => {
  console.error(error);
  process.exit(1);
});
