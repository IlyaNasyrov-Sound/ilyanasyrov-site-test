/**
 * Renders the complete static page from `src/content/site.js`.
 *
 * Everything the visitor reads exists in the served HTML — the browser never
 * builds markup at runtime. JavaScript only wires up behaviour on top of it.
 */

const escapeMap = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const esc = value => String(value).replace(/[&<>"']/g, char => escapeMap[char]);

/** Extracts the 11-character video id from any YouTube URL shape. */
export function youTubeId(url) {
  const parsed = new URL(url, "https://youtube.com");
  if (parsed.hostname.endsWith("youtu.be")) return parsed.pathname.slice(1).split("/")[0];
  return parsed.searchParams.get("v") || parsed.pathname.match(/\/(?:embed|shorts)\/([^/?]+)/)?.[1] || "";
}

/**
 * Builds a <picture> from the variants `tools/optimize-images.mjs` produced.
 * `manifest` maps a base name to the widths available for it.
 */
function picture(manifest, name, { alt, sizes, className = "", loading = "lazy", fetchpriority }) {
  const widths = manifest[name];
  if (!widths?.length) throw new Error(`No image variants generated for "${name}"`);

  const srcset = format => widths.map(w => `assets/images/${name}-${w}.${format} ${w}w`).join(", ");
  const fallbackWidth = widths[widths.length - 1];
  const { width, height } = manifest.dimensions[`${name}-${fallbackWidth}`];

  return `<picture>
<source type="image/avif" srcset="${srcset("avif")}" sizes="${sizes}">
<source type="image/webp" srcset="${srcset("webp")}" sizes="${sizes}">
<img class="${className}" src="assets/images/${name}-${fallbackWidth}.jpg" srcset="${srcset("jpg")}" sizes="${sizes}"
 width="${width}" height="${height}" alt="${esc(alt)}" loading="${loading}" decoding="async"${
   fetchpriority ? ` fetchpriority="${fetchpriority}"` : ""
 }>
</picture>`;
}

/**
 * The one and only way video is presented: a poster with a play control that
 * hands off to the shared lightbox. No third-party iframe exists on the page
 * until the visitor asks for one.
 */
function videoFacade({ id, playlist, title, poster, sizes, className = "" }) {
  const target = playlist ? `data-playlist="${esc(playlist)}"` : `data-video="${esc(id)}"`;
  return `<button type="button" class="video-facade ${className}" ${target} aria-label="Play ${esc(title)}">
<img class="video-facade__poster" src="${esc(poster)}" alt="" width="480" height="360" loading="lazy" decoding="async" sizes="${sizes}">
<span class="video-facade__play" aria-hidden="true"><svg viewBox="0 0 24 24" focusable="false"><path d="M8 5.5v13l11-6.5z"/></svg></span>
</button>`;
}

const ytPoster = id => `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;

/** Declared once so the hero's preload and its <img> can never disagree. */
const HERO_SIZES = "(max-width: 900px) 82vw, (max-width: 1100px) 36vw, 25vw";

const socialIcons = {
  // A wordmark keeps all four controls the same circle instead of one wide
  // pill; the document badge on the rim still says "this is a file".
  CV:
    '<span class="cv-mark" aria-hidden="true">CV</span>' +
    '<span class="cv-badge" aria-hidden="true"><svg viewBox="0 0 24 24" focusable="false"><path d="M6 2h8l4 4v16H6z"/><path d="M14 2v5h5M9 12h6M9 16h6"/></svg></span>',
  LinkedIn: '<span class="linkedin-mark" aria-hidden="true">in</span>',
  Telegram:
    '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="m3 11 17-7-4 16-5-5-3 3 1-5z"/><path d="m9 13 7-5"/></svg>',
  YouTube:
    '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><rect x="3" y="6" width="18" height="12" rx="3"/><path d="m10 9 5 3-5 3z"/></svg>'
};

/** "01:15" -> 75; also handles "1:02:03". */
export const timeToSeconds = stamp =>
  stamp.split(":").reduce((total, part) => total * 60 + Number(part), 0);

/* ------------------------------------------------------------------ head -- */

function head(site, assets, manifest) {
  const heroName = site.hero.portrait.image;
  const heroSrcset = manifest[heroName]
    .map(width => `assets/images/${heroName}-${width}.avif ${width}w`)
    .join(", ");

  return `<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${esc(site.title)}</title>
<meta name="description" content="${esc(site.description)}">
<meta name="theme-color" content="${site.themeColor}">
<link rel="canonical" href="${site.origin}">

<meta property="og:type" content="website">
<meta property="og:url" content="${site.origin}">
<meta property="og:title" content="${esc(site.social.title)}">
<meta property="og:description" content="${esc(site.social.description)}">
<meta property="og:image" content="${site.origin}${site.social.image}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(site.social.title)}">
<meta name="twitter:description" content="${esc(site.social.description)}">
<meta name="twitter:image" content="${site.origin}${site.social.image}">

<link rel="icon" href="assets/meta/favicon.svg" type="image/svg+xml">

<link rel="preload" href="assets/fonts/manrope-latin-var.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="assets/fonts/inter-latin-var.woff2" as="font" type="font/woff2" crossorigin>
<!-- Mirrors the hero image sources exactly. A plain href preload would fetch a
     candidate the browser never selects, wasting the download entirely.
     Browsers without AVIF skip this and fall back through the source list. -->
<link rel="preload" as="image" type="image/avif" imagesrcset="${heroSrcset}" imagesizes="${HERO_SIZES}" fetchpriority="high">
<link rel="stylesheet" href="assets/css/site.css?v=${assets.version}">
<script src="assets/js/site.js?v=${assets.version}" defer></script>`;
}

/* ------------------------------------------------------------ components -- */

function sideNav(site) {
  const links = site.nav
    .map(
      (item, index) =>
        `<a href="#${item.id}" class="nav-link${index === 0 ? " is-active" : ""}">${esc(item.label)}</a>`
    )
    .join("");
  return `<aside class="side-nav">
<a class="brand-mini" href="#main">IN</a>
<nav class="side-nav__scroller" aria-label="Sections"><div class="side-nav__links">${links}</div></nav>
</aside>`;
}

/**
 * Mobile-only section rail. Duplicates the navigation as tick marks down the
 * side of the screen, so jumping between sections does not mean scrolling the
 * tab strip first. Hidden from assistive tech: the header nav above already
 * exposes the same destinations, and announcing them twice helps nobody.
 */
function sectionDots(site) {
  const dots = site.nav
    .map(
      (item, index) =>
        `<a class="section-dot${index === 0 ? " is-active" : ""}" href="#${item.id}" tabindex="-1"><span></span></a>`
    )
    .join("");
  return `<div class="section-dots" aria-hidden="true">${dots}</div>`;
}

function hero(site, manifest) {
  const heroLinks = site.profile.links
    .map(link => `<a href="${esc(link.url)}"${link.url.startsWith("http") ? ' target="_blank" rel="noreferrer"' : ""}>${esc(link.label)}</a>`)
    .join("");

  const icons = site.profile.links
    .map(link => {
      const external = link.url.startsWith("http") ? ' target="_blank" rel="noreferrer"' : "";
      return `<a class="social-icon-link social-icon-${link.label.toLowerCase()}" href="${esc(link.url)}"${external} aria-label="${esc(link.label)}">${socialIcons[link.label] ?? socialIcons.CV}</a>`;
    })
    .join("");

  return `<section id="main" class="section hero">
<div class="hero-top">
<div class="hero-title-block">
<p class="eyebrow">${esc(site.hero.eyebrow)}</p>
<h1>${site.hero.name.map(esc).join("<br>")}</h1>
<div class="hero-links">${heroLinks}</div>
</div>
<figure class="hero-portrait">${picture(manifest, site.hero.portrait.image, {
    alt: site.hero.portrait.alt,
    sizes: HERO_SIZES,
    loading: "eager",
    fetchpriority: "high"
  })}</figure>
<div class="hero-social-icons" aria-label="Social links">${icons}</div>
</div>
<div class="hero-bottom">
<p class="hero-role">${esc(site.hero.role)}</p>
<p class="hero-note">${esc(site.hero.note)}</p>
</div>
</section>`;
}

function carouselSection(id, meta, cards) {
  return `<section id="${id}" class="section carousel-section">
<div class="section-heading">
<div><p class="eyebrow">${esc(meta.eyebrow)}</p><h2>${esc(meta.heading)}</h2></div>
<div class="carousel-controls">
<button type="button" class="arrow" data-action="prev" data-target="${id}-carousel" aria-label="Previous card"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M15 5 8 12l7 7"/></svg></button>
<span class="carousel-count" id="${id}-count" aria-live="off"></span>
<button type="button" class="arrow" data-action="next" data-target="${id}-carousel" aria-label="Next card"><svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="m9 5 7 7-7 7"/></svg></button>
</div>
</div>
<div id="${id}-carousel" class="carousel viewport" tabindex="0" role="region" aria-label="${esc(meta.heading)}">
<div class="carousel-rail"><div class="carousel-track">${cards}</div></div>
</div>
</section>`;
}

function projectCard(project, manifest) {
  const choices = project.videos
    .map(video => {
      const id = youTubeId(video.url);
      return `<button type="button" class="media-choice" data-video="${id}" aria-label="Play ${esc(project.title)} — ${esc(video.label)}">
<span class="media-choice-thumb">${picture(manifest, `${project.image}-thumb`, {
        alt: "",
        className: "media-choice-thumb__image",
        sizes: "(max-width: 760px) 82px, 142px"
      })}<span class="media-choice-play" aria-hidden="true"><svg viewBox="0 0 24 24" focusable="false"><path d="M8 5.5v13l11-6.5z"/></svg></span></span>
<span class="media-choice-text">${esc(video.label)}</span>
</button>`;
    })
    .join("");

  const placeholder = project.placeholder
    ? `<div class="media-choice media-choice-placeholder">
<span class="media-choice-thumb placeholder-thumb"><span class="placeholder-icon" aria-hidden="true">+</span></span>
<span class="media-choice-text">${esc(project.placeholder)}</span>
</div>`
    : "";

  return `<article class="slide visual-card project-card" data-accent="${project.accent}">
${picture(manifest, project.image, {
    alt: `${project.title} key art`,
    className: "card-background",
    sizes: "(max-width: 760px) 88vw, min(82vw, 1320px)"
  })}
<div class="card-shade" aria-hidden="true"></div>
${project.badge ? `<span class="badge">${esc(project.badge)}</span>` : ""}
<div class="project-card-layout">
<div class="project-copy">
<p class="small-label">${esc(project.studio)} · ${esc(project.genre)}</p>
<h3 class="project-title">${esc(project.title)}</h3>
<p class="overlay-role">${esc(project.role)}</p>
<div class="project-copy-extra">
<p class="description">${esc(project.description)}</p>
<ul class="responsibilities">${project.responsibilities.map(item => `<li>${esc(item)}</li>`).join("")}</ul>
<div class="tags">${project.tags.map(tag => `<span class="tag">${esc(tag)}</span>`).join("")}</div>
</div>
</div>
<div class="project-media-menu" aria-label="${esc(project.title)} media">
<div class="media-choice-grid">${choices}${placeholder}</div>
</div>
</div>
</article>`;
}

function trailerCard(item) {
  const id = youTubeId(item.url);
  return `<article class="slide embed-card">
<div class="embed-card-copy">
<p class="small-label">${esc(item.type)}</p>
<h3 class="media-title">${esc(item.title)}</h3>
</div>
<div class="media-frame">${videoFacade({
    id,
    title: item.title,
    poster: ytPoster(id),
    sizes: "(max-width: 900px) 80vw, 44vw"
  })}</div>
</article>`;
}

function musicCard(item) {
  const tracklist = item.tracklist
    ? `<div class="tracklist">${item.tracklist
        .map(
          group => `<div class="tracklist-group">
<h4>${esc(group.group)}</h4>
${group.tracks
  .map(
    ([stamp, name]) =>
      `<div class="track-row"><a href="${esc(item.video.url)}&amp;t=${timeToSeconds(stamp)}" target="_blank" rel="noreferrer"><time>${esc(stamp)}</time><span>${esc(name)}</span></a></div>`
  )
  .join("")}
</div>`
        )
        .join("")}</div>`
    : "";

  const platforms = item.platforms
    ? `<div class="music-platform-links">${item.platforms
        .map(
          platform =>
            `<a class="music-platform-link ${platform.kind}" href="${esc(platform.url)}" target="_blank" rel="noreferrer"><span class="platform-icon" aria-hidden="true">${platform.kind === "apple" ? "♪" : "☁"}</span><span>${esc(platform.label)}</span></a>`
        )
        .join("")}</div>`
    : "";

  const video = item.video
    ? `<div class="media-frame">${videoFacade({
        id: youTubeId(item.video.url),
        title: item.title,
        poster: ytPoster(youTubeId(item.video.url)),
        sizes: "(max-width: 900px) 80vw, 44vw"
      })}</div>`
    : "";

  /* The Spotify player is audio, not a lightbox target: it mounts in place the
     first time the card scrolls into view, and unmounts when it leaves. */
  const spotify = item.spotifyEmbed
    ? `<div class="spotify-embed-wrap standalone-spotify" data-embed="${esc(item.spotifyEmbed)}" data-embed-title="${esc(item.title)} on Spotify"></div>`
    : "";

  const links = item.links
    ? `<div class="embed-card-links">${item.links
        .map(
          link =>
            `<a class="link-button" href="${esc(link.url)}" target="_blank" rel="noreferrer">${esc(link.label)}</a>`
        )
        .join("")}</div>`
    : "";

  return `<article class="slide embed-card music-embed-card${item.spotifyEmbed ? " has-spotify" : ""}${item.tracklist ? " has-tracklist" : ""}">
<div class="embed-card-copy">
<p class="small-label">${esc(item.type)}</p>
<h3 class="media-title">${esc(item.title)}</h3>
${item.description ? `<p class="music-description">${esc(item.description)}</p>` : ""}
${tracklist}
${platforms}
</div>
${video}${spotify}${links}
</article>`;
}

function showreel(site) {
  const item = site.showreel;
  return `<section id="showreel" class="section showreel-section">
<div class="section-heading"><div><p class="eyebrow">${esc(site.sections.showreel.eyebrow)}</p><h2>${esc(site.sections.showreel.heading)}</h2></div></div>
<article class="showreel-card">
<div class="showreel-copy">
<p class="small-label">${esc(item.type)}</p>
<h3>${esc(item.title)}</h3>
<p>${esc(item.copy)}</p>
<a class="showreel-link" href="${esc(item.url)}" target="_blank" rel="noreferrer">${esc(item.linkLabel)}</a>
</div>
<div class="showreel-player">${videoFacade({
    playlist: item.playlistId,
    title: `${item.title} playlist`,
    poster: ytPoster(item.posterVideoId),
    sizes: "(max-width: 1100px) 90vw, 55vw"
  })}</div>
</article>
</section>`;
}

function about(site) {
  return `<section id="about" class="section about-section">
<div class="section-heading"><div><p class="eyebrow">${esc(site.sections.about.eyebrow)}</p><h2>${esc(site.sections.about.heading)}</h2></div></div>
<div class="about-grid">
<p class="about-copy">${esc(site.profile.about)}</p>
<div class="about-side">
<p class="small-label">Selected skills</p>
<div class="chips">${site.profile.skills.map(skill => `<span class="chip">${esc(skill)}</span>`).join("")}</div>
<div class="education-block">
<p class="small-label">Education</p>
<div class="education-list">${site.profile.education
    .map(item => `<div class="education-item"><strong>${esc(item.school)}</strong><span>${esc(item.program)}</span></div>`)
    .join("")}</div>
</div>
</div>
</div>
</section>`;
}

function contact(site, year) {
  const rows = site.profile.contacts
    .map(
      contactItem =>
        `<a class="contact-row" href="${esc(contactItem.url)}"${contactItem.url.startsWith("http") ? ' target="_blank" rel="noreferrer"' : ""}><span>${esc(contactItem.label)}</span><span>${esc(contactItem.value)} ↗</span></a>`
    )
    .join("");

  return `<section id="contact" class="section contact-section">
<div><p class="eyebrow">${esc(site.sections.contact.eyebrow)}</p><h2>${site.sections.contact.heading}</h2></div>
<div class="contact-links">${rows}</div>
<footer><span>© ${year} Ilya Nasyrov</span><a href="#main">Back to top ↑</a></footer>
</section>`;
}

/* ----------------------------------------------------------------- page --- */

export function renderPage({ site, manifest, assets, year }) {
  const body = `<a class="skip-link" href="#main">Skip to content</a>
<div class="backdrop" aria-hidden="true"><span class="backdrop__glow backdrop__glow--warm"></span><span class="backdrop__glow backdrop__glow--cool"></span><span class="backdrop__veil"></span></div>
<div class="film" aria-hidden="true"><span class="film__grain"></span></div>
${sideNav(site)}
${sectionDots(site)}
<main id="content">
${hero(site, manifest)}
${carouselSection("projects", site.sections.projects, site.projects.map(project => projectCard(project, manifest)).join(""))}
${carouselSection("trailers", site.sections.trailers, site.trailers.map(trailerCard).join(""))}
${carouselSection("music", site.sections.music, site.music.map(musicCard).join(""))}
${showreel(site)}
${about(site)}
${contact(site, year)}
</main>
<dialog class="lightbox" id="lightbox" aria-label="Media player">
<div class="lightbox-frame">
<button type="button" class="lightbox-close" aria-label="Close player">&times;</button>
<div class="lightbox-inner"></div>
</div>
</dialog>`;

  return `<!doctype html>
<html lang="${site.lang}">
<head>
${head(site, assets, manifest)}
</head>
<body>
${body}
</body>
</html>
`;
}
