/**
 * Carousel motion.
 *
 * Two modes, each using the mechanism its platform is actually good at. The
 * mode is chosen from device capability, so the two never have to convert into
 * one another mid-gesture — which is where hybrid carousels get jerky.
 *
 * TOUCH / NARROW  — a plain native scroll-snap container. Dragging, flinging
 *   and snapping run on the compositor; JavaScript never touches the gesture.
 *   A vertical swipe therefore cannot be stolen by the carousel, and the feel
 *   is exactly the platform's own scroller.
 *
 * POINTER / WIDE  — the marquee. The drift is a Web Animations API animation
 *   of `transform` on the track: transform-only animations are handed to the
 *   compositor, so the drift stays smooth even while the main thread is busy,
 *   and `animation.currentTime` lets us read the phase without a style recalc.
 *   Manual movement rides on a nested rail with a fixed cubic-bezier, so arrow
 *   and drag easing is identical on every engine instead of deferring to each
 *   browser's `scroll-behavior`.
 *
 * The track holds several identical copies of the slides, so translating by any
 * whole multiple of one copy's width is visually a no-op. That property is what
 * makes both the infinite loop and the offset normalisation free.
 */

const SPEED = 34; // px per second — the original marquee's rate
const RESUME_DELAY = 1100;
const OFFSCREEN_RESUME_DELAY = 900;
const MOVE_EASING = "cubic-bezier(0.22, 0.75, 0.2, 1)";
const MOVE_DURATION = 520;
const SETTLE_DELAY = 130;

/**
 * How far a hard fling may travel, in viewport widths. The native scroller can
 * only be re-centred once motion has stopped — moving `scrollLeft` mid-fling
 * cancels it — so there must be enough duplicated content beyond the wrap band
 * that a fling cannot reach the physical end of the track before then.
 */
const FLING_REACH = 2.5;
const MAX_SETS_PER_SIDE = 4;

const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)");
const wideEnough = window.matchMedia("(min-width: 761px)");
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

const marqueeMode = () => finePointer.matches && wideEnough.matches && !reducedMotion.matches;
const scrollBehavior = () => (reducedMotion.matches ? "auto" : "smooth");

class Carousel {
  constructor(root, index) {
    this.root = root;
    this.rail = root.querySelector(".carousel-rail");
    this.track = root.querySelector(".carousel-track");
    this.counter = document.getElementById(`${root.id.replace("-carousel", "")}-count`);
    this.reverse = index % 2 !== 0;

    this.originals = [...this.track.children];
    this.setSize = this.originals.length;
    this.looping = this.setSize > 1;

    this.rail0 = 0; // manual offset, px
    this.unit = 0; // width of one copy of the slides
    this.centres = []; // static centre of each slide within the track
    this.sets = 1;
    this.home = 0;
    this.engaged = false;
    this.sectionVisible = true;
    this.hovering = false;

    if (this.looping) this.buildLoop(3);
    this.measure();
    if (this.looping) this.fitLoop();

    this.applyMode();
    this.bindCommon();
    this.observeSection();
    this.observeResize();
  }

  /* ------------------------------------------------------------ setup -- */

  cloneSet() {
    return this.originals.map(slide => {
      const clone = slide.cloneNode(true);
      clone.classList.add("is-clone");
      clone.setAttribute("aria-hidden", "true");
      // Out of the tab order and the accessibility tree, but still clickable —
      // `inert` would disable the play buttons on every duplicate.
      clone.querySelectorAll("a, button, iframe, [tabindex]").forEach(node => {
        node.setAttribute("tabindex", "-1");
      });
      return clone;
    });
  }

  /** Lays out `sets` copies of the slides, keeping the real nodes in the middle. */
  buildLoop(sets) {
    if (sets === this.sets) return;

    const home = Math.floor(sets / 2);
    const fragment = document.createDocumentFragment();

    for (let index = 0; index < sets; index += 1) {
      const nodes = index === home ? this.originals : this.cloneSet();
      nodes.forEach(node => fragment.append(node));
    }

    this.track.replaceChildren(fragment);
    this.sets = sets;
    this.home = home * this.setSize;
  }

