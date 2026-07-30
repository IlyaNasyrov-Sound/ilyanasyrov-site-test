/**
 * Test suite for the build and its output.
 *
 *   npm test        (builds first, then runs these)
 *   node --test tools/
 *
 * Uses only `node:test` and `node:assert` — no dependencies.
 *
 * The point of these is to catch the class of mistakes that are invisible in a
 * browser until they cost something: a minifier that quietly invalidates a
 * declaration, a preload that fetches a file nothing uses, an image variant
 * that was never generated, a bundle that does not parse.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir, access } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { minifyCss } from "./build-lib.mjs";
import { youTubeId, timeToSeconds } from "../src/templates/page.js";
import { site } from "../src/content/site.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const DOCS = path.join(root, "docs");

const html = await readFile(path.join(DOCS, "index.html"), "utf8");
const css = await readFile(path.join(DOCS, "assets", "css", "site.css"), "utf8");
const bundle = await readFile(path.join(DOCS, "assets", "js", "site.js"), "utf8");
const images = await readdir(path.join(DOCS, "assets", "images"));

const exists = async file => {
  try {
    await access(path.join(DOCS, file));
    return true;
  } catch {
    return false;
  }
};

/* ------------------------------------------------------------ minifier -- */

test("minifyCss keeps the whitespace calc() requires around + and -", () => {
  // CSS treats `calc(a+b)` as invalid: the operators need surrounding spaces.
  // Stripping them silently drops the whole declaration.
  assert.match(minifyCss("a{height:calc(var(--h) + env(x))}"), /calc\(var\(--h\) \+ env\(x\)\)/);
  assert.match(minifyCss("a{height:calc(100svh - var(--h))}"), /calc\(100svh - var\(--h\)\)/);
  assert.match(minifyCss("a{width:calc(100% - 20px)}"), /calc\(100% - 20px\)/);
});

test("minifyCss strips comments and collapses whitespace", () => {
  assert.equal(minifyCss("/* note */\na {\n  color: red ;\n}\n"), "a{color:red}");
});

test("minifyCss leaves whitespace before a colon alone", () => {
  // Deliberate: `.a :hover` (descendant) and `a:hover` (pseudo-class) differ
  // only by that space, and no minifier without a real parser can tell a
  // declaration from a selector. Leaving it costs a byte and cannot break.
  assert.equal(minifyCss("a { color : red }"), "a{color :red}");
});

test("minifyCss leaves urls and protocol colons intact", () => {
  assert.match(minifyCss('a{background:url("../x/y.png")}'), /url\("\.\.\/x\/y\.png"\)/);
  assert.match(minifyCss("a{src:url(https://x.test/f.woff2)}"), /https:\/\/x\.test/);
});

test("minifyCss is idempotent", () => {
  const once = minifyCss("a { color : red ; }\nb{ margin : calc(1px + 2px) }");
  assert.equal(minifyCss(once), once);
});

/* ------------------------------------------------------------- parsing -- */

test("youTubeId handles every URL shape used in the content", () => {
  assert.equal(youTubeId("https://youtu.be/UnollyZGGR0?si=abc"), "UnollyZGGR0");
  assert.equal(youTubeId("https://www.youtube.com/watch?v=UnollyZGGR0"), "UnollyZGGR0");
  assert.equal(youTubeId("https://www.youtube.com/embed/UnollyZGGR0"), "UnollyZGGR0");
  assert.equal(youTubeId("https://www.youtube.com/shorts/UnollyZGGR0"), "UnollyZGGR0");
});

test("timeToSeconds converts tracklist stamps", () => {
  assert.equal(timeToSeconds("00:00"), 0);
  assert.equal(timeToSeconds("01:15"), 75);
  assert.equal(timeToSeconds("07:30"), 450);
  assert.equal(timeToSeconds("1:02:03"), 3723);
});

/* ------------------------------------------------------------- content -- */

test("every video URL in the content resolves to an 11-character id", () => {
  const urls = [
    ...site.projects.flatMap(project => project.videos.map(video => video.url)),
    ...site.trailers.map(trailer => trailer.url),
    ...site.music.filter(item => item.video).map(item => item.video.url)
  ];
  assert.ok(urls.length > 0);
  for (const url of urls) {
    assert.equal(youTubeId(url).length, 11, `bad video id from ${url}`);
  }
});

test("navigation ids are unique and each has a section in the page", () => {
  const ids = site.nav.map(item => item.id);
  assert.equal(new Set(ids).size, ids.length, "duplicate nav id");
  for (const id of ids) {
    assert.match(html, new RegExp(`<section id="${id}"`), `no section for #${id}`);
  }
});

