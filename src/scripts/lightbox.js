/**
 * The single entry point for playing video.
 *
 * Every video on the site — project media choices, trailers, music reels and
 * the showreel playlist — is a poster with a play control that opens this one
 * dialog. Previously project media opened a modal while trailers and music
 * played inline in their card, which meant two behaviours and, more expensively,
 * thirteen YouTube iframes present on the page from first paint.
 *
 * Now exactly one iframe can exist at a time, and only after a deliberate click.
 */

const EMBED_BASE = "https://www.youtube-nocookie.com/embed/";

function embedUrl({ video, playlist }) {
  const params = new URLSearchParams({
    autoplay: "1",
    rel: "0",
    playsinline: "1",
    modestbranding: "1"
  });

  if (playlist) {
    params.set("list", playlist);
    params.set("listType", "playlist");
    return `${EMBED_BASE}videoseries?${params}`;
  }
  return `${EMBED_BASE}${video}?${params}`;
}

export function initLightbox() {
  const dialog = document.getElementById("lightbox");
  if (!dialog) return;

  const inner = dialog.querySelector(".lightbox-inner");
  const closeButton = dialog.querySelector(".lightbox-close");
  let restoreFocusTo = null;
  let scrollY = 0;

  function open(trigger) {
    // Re-entry guard: a second trigger while open swaps the video rather than
    // re-running the scroll lock, which would capture a bogus scroll position.
    const alreadyOpen = dialog.open;

    const source = embedUrl({
      video: trigger.dataset.video,
      playlist: trigger.dataset.playlist
    });

    const frame = document.createElement("iframe");
    frame.src = source;
    frame.title = trigger.getAttribute("aria-label") || "Video player";
    frame.allow = "accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture; web-share";
    frame.referrerPolicy = "strict-origin-when-cross-origin";
    frame.allowFullscreen = true;

    inner.replaceChildren(frame);

    if (alreadyOpen) return;
    restoreFocusTo = trigger;

    // `position: fixed` is the only lock that holds on iOS Safari, where
    // `overflow: hidden` on <body> does not stop touch scrolling. The offset
    // preserves the reading position while the body is taken out of flow.
    scrollY = window.scrollY;
    document.body.style.top = `${-scrollY}px`;
    document.body.classList.add("is-locked");

    // `showModal` gives focus containment and Escape handling for free.
    if (typeof dialog.showModal === "function") dialog.showModal();
    else dialog.setAttribute("open", "");

    closeButton.focus({ preventScroll: true });
  }

  function close() {
    // Destroying the iframe is what actually stops playback and frees the
    // memory a YouTube player holds.
    inner.replaceChildren();

    document.body.classList.remove("is-locked");
    document.body.style.top = "";
    // Restoring must not animate: `scroll-behavior: smooth` on <html> would
    // otherwise glide the page back over half a second.
    const previous = document.documentElement.style.scrollBehavior;
    document.documentElement.style.scrollBehavior = "auto";
    window.scrollTo(0, scrollY);
    document.documentElement.style.scrollBehavior = previous;

    restoreFocusTo?.focus({ preventScroll: true });
    restoreFocusTo = null;
  }

  document.addEventListener("click", event => {
    const trigger = event.target.closest("[data-video], [data-playlist]");
    if (!trigger) return;
    event.preventDefault();
    open(trigger);
  });

  closeButton.addEventListener("click", () => dialog.close());

  // Clicking the darkened area outside the player closes it.
  dialog.addEventListener("click", event => {
    if (!event.target.closest(".lightbox-inner, .lightbox-close")) dialog.close();
  });

  dialog.addEventListener("close", close);

  // Fallback for browsers without <dialog>.
  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && dialog.hasAttribute("open") && !dialog.open) {
      dialog.removeAttribute("open");
      close();
    }
  });
}