  /**
   * Picks the number of copies from the ratio between the viewport and one
   * copy's width. A carousel with few or narrow slides needs more of them: the
   * Music strip has only two cards, so three copies left barely one card of
   * runway and a single fling ran off the end of the track.
   */
  fitLoop() {
    if (!this.unit) return;

    const stride = this.unit / this.setSize;
    const reach = FLING_REACH * this.root.clientWidth + stride;
    const perSide = Math.min(MAX_SETS_PER_SIDE, Math.max(1, Math.ceil(reach / this.unit)));
    const sets = perSide * 2 + 1;

    if (sets !== this.sets) {
      this.buildLoop(sets);
      this.measure();
    }
  }

  /** All geometry is read here and only here. Nothing per-frame touches layout. */
  measure() {
    this.slides = [...this.track.children];
    if (!this.slides.length) return;

    const base = this.slides[0].offsetLeft;
    this.centres = this.slides.map(slide => slide.offsetLeft - base + slide.offsetWidth / 2);
    this.unit = this.looping ? this.slides[this.setSize].offsetLeft - base : 0;
    this.inset = parseFloat(getComputedStyle(this.root).paddingInlineStart) || 0;
    this.viewportCentre = this.root.clientWidth / 2;
  }

  /* ------------------------------------------------------------- mode -- */

  applyMode() {
    const marquee = marqueeMode() && this.looping;
    if (marquee === this.marqueeActive) return;
    this.marqueeActive = marquee;

    this.root.classList.toggle("is-marquee", marquee);
    this.teardownMode();

    if (marquee) this.setupMarquee();
    else this.setupNativeScroll();

    this.updateCounter();
  }

  teardownMode() {
    this.animation?.cancel();
    this.animation = null;
    clearInterval(this.counterTimer);
    clearTimeout(this.settleTimer);
    clearTimeout(this.resumeTimer);
    clearTimeout(this.wheelTimer);
    this.counterTimer = 0;
    this.rail0 = 0;
    this.engaged = false;
    this.hovering = false;
    this.rail.style.transform = "";
    this.rail.style.transitionDuration = "";
    this.rail.classList.remove("is-animating");
    // State classes belong to whichever mode set them; none may survive a swap.
    this.root.classList.remove("is-paused", "is-engaged", "is-hovering", "is-dragging");
    this.clearHover();
    this.detachMode?.();
    this.detachMode = null;
  }

  /* ---------------------------------------------------- marquee mode --- */

  setupMarquee() {
    // A transform-only, infinite, linear animation: the compositor owns it.
    this.animation = this.track.animate(
      [{ transform: "translate3d(0,0,0)" }, { transform: `translate3d(${-this.unit}px,0,0)` }],
      {
        duration: (this.unit / SPEED) * 1000,
        iterations: Infinity,
        easing: "linear",
        direction: this.reverse ? "reverse" : "normal"
      }
    );

    this.bindMarqueeInput();
    this.evaluatePlayback();
  }

  /** Current marquee translation in px, without reading computed style. */
  marqueeOffset() {
    if (!this.animation || !this.unit) return 0;
    const duration = this.animation.effect.getTiming().duration;
    const time = Number(this.animation.currentTime) || 0;
    const progress = (time % duration) / duration;
    return -(this.reverse ? 1 - progress : progress) * this.unit;
  }

  /** Visual centre of slide `i` relative to the viewport's left content edge. */
  visualCentre(index) {
    return this.centres[index] + this.rail0 + this.marqueeOffset() + this.inset;
  }

  nearestIndex() {
    let best = 0;
    let bestDistance = Infinity;
    for (let i = 0; i < this.centres.length; i += 1) {
      const distance = Math.abs(this.visualCentre(i) - this.viewportCentre);
      if (distance < bestDistance) {
        bestDistance = distance;
        best = i;
      }
    }
    return best;
  }

  /** Folds an offset into (-unit, 0]. A whole `unit` is visually identical, so
   *  this never shows — it just keeps the track from running past its content. */
  wrapRail(value) {
    if (!this.unit) return value;
    let wrapped = value % this.unit;
    if (wrapped > 0) wrapped -= this.unit;
    return wrapped;
  }

