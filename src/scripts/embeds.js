/**
 * Lazily mounts the Spotify player.
 *
 * Spotify is audio rather than video, so it stays in place instead of going
 * through the lightbox — but it does not need to exist before the visitor has
 * reached the Music section. The card is duplicated by the carousel loop, so
 * without this the page shipped three live Spotify iframes at ~1 MB each.
 *
 * Mounts a little before the placeholder scrolls in, unmounts once it is well
 * out of the way.
 */

const MOUNT_MARGIN = "150px";
const UNMOUNT_DISTANCE = 1.5; // viewports

export function initEmbeds() {
  const placeholders = [...document.querySelectorAll("[data-embed]")];
  if (!placeholders.length) return;

  /**
   * Clicking inside a cross-origin iframe makes it `document.activeElement`,
   * which is the only signal we get that someone is actually using the player.
   * Once seen, that placeholder is never torn down again — scrolling away from
   * an album you are listening to should not stop the music.
   */
  const engaged = new WeakSet();
  window.addEventListener("blur", () => {
    const active = document.activeElement;
    if (active?.tagName !== "IFRAME") return;
    const host = active.closest("[data-embed]");
    if (host) engaged.add(host);
  });

  const mount = placeholder => {
    if (placeholder.firstElementChild) return;

    const frame = document.createElement("iframe");
    frame.src = placeholder.dataset.embed;
    frame.title = placeholder.dataset.embedTitle || "Audio player";
    frame.loading = "lazy";
    frame.allow = "clipboard-write; encrypted-media; fullscreen; picture-in-picture";
    frame.setAttribute("frameborder", "0");
    placeholder.append(frame);
  };

  const unmount = placeholder => {
    if (engaged.has(placeholder)) return;
    placeholder.replaceChildren();
  };

  const observer = new IntersectionObserver(
    entries => {
      for (const entry of entries) {
        if (entry.isIntersecting) mount(entry.target);
      }
    },
    { rootMargin: MOUNT_MARGIN }
  );

  const reaper = new IntersectionObserver(
    entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) unmount(entry.target);
      }
    },
    { rootMargin: `${Math.round(window.innerHeight * UNMOUNT_DISTANCE)}px` }
  );

  placeholders.forEach(placeholder => {
    observer.observe(placeholder);
    reaper.observe(placeholder);
  });
}
