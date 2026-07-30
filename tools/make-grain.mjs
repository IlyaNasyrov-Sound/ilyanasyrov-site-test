/**
 * Bakes the two noise tiles the backdrop needs.
 *
 * They look like the same thing and are not: one is meant to be seen, the
 * other is meant to be invisible, and the parameters that serve one ruin the
 * other.
 *
 *   grain.png   Film grain, reproducing the original's fractalNoise. Meant to
 *               be seen. See the note above buildFractalGrain.
 *
 *   dither.png  Gradient dither. Full 8-bit depth and a much wider spread,
 *               drawn 1:1 with device pixels. Its job is to add sub-step noise
 *               so 8-bit banding averages out; any visible structure would be
 *               a defect. Sigma was picked by measurement, not by eye: at the
 *               backdrop's gradient the untreated bands are 8px tall, and this
 *               is the smallest amplitude that breaks them to 2px.
 *
 * The original stylesheet generated its grain with an inline SVG <feTurbulence>
 * stretched across an element 2.4x the viewport in each axis, then ran
 * `filter: contrast()` over the result — a multi-megapixel Perlin rasterisation
 * plus a full-layer filter pass, redone on every resize. Pre-rendered tiles cost
 * one small decode that the compositor then repeats for free.
 *
 *   node tools/make-grain.mjs
 */
import { execFile } from "node:child_process";
import { mkdir, rm, stat } from "node:fs/promises";
import { promisify } from "node:util";
import path from "node:path";
import { fileURLToPath } from "node:url";

const run = promisify(execFile);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = path.join(root, "docs", "assets", "images");

await mkdir(OUT, { recursive: true });

async function build(name, size, extra) {
  const file = path.join(OUT, name);
  await run("magick", [
    "-size", `${size}x${size}`,
    "xc:gray50",
    // Uncorrelated per-pixel noise tiles seamlessly — no edge matching needed.
    "-seed", "13",
    ...extra,
    "-colorspace", "Gray",
    "-depth", "8",
    "-define", "png:color-type=0",
    "-define", "png:compression-level=9",
    "-strip",
    `png:${file}`
  ]);
  const bytes = (await stat(file)).size;
  const { stdout } = await run("magick", [
    "identify", "-format", "levels=%k sigma=%[fx:standard_deviation*255]", file
  ]);
  console.log(`${name.padEnd(11)} ${size}x${size}  ${String(bytes).padStart(5)} bytes  ${stdout.trim()}`);
}

/*
   Film grain — band-limited, which is the part every CSS grain effect skips.

   Photographic grain is developed silver clumps of a fairly narrow size range.
   Its spectrum therefore has a hump: little energy at high frequencies (a
   clump is not one pixel wide) and little at low ones (there are no
   clump-shaped features ten times the clump size). Fractal noise, which both
   the original's <feTurbulence> and the first bake here used, has 1/f
   falloff — energy rising all the way down. That low-frequency tail is what
   reads as blotches and dirt rather than grain, and no amount of opacity
   tuning removes it, because it is a property of the spectrum.

   So this bakes a band-pass instead: one noise field blurred to the clump size,
   minus the same field blurred wider. The subtraction is what kills the
   blotches. Both blurs run with `-virtual-pixel tile`, so the result still
   tiles seamlessly.

   Sizes are in source pixels; the tile is drawn at half size in CSS, so a
   4px clump here is a 2px clump on screen — 35mm scanned to about 1080p.
*/
const TILE = 256;         // drawn at 128 CSS px, so 1:1 on a 2x screen
const CLUMP_BLUR = 0.9;   // sigma: sets the clump size (~1.8 CSS px on screen)
const BLOTCH_BLUR = 3.5;  // sigma: everything coarser than this is subtracted off
const TARGET_SIGMA = 40;  // of 255, on the finished tile
const LEVELS = 32;        // see the note by the posterise step

async function buildFilmGrain() {
  const file = path.join(OUT, "grain.png");
  const tmp = path.join(OUT, ".grain-tmp");
  await mkdir(tmp, { recursive: true });

  // 16-bit intermediates: the band-pass is a difference of two similar images,
  // so 8-bit rounding here would show up as posterised grain.
  const base = path.join(tmp, "base.png");
  await run("magick", [
    "-size", `${TILE}x${TILE}`, "xc:gray50",
    "-seed", "17", "-attenuate", "6", "+noise", "Gaussian",
    "-colorspace", "Gray", "-depth", "16", base
  ]);

  const blur = async (sigma, name) => {
    const out = path.join(tmp, name);
    await run("magick", [base, "-virtual-pixel", "tile", "-blur", `0x${sigma}`, "-depth", "16", out]);
    return out;
  };
  const clump = await blur(CLUMP_BLUR, "clump.png");
  const blotch = await blur(BLOTCH_BLUR, "blotch.png");

  const band = path.join(tmp, "band.png");
  await run("magick", [
    clump, blotch,
    // clump - blotch + 0.5
    "-compose", "mathematics", "-define", "compose:args=0,1,-1,0.5", "-composite",
    "-depth", "16", band
  ]);

  // Normalise by measurement rather than by `-auto-level`, which keys off the
  // two most extreme pixels in the tile and so varies with the seed.
  const { stdout: measured } = await run("magick", [
    "identify", "-format", "%[fx:standard_deviation]", band
  ]);
  const k = (TARGET_SIGMA / 255) / Number(measured);

  await run("magick", [
    band,
    "-function", "Polynomial", `${k},${0.5 * (1 - k)}`,
    // Noise is the worst case for PNG: nothing to predict, so every pixel costs
    // its own entropy. Posterising to 32 levels takes a third off the file and
    // is free perceptually — the layer composites at ~3% opacity, so one step
    // of the tile is well under one step on screen. Measured: no change to the
    // spectrum figures below.
    "-posterize", String(LEVELS),
    "-colorspace", "Gray", "-depth", "8",
    "-define", "png:color-type=0", "-define", "png:compression-level=9", "-strip",
    `png:${file}`
  ]);

  // Report the spectrum, not just the amplitude: for a band-pass most of the
  // variance should be gone by an 8px average, and nearly all of it by 16px.
  const surviving = [];
  for (const n of [2, 4, 8, 16]) {
    const { stdout } = await run("magick", [
      file, "-virtual-pixel", "tile", "-statistic", "Mean", `${n}x${n}`,
      "-format", "%[fx:standard_deviation]", "info:"
    ]);
    surviving.push(`${n}px ${(Number(stdout) / (TARGET_SIGMA / 255) * 100).toFixed(0)}%`);
  }

  await rm(tmp, { recursive: true, force: true });

  const bytes = (await stat(file)).size;
  const { stdout } = await run("magick", [
    "identify", "-format", "levels=%k sigma=%[fx:standard_deviation*255]", file
  ]);
  console.log(`grain.png   ${TILE}x${TILE}  ${String(bytes).padStart(6)} bytes  ${stdout.trim()}`);
  console.log(`            amplitude surviving a box average: ${surviving.join("  ")}`);
}

await buildFilmGrain();

// Dither: wide spread, full depth, no blur and no posterisation. Attenuation is
// tuned to land near sigma 45 — the measured minimum that clears the banding.
// This one must stay per-pixel sharp; blurring it would defeat its purpose.
await build("dither.png", 96, [
  "-attenuate", "2.35",
  "+noise", "Gaussian"
]);