  setRail(value, animate) {
    this.rail0 = value;
    this.rail.classList.toggle("is-animating", Boolean(animate));
    this.rail.style.transitionDuration = animate ? `${MOVE_DURATION}ms` : "0s";
    this.rail.style.transitionTimingFunction = MOVE_EASING;
    this.rail.style.transform = `translate3d(${value}px,0,0)`;
  }

  /**
   * Moving is always expressed as "shift by the visible distance to the target",
   * never as an absolute position. Movements stay short regardless of how far
   * the marquee has drifted, and no modular arithmetic can leak into the visuals.
   */
  moveByDelta(delta) {
    this.setRail(this.rail0 - delta, true);
    clearTimeout(this.settleTimer);
    this.settleTimer = setTimeout(() => {
      const wrapped = this.wrapRail(this.rail0);
      if (wrapped !== this.rail0) this.setRail(wrapped, false);
      // Always drop the flag, even when wrapping was a no-op — it gates the
      // hover blur, which must come back once the move has landed.
      this.rail.classList.remove("is-animating");
      this.rail.style.transitionDuration = "0s";
    }, MOVE_DURATION + 40);
  }

  bindMarqueeInput() {
    const onPointerDown = event => {
      if (event.button !== 0) return;
      if (event.target.closest("a, button, iframe, input, textarea, select")) return;

      const startX = event.clientX;
      const startRail = this.rail0;
      let moved = 0;

      this.engage();
      this.root.classList.add("is-dragging");
      this.root.setPointerCapture?.(event.pointerId);

      const onMove = moveEvent => {
        moved = moveEvent.clientX - startX;
        // Wrapped as we go: a long drag would otherwise push the track past the
        // end of its content and expose empty space.
        this.setRail(this.wrapRail(startRail + moved), false);
      };

      const onUp = upEvent => {
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
        window.removeEventListener("pointercancel", onUp);
        this.root.classList.remove("is-dragging");
        this.root.releasePointerCapture?.(upEvent.pointerId);

        if (Math.abs(moved) > 6) {
          // Swallow the click the drag would otherwise trigger on a card.
          this.root.addEventListener("click", swallow, { capture: true, once: true });
          const step = Math.abs(moved) > this.slides[0].offsetWidth * 0.18
            ? (moved < 0 ? 1 : -1)
            : 0;
          this.snapTo(this.nearestIndex() + step);
        }
        this.scheduleResume(RESUME_DELAY);
      };

      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
      window.addEventListener("pointercancel", onUp);
    };

    const swallow = event => {
      event.preventDefault();
      event.stopPropagation();
    };

    /**
     * Horizontal trackpad and shift+wheel gestures move the carousel. The
     * listener is passive and never calls `preventDefault`: in marquee mode the
     * viewport has `overflow: hidden`, so there is no native scroll to suppress,
     * and a blocking wheel listener would add latency to every vertical scroll
     * that happens to pass over a carousel.
     */
    const onWheel = event => {
      const horizontal = event.shiftKey ? event.deltaY : event.deltaX;
      const vertical = event.shiftKey ? 0 : event.deltaY;
      if (Math.abs(horizontal) <= Math.abs(vertical)) return;

      this.engage();
      this.setRail(this.wrapRail(this.rail0 - horizontal), false);
      clearTimeout(this.wheelTimer);
      this.wheelTimer = setTimeout(() => this.snapTo(this.nearestIndex()), 90);
    };

    const onPointerMove = event => {
      if (this.engaged) return;
      const card = event.target.closest(".slide");
      if (card === this.hoveredCard) return;
      this.hoveredCard?.classList.remove("is-hovered");
      this.hoveredCard = card && this.root.contains(card) ? card : null;
      this.hoveredCard?.classList.add("is-hovered");
      this.root.classList.toggle("is-hovering", Boolean(this.hoveredCard));
    };

    const onEnter = () => {
      this.hovering = true;
      clearTimeout(this.resumeTimer);
      this.evaluatePlayback();
    };

    const onLeave = () => {
      this.hovering = false;
      this.clearHover();
      this.scheduleResume(this.engaged ? RESUME_DELAY : 0);
      this.evaluatePlayback();
    };

    this.root.addEventListener("pointerdown", onPointerDown);
    this.root.addEventListener("wheel", onWheel, { passive: true });
    this.root.addEventListener("pointermove", onPointerMove, { passive: true });
    this.root.addEventListener("pointerenter", onEnter);
    this.root.addEventListener("pointerleave", onLeave);

    // The counter does not need 60 fps; polling the animation phase a few times
    // a second costs nothing and avoids a rAF loop purely for a label.
    this.counterTimer = setInterval(() => {
      if (this.animation?.playState === "running") this.updateCounter();
    }, 180);

    this.detachMode = () => {
      this.root.removeEventListener("pointerdown", onPointerDown);
      this.root.removeEventListener("wheel", onWheel);
      this.root.removeEventListener("pointermove", onPointerMove);
      this.root.removeEventListener("pointerenter", onEnter);
      this.root.removeEventListener("pointerleave", onLeave);
      this.clearHover();
    };
  }

