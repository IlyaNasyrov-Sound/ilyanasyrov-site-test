/**
 * Single source of truth for every piece of copy on the site.
 * `tools/build.mjs` renders this into static HTML — nothing here is fetched
 * or evaluated in the browser.
 *
 * `image` values are base names; the build resolves them to the responsive
 * AVIF/WebP/JPEG variants produced by `tools/optimize-images.mjs`.
 */
export const site = {
  lang: "en",
  title: "Ilya Nasyrov — Lead Sound Designer & Composer",
  description:
    "Ilya Nasyrov — Lead Sound Designer, Composer and Audio Implementation specialist for games and interactive media.",
  origin: "https://ilyanasyrov.com/",
  themeColor: "#a9cda9",
  social: {
    title: "Ilya Nasyrov — Lead Sound Designer & Composer",
    description: "Game audio, original music and technical audio implementation.",
    image: "assets/meta/og-cover.jpg"
  },

  nav: [
    { id: "main", label: "Main" },
    { id: "projects", label: "Projects" },
    { id: "trailers", label: "Trailers" },
    { id: "music", label: "Music" },
    { id: "showreel", label: "Showreel" },
    { id: "about", label: "About" },
    { id: "contact", label: "Contact" }
  ],

  hero: {
    eyebrow: "Portfolio · 2026",
    name: ["ILYA", "NASYROV"],
    role: "sound designer & composer",
    note: "Games · Interactive audio · Music",
    portrait: { image: "ilya-nasyrov", alt: "Ilya Nasyrov playing drums" }
  },

  profile: {
    about:
      "Sound designer, composer and audio implementation specialist working across games, trailers and interactive media. I create original sound, music and complete audio systems — from first concept to implementation, mix and final polish.",
    skills: [
      "Sound Design",
      "Audio Implementation",
      "Interactive Music",
      "Mixing",
      "Unreal Engine 5",
      "MetaSounds",
      "Blueprints",
      "Unity",
      "FMOD",
      "Wwise",
      "Logic Pro",
      "Reaper"
    ],
    education: [
      { school: "XSSR Academy", program: "Sound Design" },
      { school: "M. P. Mussorgsky Music College", program: "Pop / Jazz Drums" }
    ],
    links: [
      { label: "CV", url: "assets/cv/Ilya_Nasyrov_CV_EN.pdf" },
      { label: "LinkedIn", url: "https://www.linkedin.com/in/ilya-nasyrov-music/" },
      { label: "Telegram", url: "https://t.me/ilyanasyrov" },
      {
        label: "YouTube",
        url: "https://youtube.com/playlist?list=PL_ezhlvd5KvFqn3x2E0vcDoRaB7_Vhls4&si=T_ptgayIVjqylpce"
      }
    ],
    contacts: [
      { label: "Email", value: "ilia.nasyrov.sd@gmail.com", url: "mailto:ilia.nasyrov.sd@gmail.com" },
      { label: "Telegram", value: "@ilyanasyrov", url: "https://t.me/ilyanasyrov" },
      { label: "LinkedIn", value: "Ilya Nasyrov", url: "https://www.linkedin.com/in/ilya-nasyrov-music/" },
      {
        label: "YouTube",
        value: "Selected Works",
        url: "https://youtube.com/playlist?list=PL_ezhlvd5KvFqn3x2E0vcDoRaB7_Vhls4&si=T_ptgayIVjqylpce"
      },
      { label: "Resume", value: "Download PDF", url: "assets/cv/Ilya_Nasyrov_CV_EN.pdf" }
    ]
  },

  sections: {
    projects: { eyebrow: "Selected work", heading: "Projects" },
    trailers: { eyebrow: "Video work", heading: "Trailers" },
    music: { eyebrow: "Compositions & releases", heading: "Music" },
    showreel: { eyebrow: "Selected works playlist", heading: "Showreel" },
    about: { eyebrow: "Profile", heading: "About" },
    contact: { eyebrow: "Available for selected projects", heading: "Let’s work<br>together." }
  },

  projects: [
    {
      title: "Gatekeeper",
      studio: "Gravity Lagoon",
      role: "Lead Sound Designer · Composer · Audio Implementation",
      genre: "Action roguelite",
      image: "gatekeeper",
      accent: "#d73930",
      description:
        "Lead sound design and music for Gatekeeper, including interactive music, SFX, Unity and FMOD implementation, and promotional audio.",
      responsibilities: [
        "Interactive music and original soundtrack",
        "Character, enemy, combat and ability SFX",
        "Unity and FMOD audio implementation",
        "Music and sound for promotional materials"
      ],
      tags: ["Unity", "FMOD", "Sound Design", "Music"],
      videos: [
        { label: "Main Trailer", url: "https://youtu.be/UnollyZGGR0?si=ZtTIev6fBsrMzUcI" },
        { label: "Sound Design", url: "https://youtu.be/gBgb6dyrwEI?si=zYsUc0p-gRILVkuJ" },
        { label: "Gameplay", url: "https://youtu.be/NnVnMTMiSK8?si=U3h7P-GR9hjiUvI1" }
      ]
    },
    {
      title: "Dreadmoor",
      studio: "DreamDock",
      role: "Lead Sound Designer · Composer · Audio Implementation",
      genre: "Atmospheric survival adventure",
      image: "dreadmoor",
      accent: "#5d8070",
      badge: "Coming soon",
      description:
        "Lead Sound Designer for an unannounced AA project built in Unreal Engine 5, covering SFX, music and interactive audio systems.",
      responsibilities: [
        "Gameplay, interaction and environmental sound design",
        "Interactive music and systemic ambience",
        "MetaSounds, Sound Cues and Blueprint implementation",
        "Mixing, spatial audio and final gameplay polish"
      ],
      tags: ["Unreal Engine 5", "MetaSounds", "Blueprints", "Gameplay Audio"],
      videos: [{ label: "Official Demo Trailer", url: "https://youtu.be/_ZXYvPMZjlk?si=ndmSPKwoVpL3ww5E" }],
      placeholder: "Showreel soon"
    },
    {
      title: "Casual & Mobile Projects",
      studio: "Selected studios & clients",
      role: "Sound Designer · Composer · Audio Implementation",
      genre: "Casual · Mobile · Puzzle",
      image: "casual",
      accent: "#42a6e8",
      description:
        "Audio production for mobile games, applications and animation: original music, SFX, mixing and Unity implementation.",
      responsibilities: ["Kimikosoft", "Puzzle Point", "AlexPlay", "tinyBuild — Divide By Sheep 2"],
      tags: ["Unity", "Mobile", "Animation", "Music"],
      videos: [{ label: "Casual Games Showreel", url: "https://youtu.be/c6lTKnuEhJc?si=WBUiyMY9SLjbdpbc" }]
    }
  ],

  trailers: [
    {
      title: "Gatekeeper — Cinematic Version",
      type: "Cinematic trailer · Sound design · Mix",
      url: "https://youtu.be/Ava05SYhg1I?si=oiWwu_rDrDkMUSyV"
    },
    {
      title: "Ghost Watchers",
      type: "Trailer sound design · Editing · Mix",
      url: "https://youtu.be/be_tjQmUf7Y?si=HmhZwo076wslT1wm"
    },
    {
      title: "Divide By Sheep 2",
      type: "Trailer sound design · Music · Mix",
      url: "https://youtu.be/YEZYSWKJ2JM?si=Is0O82SgSifLmmm1"
    }
  ],

  music: [
    {
      title: "Composer Reel",
      type: "Original music for games, apps and film",
      video: { label: "Play on YouTube", url: "https://youtu.be/Sdum5Hx5KaU" },
      tracklist: [
        {
          group: "Dungers (App)",
          tracks: [
            ["00:00", "Ballad of the Broken Wing"],
            ["01:15", "Into the Dragonspire Depths"],
            ["02:09", "Crown of the Last Dragon"],
            ["03:00", "Whispers of the Ember King"],
            ["03:52", "Throne of Smoke and Bone"]
          ]
        },
        {
          group: "Funeral Suit (Short Film)",
          tracks: [
            ["04:51", "Grey Gloves"],
            ["05:18", "Waltz for the Forgotten"],
            ["07:12", "The Last Button"],
            ["07:30", "Rain on Black Cloth"]
          ]
        }
      ],
      platforms: [
        { label: "Apple Music", url: "https://music.apple.com/us/artist/ilya-nasyrov/1784642991", kind: "apple" },
        { label: "SoundCloud", url: "https://on.soundcloud.com/kX6GBqpOOrNhZMvB2J", kind: "soundcloud" }
      ]
    },
    {
      title: "Gatekeeper Original Soundtrack",
      type: "Original game soundtrack",
      description:
        "Original score for Gatekeeper, combining atmospheric themes, combat energy and the game’s evolving sci-fi world.",
      spotifyEmbed:
        "https://open.spotify.com/embed/album/0FtcsRihWJOZno1p98a0z6?utm_source=generator&theme=0&si=33b4cc84d0354d6c",
      links: [{ label: "Open in Spotify", url: "https://open.spotify.com/album/0FtcsRihWJOZno1p98a0z6" }]
    }
  ],

  showreel: {
    title: "Showreel",
    type: "Selected sound design, music and audio implementation work",
    copy: "General portfolio playlist featuring selected game audio, trailers, music and implementation work.",
    linkLabel: "Open full playlist on YouTube ↗",
    playlistId: "PL_ezhlvd5KvFqn3x2E0vcDoRaB7_Vhls4",
    posterVideoId: "Sdum5Hx5KaU",
    url: "https://youtube.com/playlist?list=PL_ezhlvd5KvFqn3x2E0vcDoRaB7_Vhls4&si=e306Hqea-tXpXVzM"
  }
};
