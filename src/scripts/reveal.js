/**
 * Entrance motion for desktop.
 *
 * Skipped entirely on narrow screens and under reduced-motion: on a phone the
 * only thing a fade-up buys you is content that is not there yet.
 */

export function initReveal() {
  if (window.matchMedia("(max-width: 900px)").matches) return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  const items = [...document.querySelectorAll("main > section, .showreel-card, .about-grid, .contact-links")];
  if (!items.length) return;

  items.forEach((item, index) => {
    item.classList.add("reveal-on-scroll");
    item.style.setProperty("--reveal-delay", `${Math.min(index * 24, 120)}ms`);
  });

  const observer = new IntersectionObserver(
    entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.classList.add("is-visible");
        observer.unobserve(entry.target);
      }
    },
    { rootMargin: "0px 0px -8% 0px", threshold: 0.08 }
  );

  items.forEach(item => observer.observe(item));
}
