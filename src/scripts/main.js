/**
 * Entry point.
 *
 * The page is fully rendered in HTML before this runs — script only attaches
 * behaviour, so first paint never waits on JavaScript and the site degrades to
 * a readable static page if the module fails to load.
 */
import { initCarousels } from "./carousel.js";
import { initLightbox } from "./lightbox.js";
import { initEmbeds } from "./embeds.js";
import { initNav } from "./nav.js";
import { initReveal } from "./reveal.js";

function boot() {
  initLightbox();
  initCarousels();
  initEmbeds();
  initNav();
  initReveal();
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", boot, { once: true });
} else {
  boot();
}
