/**
 * Pure helpers shared by the build and its tests.
 *
 * Kept separate from `build.mjs` so the test suite can import them without
 * running a build as a side effect.
 */

/**
 * Conservative CSS minifier: collapses whitespace and drops comments without
 * touching anything that could change meaning.
 *
 * Deliberately never rewrites around `+` or `-`. CSS requires whitespace on
 * both sides of those inside `calc()`, so `calc(a + b)` must survive intact —
 * stripping it silently invalidates the declaration.
 */
export function minifyCss(css) {
  return css
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/\s+/g, " ")
    .replace(/\s*([{};,])\s*/g, "$1")
    .replace(/:\s+/g, ":")
    .replace(/;\}/g, "}")
    .replace(/\s+!important/g, "!important")
    .trim();
}

/** Minimal JPEG SOF parser — avoids pulling in an image library. */
export function readJpegSize(buffer) {
  let offset = 2;
  while (offset < buffer.length) {
    if (buffer[offset] !== 0xff) {
      offset += 1;
      continue;
    }
    const marker = buffer[offset + 1];
    const length = buffer.readUInt16BE(offset + 2);
    // SOF0..SOF15, excluding the markers that are not frame headers.
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
      return { height: buffer.readUInt16BE(offset + 5), width: buffer.readUInt16BE(offset + 7) };
    }
    offset += 2 + length;
  }
  throw new Error("Could not read JPEG dimensions");
}
