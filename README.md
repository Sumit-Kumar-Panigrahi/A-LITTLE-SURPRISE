# A Little Birthday Surprise · For SUP

A cinematic, single-page birthday surprise: a midnight sky, realistic golden fireworks, five personal photo reveals, a grand finale, and a few words that stay with you. Built with React, TypeScript, Vite, Three.js, GSAP, the Web Audio API, and hand-written CSS.

> `A Little Birthday Surprise | For SUP` — *A little birthday surprise, written in fireworks and filled with memories made just for you.*

---

## 1. Run it locally

Requirements: Node.js 20+ (tested on Node 24) and npm. No backend, API keys or paid services are needed.

```bash
npm install
npm run dev
```

Open **http://127.0.0.1:5180/** (Vite is pinned to port 5180 so it does not collide with other projects; if that port is busy, Vite prints the port it chose). Click **Begin the surprise** — the click is what unlocks browser audio.

| Script | What it does |
| --- | --- |
| `npm run dev` | Start the dev server on `127.0.0.1:5180` |
| `npm run build` | Type-check (`tsc -b`) and create the production bundle in `dist/` |
| `npm run preview` | Serve the production build on `127.0.0.1:4180` |
| `npm run typecheck` | TypeScript only, no emit |
| `npm run generate:audio` | Re-synthesize the original WAV sound set in `public/audio/` |
| `npm run generate:placeholders` | Re-draw the five placeholder images in `public/photos/` |
| `npm run generate:og` | Re-render `public/og-image.png` (1200 × 630) |

`generate:*` and QA scripts use `playwright-core` with your installed Chrome or Edge (override with `CHROME_PATH`). The generated assets are already committed to `public/`, so you only need those scripts if you want to change them.

---

## 2. Replacing the five photographs

**Just overwrite the files. No code changes are required.**

```
public/photos/photo-01.jpg   ← first reveal
public/photos/photo-02.jpg   ← second reveal
public/photos/photo-03.jpg   ← third reveal
public/photos/photo-04.jpg   ← fourth reveal
public/photos/photo-05.jpg   ← fifth reveal
```

- Keep the same file names and the `.jpg` extension. You can also replace them with `.jpg` files exported from any tool (sRGB, quality 85–92, long edge about 1200–2000 px is ideal).
- Any aspect ratio works. Each photo is shown whole, `object-fit: contain`, centred inside the vintage frame: nothing is cropped, stretched or recoloured. Landscape, portrait and square photos are all fine.
- Each photo gets its own rocket, its own explosion, and its own reveal. The order is 01 → 05, and the caption under the frame reads `Memory 01 / 05` … `Memory 05 / 05`.
- The included placeholders are original procedural artwork (dusk sea, sky lanterns, lone tree, rainy window, rooftop string lights) with a small "Placeholder · replace with a favourite memory" line. Overwrite them with your own memories before sharing.
- If your photos are already preloaded before the first click; if the browser misses one, the frame shows a dark window rather than breaking the show.

Optional polish: the full-screen photo scrim and the dimming of fireworks spill are tuned in `src/styles/index.css` (`.photo-scrim`) and `src/experience/three/ParticlePool.ts` (`setGain`), not in the photo files.

---

## 3. What happens, in order

| # | Scene | Timing (show clock) |
| --- | --- | --- |
| 0 | **Night sky + Start overlay.** Ambient twinkling stars, soft cloud drift, an occasional shooting star. Music/sound is silent until the click. | until click, then `2.45 s` quiet pause |
| 1 | **HAPPY BIRTHDAY.** One golden dahlia shell at upper centre. When it bursts, `HAPPY` / `BIRTHDAY` arrives in staggered warm-gold serif lettering. | rise `1.86 s` + hold `4.75 s` |
| 2 | **SUP.** One champagne-gold chrysanthemum. `SUP` arrives in handwritten calligraphy (Great Vibes) with drifting gold sparkles. | rise `1.90 s` + hold `4.95 s` |
| 3 | **Photo 01–05.** Five separate rockets, five separate shells (chrysanthemum → peony → crossette → willow → double ring), each revealing one framed photograph. Fireworks gently dim while a photo is on screen. | each: rise `~1.7 s` + hold `5.15 s` |
| 4 | **Grand finale.** 25 shells over ~18 s in five waves: opening pair, giant centre dahlia, twin palms, rose-gold double ring, amber crossettes, peony / willow / amber chrysanthemum trio, low strobe pair, second large dahlia, twin cascading willows, high trio, five-shell fan volley, farewell palm + crossette. Larger bursts, smoke, falling embers and crackle. | `~23.8 s` incl. lead-in and settling tail |
| 5 | **Final wishes.** On a quieter sky with a few slowly fading golden motes: first *"Keep a little wonder in your heart, a little sparkle in your eyes, and never stop being you."*, then after a pause *"The fireworks may fade, but may the happiness of today stay with you long after."*, then `Happy Birthday, SUP.`, then the **Replay** button. | lines appear over `~10 s` |