/* -------------------------------------------------------------- output -- */

test("no unresolved template values leaked into the HTML", () => {
  for (const token of ["undefined", "NaN", "[object Object]", "$" + "{"]) {
    assert.ok(!html.includes(token), `HTML contains ${token}`);
  }
});

test("every element id in the HTML is unique", () => {
  const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map(match => match[1]);
  const seen = new Set();
  for (const id of ids) {
    assert.ok(!seen.has(id), `duplicate id "${id}"`);
    seen.add(id);
  }
});

test("every local asset referenced by the HTML exists", async () => {
  const refs = new Set();
  for (const match of html.matchAll(/(?:src|href)="([^"]+)"/g)) refs.add(match[1]);
  for (const match of html.matchAll(/(?:srcset|imagesrcset)="([^"]+)"/g)) {
    match[1].split(",").forEach(part => refs.add(part.trim().split(" ")[0]));
  }

  let checked = 0;
  for (const ref of refs) {
    if (/^(https?:|mailto:|#|data:)/.test(ref)) continue;
    checked += 1;
    assert.ok(await exists(ref.split("?")[0]), `missing asset ${ref}`);
  }
  assert.ok(checked > 20, "suspiciously few local references checked");
});

test("every local asset referenced by the CSS exists", async () => {
  for (const match of css.matchAll(/url\("?([^")]+)"?\)/g)) {
    if (/^(https?:|data:)/.test(match[1])) continue;
    const file = match[1].split("?")[0];
    assert.ok(await exists(path.posix.join("assets/css", file)), `missing ${file}`);
  }
});

test("every local asset referenced by the CSS carries a content hash", async () => {
  // These filenames are stable across re-bakes, so without the stamp a visitor
  // can pair a fresh stylesheet with a cached tile from the previous build.
  const refs = [...css.matchAll(/url\("?([^")]+)"?\)/g)]
    .map(match => match[1])
    .filter(ref => !/^(https?:|data:)/.test(ref));

  assert.ok(refs.length >= 3, `expected several local url() refs, found ${refs.length}`);
  for (const ref of refs) {
    assert.match(ref, /\?v=[0-9a-f]{8}$/, `unversioned asset in CSS: ${ref}`);
  }
});

/* -------------------------------------------------- responsive images -- */

test("every responsive image ships all three formats at matching widths", () => {
  const blocks = [...html.matchAll(/<picture>([\s\S]*?)<\/picture>/g)].map(match => match[1]);
  assert.ok(blocks.length >= 7, `expected several <picture> blocks, found ${blocks.length}`);

  for (const block of blocks) {
    const widthsFor = format => {
      const pattern = new RegExp(`assets/images/([\\w-]+)-(\\d+)\\.${format} (\\d+)w`, "g");
      return [...new Set([...block.matchAll(pattern)].map(match => `${match[1]}@${match[2]}`))];
    };
    const avif = widthsFor("avif");
    const webp = widthsFor("webp");
    const jpg = widthsFor("jpg");

    assert.ok(avif.length > 0, "picture has no AVIF source");
    assert.deepEqual(webp, avif, "WebP widths differ from AVIF");
    assert.deepEqual(jpg, avif, "JPEG widths differ from AVIF");
  }
});

test("every referenced image variant was actually generated", () => {
  const referenced = new Set();
  for (const match of html.matchAll(/assets\/images\/([\w-]+\.(?:avif|webp|jpg|png))/g)) {
    referenced.add(match[1]);
  }
  assert.ok(referenced.size > 30, `expected many variants, found ${referenced.size}`);
  for (const file of referenced) {
    assert.ok(images.includes(file), `image variant not generated: ${file}`);
  }
});

test("every img carries intrinsic dimensions so layout cannot shift", () => {
  for (const match of html.matchAll(/<img\b[^>]*>/g)) {
    const tag = match[0];
    assert.match(tag, /\swidth="\d+"/, `img without width: ${tag.slice(0, 90)}`);
    assert.match(tag, /\sheight="\d+"/, `img without height: ${tag.slice(0, 90)}`);
  }
});