  snapTo(index) {
    const clamped = Math.max(0, Math.min(this.centres.length - 1, index));
    this.moveByDelta(this.visualCentre(clamped) - this.viewportCentre);
    this.updateCounter();
  }

  /* ----------------------------------------------- native scroll mode -- */

  setupNativeScroll() {
    if (this.looping) this.root.scrollLeft = this.centreScroll(this.home);

    const onScroll = () => {
      if (this.scrollFrame) return;
      this.scrollFrame = requestAnimationFrame(() => {
        this.scrollFrame = 0;
        this.updateCounter();
      });
      clearTimeout(this.scrollEndTimer);
      this.scrollEndTimer = setTimeout(onSettled, SETTLE_DELAY);
    };

    // Re-centring only ever happens once motion has stopped: moving
    // `scrollLeft` during a fling cancels it. `fitLoop` guarantees there is
    // more duplicated content beyond the band than a fling can cross.
    const onSettled = () => {
      clearTimeout(this.scrollEndTimer);
      if (this.looping && this.unit) {
        const home = this.centreScroll(this.home);
        const drift = this.root.scrollLeft - home;
        const steps = Math.round(drift / this.unit);
        if (steps !== 0) this.root.scrollLeft -= steps * this.unit;
      }
      this.updateCounter();
    };

    this.root.addEventListener("scroll", onScroll, { passive: true });
    // `scrollend` is exact where it exists; the timeout above covers the rest.
    this.root.addEventListener("scrollend", onSettled);

    this.detachMode = () => {
      this.root.removeEventListener("scroll", onScroll);
      this.root.removeEventListener("scrollend", onSettled);
      clearTimeout(this.scrollEndTimer);
    };
  }

  centreScroll(index) {
    return this.centres[index] + this.inset - this.viewportCentre;
  }

  nativeNearestIndex() {
    const current = this.root.scrollLeft;
    let best = 0;
    let bestDistance = Infinity;
    for (let i = 0; i < this.centres.length; i += 1) {
      const distance = Math.abs(this.centreScroll(i) - current);
      if (distance < bestDistance) {
        bestDistance = distance;
        best = i;
      }
    }
    return best;
  }

  /* -------------------------------------------------------- playback -- */

  evaluatePlayback() {
    if (!this.animation) return;
    const play = this.sectionVisible && !this.engaged && !this.hovering && !document.hidden;

    if (play) this.animation.play();
    else this.animation.pause();

    this.root.classList.toggle("is-paused", !play);
  }

  engage() {
    this.engaged = true;
    this.root.classList.add("is-engaged");
    this.clearHover();
    this.evaluatePlayback();
    this.scheduleResume(RESUME_DELAY);
  }

  scheduleResume(delay) {
    clearTimeout(this.resumeTimer);
    if (!this.marqueeActive) return;
    this.resumeTimer = setTimeout(() => {
      this.engaged = false;
      this.root.classList.remove("is-engaged");
      this.evaluatePlayback();
    }, delay);
  }