**Replay** cancels every spark, scheduled finale shell, sound and timer for the current run, resets the engine clock, restarts the night ambience, and runs the entire sequence again from Scene 01.

All timings live in `src/experience/config.ts` (`TIMING`, `SHOW_SPECS`, `FINALE_SHOTS`).

---

## 4. Architecture

```
index.html                     metadata, Open Graph / Twitter tags, noscript fallback
public/
  favicon.svg                  SUP lettermark
  og-image.png                 1200 × 630 share card
  photos/photo-01…05.jpg       replaceable memories
  audio/*.wav                  original synthesized sound set
scripts/
  generate-audio.mjs           offline procedural sound design (no samples)
  generate-og.mjs              renders the share card with system Chrome
  generate-placeholders.mjs    draws the five placeholder photographs
src/
  main.tsx                     entry: fonts, CSS, React root
  App.tsx                      lifecycle, preloading, engine + audio + director wiring
  components/
    StartOverlay.tsx           Scene 0 title + "Begin the surprise" (audio unlock)
    RevealStage.tsx            HAPPY BIRTHDAY / SUP / photo frame + GSAP timelines
    FinalWishes.tsx            staged wishes, golden motes, Replay button
    SoundToggle.tsx            small mute/unmute control (top-right)
    Icons.tsx                  hand-drawn SVG icons
  styles/index.css             art direction, typography, responsive rules, reduced motion
  experience/
    types.ts                   shared interfaces (engine, director, specs)
    config.ts                  the whole show: specs, timings, finale, palettes
    quality.ts                 device tier detection + reduced-motion + QA URL flags
    bursts.ts                  firework patterns → particle initial conditions
    AudioEngine.ts             Web Audio loading, scheduling, ambience, mute, compressor
    Director.ts                the scene sequencer
    createEngine.ts            picks WebGL engine or Canvas 2D fallback
    three/
      ThreeShowEngine.ts       Three.js renderer, rockets, shells, shake, waits/events
      ParticlePool.ts          typed-array particle system + GPU buffers
      SkyBackdrop.ts           star shader, cloud shader, glow texture
      SmokeFlares.ts           additive flash sprites + alpha-blended smoke
    fallback/
      Canvas2DShowEngine.ts    complete Canvas 2D fallback with the same API
```

### Data flow

`App.tsx` creates the renderer (`createShowEngine`) and an `AudioEngine`, then a `ShowDirector` that owns the timeline. The director writes a small immutable `DirectorState` (`phase`, `revealActive`, `photoIndex`, `wishStage`, `soundOn`…) to React. React renders declaratively from that state; GSAP animates the DOM overlays; the engine animates the sky. The director never uses `setTimeout`: every wait goes through `engine.wait(seconds)`, which resolves on the engine's own simulation clock. That keeps visuals, reveals and replay coherent even at high test speeds.

### Fireworks approach

