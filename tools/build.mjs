/**
 * Static build. Zero dependencies — plain Node.
 *
 *   node tools/build.mjs
 *
 * Reads `src/`, writes the deployable site into `docs/`:
 *   src/content + src/templates  ->  docs/index.html
 *   src/styles/*.css             ->  docs/assets/css/site.css   (concatenated, minified)
 *   src/scripts/*.js             ->  docs/assets/js/*.js        (native ES modules)
 *
 * The output is committed, so the site can be served by GitHub Pages with no
 * CI step. Nothing here runs in the browser.
 */
import { readdir, readFile, writeFile, mkdir, rm, cp, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";

import { minifyCss, readJpegSize } from "./build-lib.mjs";
import { site } from "../src/content/site.js";
import { renderPage } from "../src/templates/page.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SRC = path.join(root, "src");
const OUT = path.join(root, "docs");

/* ------------------------------------------------------------- helpers -- */

const kb = bytes => `${(bytes / 1024).toFixed(1)} KB`;

async function readImageManifest() {
  const dir = path.join(OUT, "assets", "images");
  const files = await readdir(dir);

  const widths = {};
  const dimensions = {};

  for (const file of files) {
    const match = /^(.+)-(\d+)\.jpg$/.exec(file);
    if (!match) continue;
    const [, name, width] = match;
    (widths[name] ??= []).push(Number(width));
  }

  for (const name of Object.keys(widths)) widths[name].sort((a, b) => a - b);

  // Intrinsic sizes let the browser reserve space and avoid layout shift.
  for (const [name, list] of Object.entries(widths)) {
    for (const width of list) {
      dimensions[`${name}-${width}`] = readJpegSize(await readFile(path.join(dir, `${name}-${width}.jpg`)));
    }
  }

  return { ...widths, dimensions };
}

/* --------------------------------------------------------------- build -- */

/**
 * Stamps `?v=<content hash>` onto every local `url()` in the stylesheet.
 *
 * `site.css` itself is versioned in the <link>, but the files it references
 * are not, and those are the ones that get re-generated in place under a name
 * that never changes — re-bake `grain.png` and a returning visitor pairs the
 * new stylesheet with the tile still in their cache. Nothing 404s and nothing
 * looks obviously broken, which is what makes it worth automating rather than
 * remembering.
 */
async function stampAssetUrls(css) {
  const cssDir = path.join(OUT, "assets", "css");
  const refs = new Set();
  const pattern = /url\((["']?)([^"')]+)\1\)/g;

  for (const [, , ref] of css.matchAll(pattern)) {
    if (!/^(https?:|data:|#)/.test(ref)) refs.add(ref);
  }

  const stamps = new Map();
  for (const ref of refs) {
    const bytes = await readFile(path.resolve(cssDir, ref));
    stamps.set(ref, createHash("sha256").update(bytes).digest("hex").slice(0, 8));
  }

  return css.replace(pattern, (whole, quote, ref) =>
    stamps.has(ref) ? `url(${quote}${ref}?v=${stamps.get(ref)}${quote})` : whole);
}

async function buildStyles() {
  const dir = path.join(SRC, "styles");
  const files = (await readdir(dir)).filter(file => file.endsWith(".css")).sort();

  const parts = [];
  for (const file of files) parts.push(await readFile(path.join(dir, file), "utf8"));

  const css = await stampAssetUrls(minifyCss(parts.join("\n")));
  const outFile = path.join(OUT, "assets", "css", "site.css");
  await mkdir(path.dirname(outFile), { recursive: true });
  await writeFile(outFile, css);

  return { files, bytes: Buffer.byteLength(css) };
}

/**
 * Bundles the ES modules into one classic script.
 *
 * Shipping raw modules meant six requests and a discovery waterfall — and the
 * `?v=` cache-busting token could not be applied to import specifiers, so
 * preloaded and imported URLs disagreed and every module was fetched twice.
 * One file with one versioned URL avoids both problems.
 *
 * The sources use only static, side-effect-free named imports, so resolving the
 * graph and concatenating in dependency order is sufficient — no parser needed.
 */
async function bundleScripts() {
  const dir = path.join(SRC, "scripts");
  const cache = new Map();
  const order = [];
  const declared = new Map();

  const IMPORT = /^\s*import\s+\{[^}]*\}\s+from\s+["'](\.\/[^"']+)["'];?\s*$/gm;

  async function visit(name, stack = []) {
    if (cache.has(name)) return;
    if (stack.includes(name)) throw new Error(`Circular import: ${[...stack, name].join(" -> ")}`);

    const source = await readFile(path.join(dir, name), "utf8");
    cache.set(name, null);

    for (const match of source.matchAll(IMPORT)) {
      await visit(path.basename(match[1]), [...stack, name]);
    }

    const body = source.replace(IMPORT, "").replace(/^export\s+/gm, "");

    // A duplicate top-level binding would silently shadow across modules.
    for (const match of body.matchAll(/^(?:const|let|var|function|class)\s+([A-Za-z_$][\w$]*)/gm)) {
      const previous = declared.get(match[1]);
      if (previous) throw new Error(`Duplicate top-level name "${match[1]}" in ${name} and ${previous}`);
      declared.set(match[1], name);
    }

    cache.set(name, body.trim());
    order.push(name);
  }

  await visit("main.js");

  const bundle = [
    "/* Built by tools/build.mjs — edit the sources in src/scripts/ instead. */",
    '"use strict";',
    "(() => {",
    ...order.map(name => `\n/* ---- ${name} ---- */\n${cache.get(name)}`),
    "})();",
    ""
  ].join("\n");

  const outDir = path.join(OUT, "assets", "js");
  await rm(outDir, { recursive: true, force: true });
  await mkdir(outDir, { recursive: true });
  await writeFile(path.join(outDir, "site.js"), bundle);

  return { files: order, bytes: Buffer.byteLength(bundle) };
}

async function main() {
  const styles = await buildStyles();
  const scripts = await bundleScripts();
  const manifest = await readImageManifest();

  // Cache-busting token derived from the built assets, so a redeploy that
  // changes nothing does not invalidate anyone's cache.
  const version = createHash("sha256")
    .update(await readFile(path.join(OUT, "assets", "css", "site.css")))
    .update(scripts.files.join(","))
    .update(String(scripts.bytes))
    .digest("hex")
    .slice(0, 8);

  const html = renderPage({
    site,
    manifest,
    year: new Date().getFullYear(),
    assets: { version }
  });

  await writeFile(path.join(OUT, "index.html"), html);

  console.log(`index.html   ${kb(Buffer.byteLength(html))}`);
  console.log(`site.css     ${kb(styles.bytes)}  (${styles.files.length} sources)`);
  console.log(`js modules   ${kb(scripts.bytes)}  (${scripts.files.join(", ")})`);
  console.log(`version      ${version}`);
}

main().catch(error => {
  console.error(error);
  process.exit(1);
});