  clearHover() {
    this.hoveredCard?.classList.remove("is-hovered");
    this.hoveredCard = null;
    this.root.classList.remove("is-hovering");
  }

  /* ------------------------------------------------------- observers -- */

  observeSection() {
    const section = this.root.closest(".carousel-section");
    if (!section) return;

    this.sectionObserver = new IntersectionObserver(
      ([entry]) => {
        this.sectionVisible = entry.isIntersecting && entry.intersectionRatio >= 0.35;
        if (!this.sectionVisible && this.engaged) this.scheduleResume(OFFSCREEN_RESUME_DELAY);
        this.evaluatePlayback();
      },
      { threshold: [0, 0.35, 0.6], rootMargin: "-10% 0px -10% 0px" }
    );
    this.sectionObserver.observe(section);
  }

  observeResize() {
    this.lastWidth = this.root.clientWidth;

    // Width only. The old code re-measured on every `resize` event, and on
    // Android that fires whenever the URL bar hides — which is exactly why the
    // carousels jumped while the page was being scrolled.
    this.resizeObserver = new ResizeObserver(() => {
      const width = this.root.clientWidth;
      if (width === this.lastWidth) return;
      this.lastWidth = width;
      this.relayout();
    });
    this.resizeObserver.observe(this.root);
  }

  relayout() {
    const anchor = (this.marqueeActive ? this.nearestIndex() : this.nativeNearestIndex()) % this.setSize;
    this.measure();
    if (this.looping) this.fitLoop();

    if (this.marqueeActive) {
      this.rebuildMarqueeTiming();
      this.snapTo(this.home + anchor);
    } else {
      this.root.scrollLeft = this.centreScroll(this.home + anchor);
    }
    this.updateCounter();
  }

  /** Keeps the drift rate constant when the slides change width. */
  rebuildMarqueeTiming() {
    if (!this.animation) return;
    const duration = (this.unit / SPEED) * 1000;
    const progress = (Number(this.animation.currentTime) || 0) % duration;
    this.animation.effect.setKeyframes([
      { transform: "translate3d(0,0,0)" },
      { transform: `translate3d(${-this.unit}px,0,0)` }
    ]);
    this.animation.effect.updateTiming({ duration });
    this.animation.currentTime = progress;
  }

  refreshMode() {
    this.measure();
    if (this.looping) this.fitLoop();
    this.applyMode();
  }

  updateCounter() {
    if (!this.counter || !this.setSize) return;
    const index = (this.marqueeActive ? this.nearestIndex() : this.nativeNearestIndex()) % this.setSize;
    this.counter.textContent = `${String(index + 1).padStart(2, "0")} / ${String(this.setSize).padStart(2, "0")}`;
  }

  /* ------------------------------------------------------ navigation -- */

  move(step) {
    if (this.marqueeActive) {
      this.engage();
      this.snapTo(this.nearestIndex() + step);
      return;
    }

    const target = this.nativeNearestIndex() + step;
    const clamped = Math.max(0, Math.min(this.centres.length - 1, target));
    this.root.scrollTo({ left: this.centreScroll(clamped), behavior: scrollBehavior() });
  }

  bindCommon() {
    this.root.addEventListener("keydown", event => {
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      event.preventDefault();
      this.move(event.key === "ArrowRight" ? 1 : -1);
    });
  }
}

export function initCarousels() {
  const instances = new Map();

  document.querySelectorAll(".carousel").forEach((root, index) => {
    instances.set(root.id, new Carousel(root, index));
  });

  document.querySelectorAll("[data-action]").forEach(button => {
    button.addEventListener("click", () => {
      instances.get(button.dataset.target)?.move(button.dataset.action === "next" ? 1 : -1);
    });
  });

  document.addEventListener("visibilitychange", () => {
    instances.forEach(carousel => carousel.evaluatePlayback());
  });

  // Plugging in a mouse, rotating a tablet or crossing the breakpoint swaps the
  // mode cleanly instead of leaving a half-configured carousel behind.
  for (const query of [finePointer, wideEnough, reducedMotion]) {
    query.addEventListener("change", () => {
      instances.forEach(carousel => carousel.refreshMode());
    });
  }

  return instances;
}
