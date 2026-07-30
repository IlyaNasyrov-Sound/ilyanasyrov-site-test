/**
 * Section tracking for the header tabs and the mobile section dots.
 *
 * Both controls point at the same anchors, so one observer drives both. On the
 * mobile tab bar the active link is also kept scrolled into view, so "Contact"
 * is reachable without the visitor discovering that the strip scrolls at all.
 */

export function initNav() {
  const links = [...document.querySelectorAll(".nav-link, .section-dot")];
  const scroller = document.querySelector(".side-nav__scroller");
  if (!links.length) return;

  const byId = new Map();
  for (const link of links) {
    const id = link.getAttribute("href").slice(1);
    if (!byId.has(id)) byId.set(id, []);
    byId.get(id).push(link);
  }

  const sections = [...document.querySelectorAll("main section[id]")];
  let current = null;

  const setActive = id => {
    if (id === current) return;
    current = id;

    for (const link of links) link.classList.remove("is-active");
    for (const link of byId.get(id) ?? []) link.classList.add("is-active");

    const tab = (byId.get(id) ?? []).find(link => link.classList.contains("nav-link"));
    if (!tab || !scroller || scroller.scrollWidth <= scroller.clientWidth) return;

    // Centre the active tab inside the strip without touching page scroll,
    // which `scrollIntoView` would do.
    const target = tab.offsetLeft - scroller.offsetLeft + tab.offsetWidth / 2 - scroller.clientWidth / 2;
    scroller.scrollTo({ left: target, behavior: "smooth" });
  };

  const observer = new IntersectionObserver(
    entries => {
      // Pick the entry closest to the centre band rather than the first hit,
      // so fast scrolling does not leave the marker on a section already gone.
      const visible = entries.filter(entry => entry.isIntersecting);
      if (!visible.length) return;
      const best = visible.reduce((a, b) => (b.intersectionRatio > a.intersectionRatio ? b : a));
      setActive(best.target.id);
    },
    { rootMargin: "-38% 0px -52% 0px", threshold: [0, 0.25, 0.5] }
  );

  sections.forEach(section => observer.observe(section));
}