test("the hero preload matches what the hero <picture> will actually select", () => {
  // A preload whose candidates differ from the picture's downloads a file the
  // page never uses — a full wasted image on every visit.
  const preload = /<link rel="preload" as="image"[^>]*imagesrcset="([^"]+)"[^>]*imagesizes="([^"]+)"/.exec(html);
  assert.ok(preload, "no responsive hero preload found");

  const heroPicture = /<figure class="hero-portrait">([\s\S]*?)<\/figure>/.exec(html);
  assert.ok(heroPicture, "no hero picture found");

  const avifSource = /<source type="image\/avif" srcset="([^"]+)" sizes="([^"]+)"/.exec(heroPicture[1]);
  assert.ok(avifSource, "hero picture has no AVIF source");

  assert.equal(preload[1], avifSource[1], "preload srcset differs from the picture's");
  assert.equal(preload[2], avifSource[2], "preload sizes differs from the picture's");
});

/* ----------------------------------------------------------- stylesheet -- */

test("the stylesheet has balanced braces", () => {
  const open = (css.match(/\{/g) ?? []).length;
  const close = (css.match(/\}/g) ?? []).length;
  assert.equal(open, close, "unbalanced braces in site.css");
});

test("no calc() in the built CSS lost its operator spacing", () => {
  for (const match of css.matchAll(/calc\(/g)) {
    // Walk to the matching paren, then check the operators inside.
    let depth = 0;
    let end = match.index;
    for (let i = match.index + 4; i < css.length; i += 1) {
      if (css[i] === "(") depth += 1;
      else if (css[i] === ")") {
        if (depth === 0) {
          end = i;
          break;
        }
        depth -= 1;
      }
    }
    const body = css.slice(match.index + 5, end);
    assert.ok(!/\S[+]\S/.test(body), `calc lost spaces around +: calc(${body})`);
    assert.ok(!/\w\s-\w|\w-\s\w/.test(body), `calc lost spaces around -: calc(${body})`);
  }
});

test("frosted panels are opt-in, not the default", () => {
  // backdrop-filter is the single most expensive property on a phone GPU, so
  // it must resolve to `none` unless the device reports a fine pointer.
  assert.match(css, /:root\{[^}]*--panel-frost:none/);
  assert.match(css, /@media \(hover:hover\) and \(pointer:fine\)\{:root\{--panel-frost:var\(--panel-blur\)\}\}/);
  assert.ok(
    !/backdrop-filter:blur\(/.test(css.replace(/--panel-blur:blur\([^)]*\)/g, "")),
    "a backdrop-filter bypasses the --panel-frost token"
  );
});

/* --------------------------------------------------------------- bundle -- */

test("the script bundle parses", () => {
  // Catches a broken concatenation before it reaches a browser.
  assert.doesNotThrow(() => new Function(bundle));
});

test("the bundle has no leftover module syntax", () => {
  assert.ok(!/^\s*import\s/m.test(bundle), "bundle still contains an import");
  assert.ok(!/^\s*export\s/m.test(bundle), "bundle still contains an export");
});

test("the bundle contains every source module exactly once", async () => {
  const sources = (await readdir(path.join(root, "src", "scripts"))).filter(file => file.endsWith(".js"));
  for (const file of sources) {
    const marker = `/* ---- ${file} ---- */`;
    const count = bundle.split(marker).length - 1;
    assert.equal(count, 1, `${file} appears ${count} times in the bundle`);
  }
});

test("the page loads exactly one script and one stylesheet", () => {
  assert.equal((html.match(/<script\b/g) ?? []).length, 1);
  assert.equal((html.match(/<link rel="stylesheet"/g) ?? []).length, 1);
  // Both versioned, so a redeploy cannot serve a stale pair.
  assert.match(html, /site\.css\?v=[0-9a-f]{8}/);
  assert.match(html, /site\.js\?v=[0-9a-f]{8}/);
});

/* ---------------------------------------------------------------- perf -- */

test("no third-party iframe is present in the served HTML", () => {
  // Every video is a facade until clicked; the only iframe is created by script.
  assert.ok(!/<iframe/.test(html), "HTML ships an iframe");
});

test("no render-blocking third-party stylesheet or font", () => {
  assert.ok(!/fonts\.googleapis\.com/.test(html), "Google Fonts stylesheet is back");
  assert.ok(!/fonts\.gstatic\.com/.test(html), "external font host is back");
  assert.match(html, /assets\/fonts\/[\w-]+\.woff2/, "fonts are not self-hosted");
});

test("fonts are preloaded and the stylesheet declares matching families", () => {
  const preloaded = [...html.matchAll(/rel="preload" href="assets\/fonts\/([^"]+)"/g)].map(m => m[1]);
  assert.equal(preloaded.length, 2, "expected both variable fonts preloaded");
  for (const font of preloaded) {
    // A preloaded font the stylesheet never references is a wasted download.
    assert.ok(css.includes(`../fonts/${font}`), `preloaded ${font} is unused by the CSS`);
  }
});