- **No particle is baked into an image or a video.** Every spark is simulated each frame.
- A rocket is a separate ballistic body (fixed timestep integration) with an exhaust trail. When it reaches its apex, `bursts.ts` turns the shell's `FireworkSpec` (pattern, palette, scale, target) into a burst of particle initial conditions.
- **Particles** (`ParticlePool.ts`) live in typed arrays: position, velocity, age, life, drag, gravity, size, colour, flicker seed, trail rate. Dead particles are swap-removed in O(1). Each spark spawns short-lived trail sparks so motion reads as glowing lines, not dots. Colour, alpha and size are computed in a shader from a per-particle heat value and seed; the buffers are streamed to one additive `THREE.Points` draw call.
- **Patterns** (`bursts.ts`): `dahlia`, `chrysanthemum`, `peony`, `willow` (long-burning drooping tendrils), `crossette` (stars that split into four), `ring`, `doubleRing`, `palm` (thick rising fronds), `strobe` (flickering silver). Delayed `emitCrackle` clusters add glittering pops after a burst; palettes are gold, champagne, amber, rose, silver and a mixed house palette.
- **Atmosphere:** a custom star shader (twinkling, a Milky Way band, rare cross-flare stars), a drifting cloud mesh driven by generated fbm noise, a subtle horizon haze, additive glow sprites for the flash and lingering light, alpha-blended smoke puffs, occasional shooting stars, and a tiny camera impulse on heavy shells. Reduced-motion mode removes camera shake and softens flashes; the CSS layer also calms its animations.
- **Performance scaling:** `quality.ts` chooses `high` / `medium` / `low` from pointer type, core count, device memory and viewport size, changing particle capacity, trail density, star count, smoke density, cloud octaves, DPR cap and shooting stars. Particle counts are also scaled for portrait screens.
- **Canvas 2D fallback:** if WebGL is unavailable or its context fails, `Canvas2DShowEngine` runs the same specs, patterns, timing API and a simplified starfield on a 2D canvas, so the whole show still plays. If even that cannot start, a static honours page is shown. Add `?renderer=2d` to force the fallback and preview it.

---

## 5. Audio

All six files in `public/audio/` are **original procedural sound design**, synthesized offline by `scripts/generate-audio.mjs` from noise and oscillators. No samples, recordings, songs or third-party audio are used; there is nothing to license and no copyrighted music.

| File | Content |
| --- | --- |
| `night-ambience.wav` | 24 s seamlessly looped night air: soft filtered wind, high air, sparse irregular crickets in stereo |
| `rocket-launch.wav` | ~1.95 s ignition hiss + climbing motor whoosh with subtle tonal motor |
| `explosion-boom.wav` | sub thump + crack transient + rumbling tail + two horizon echoes |
| `explosion-large.wav` | longer, deeper variant used for dahlias and the finale |
| `crackle-glitter.wav` | 2.75 s of dense-to-sparse sparkling pops over a faint fiery hiss |
| `willow-sizzle.wav` | 3.5 s high, airy shimmer for willow / palm / strobe shells |

**Web Audio graph:** `source → gain → (stereo panner) → run bus → master gain → DynamicsCompressor → speakers`. The ambience loops into the master separately.

**Synchronisation:** when the director launches a rocket it calls `audio.scheduleShot(spec)`, which books the launch sound immediately and the boom, crackle and sizzle at `now + riseTime` (+ pattern-specific delay). All of it is sample-accurately scheduled on the AudioContext clock, so sounds are queued at launch time and fire exactly when the shell visually breaks, regardless of main-thread jank. Finale shot gains are reduced to avoid clipping; the compressor catches peaks. At 2× test speed audio still follows the same schedule in real seconds (only used for QA).

**Replay / mute / lifecycle:** each run gets a fresh `runBus`. `beginRun()` stops every active source, drops the old bus, and restarts the ambience with a gentle fade-in. The small sound button toggles a master gain ramp (no reload needed). When the tab is hidden the context is suspended and resumed on return. If audio is unsupported or decoding fails, the show continues silently — visuals and timing never depend on audio. The Start Experience button calls `AudioContext.resume()` inside the click handler to satisfy autoplay policies.

---

## 6. Assets and metadata

- **Title:** `A Little Birthday Surprise | For SUP`
- **Description:** `A little birthday surprise, written in fireworks and filled with memories made just for you.`
- **Share card:** `public/og-image.png` (1200 × 630) — midnight-blue sky, golden fireworks, large `HAPPY BIRTHDAY`, calligraphic `SUP` underneath, uncluttered layout.
- **Favicon:** `public/favicon.svg` — rounded midnight tile with a gold `SUP` lettermark. There is no separate logo inside the site.
- **Open Graph / Twitter:** `summary_large_image` card, title, description, image, image dimensions/alt text.
- **Fonts:** Cormorant Garamond (display), Great Vibes (handwritten name), Jost (small UI labels), self-hosted via `@fontsource` packages — no runtime Google Fonts request.
- **Icons:** hand-drawn inline SVG.

**One thing to set before publishing:** `index.html` uses the clearly marked placeholder domain `https://your-domain.example/` for `og:url` and the two absolute `og:image` / `twitter:image` URLs, because Open Graph requires absolute URLs and no production domain exists yet. Replace those with your real domain after you host it (and make sure `og-image.png` is reachable at `/og-image.png`). No other code changes are needed.

---

## 7. Responsiveness, accessibility and reduced motion

- Layout uses `100dvh`, fluid `clamp()` type, and breakpoints at 760 px, 420 px, short viewports and landscape phones. The page never scrolls horizontally (`overflow: hidden` on a fixed-size root); the photo frame scales to fit while the image keeps its aspect ratio (`object-fit: contain`).
- Particle capacity, trails, star count, smoke, DPR and shooting stars scale with device tier; quality can be previewed with URL flags below.
- `prefers-reduced-motion: reduce` is honoured: camera shake and shooting stars are off, lighter quality tier, gentler GSAP/CSS fades and transforms instead of zoom/blur, sparkles and motes become static glows, and the start overlay says so. `?motion=reduce` forces it on desktop.
- The Start overlay leaves the DOM flow visually with `visibility`/`aria-hidden` and removes the Start button from the tab order; the Replay button is only focusable once it has appeared. Focus rings, `aria-label`s, semantic headings and `<figure>`/`<figcaption>` are provided. Decorative layers are `aria-hidden`; `prefers-reduced-motion` and canvas behavior don't trap pointer events (stage is `pointer-events: none`).
- No pointer scroll-jacking, no custom cursors, no navbars.

### QA URL flags (dev only, except quality/renderer/motion which also work in preview)

| Flag | Effect |
| --- | --- |
| `?quality=low\|medium\|high` | Force a quality tier |
| `?renderer=2d` | Force the Canvas 2D fallback |
| `?motion=reduce` | Force reduced-motion behavior |
| `?speed=4` | Dev only: run the engine clock faster (0.25–16) |

In dev, `window.__SURPRISE_DEBUG__.getDirector()` exposes `debug` (director state, engine counters, audio state, event log), `restart()`, `setSoundOn(bool)` and `setTimeScale(n)` for inspection; it is stripped from production builds.

---

## 8. Verification and known limitations

(See the final hand-over report for measured results from this machine: TypeScript, production build, full-playthrough runs, mobile viewport, 2D fallback, reduced motion, replay and audio-log checks. Highlights are recorded below.)

- `npm run typecheck` — passes with zero errors.
- `npm run build` — passes; production bundle emitted to `dist/`.
- Headless Chrome playthroughs (desktop 1440×900, mobile 390×844, 2D fallback, reduced motion) — see QA notes.

**Honest limitations**

- The five photographs and the share card were generated on this machine; the photos are deliberately neutral placeholders and must be replaced with real memories.
- Sound is synthesized offline into WAV files for broad compatibility, so the ambience file is ~4 MB and the full audio set ~7 MB; there is no streaming/compression step. Headless QA can confirm scheduling and loading but not how the mix sounds on your speakers — do give it a listen.
- Real WebGL performance was exercised through software rendering in headless Chrome; no physical phone/tablet GPU was available in this environment. The low/medium tiers and portrait scaling are there for those devices, but on-device frame rate is not measured.
- Web Audio behavior differs slightly across Safari/iOS (for example, panning support); the engine checks for `createStereoPanner` and falls back to unpanned playback. Autoplay unlock requires the Start button click, by design.
- The share-card URL needs your real domain (see section 6). There is no server-side rendering or sitemap; social crawlers that do not execute JavaScript still read the static metadata and `og-image.png`.
- `?speed=` is a dev-only QA aid; at accelerated speeds the audio schedule and CSS transitions intentionally remain in real time, so they will not look perfectly in sync in that mode.
