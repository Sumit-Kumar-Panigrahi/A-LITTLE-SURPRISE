// Renders public/og-image.png (1200 x 630) with the system Chrome via playwright-core.
// Usage: npm run generate:og
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = resolve(__dirname, '..');
const outPath = resolve(root, 'public', 'og-image.png');
mkdirSync(resolve(root, 'public'), { recursive: true });

const chromeCandidates = [
  process.env.CHROME_PATH,
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
].filter(Boolean);

function fontData(rel) {
  const data = readFileSync(resolve(root, 'node_modules', rel));
  return `data:font/woff2;base64,${data.toString('base64')}`;
}

const cormorant500 = fontData('@fontsource/cormorant-garamond/files/cormorant-garamond-latin-500-normal.woff2');
const cormorant600 = fontData('@fontsource/cormorant-garamond/files/cormorant-garamond-latin-600-normal.woff2');
const cormorant400i = fontData('@fontsource/cormorant-garamond/files/cormorant-garamond-latin-400-italic.woff2');
const greatVibes = fontData('@fontsource/great-vibes/files/great-vibes-latin-400-normal.woff2');
const jost = fontData('@fontsource/jost/files/jost-latin-400-normal.woff2');

const html = /* html */ `<!doctype html>
<html>
<head>
<meta charset="utf-8" />
<style>
  @font-face { font-family: 'Cormorant'; src: url(${cormorant500}) format('woff2'); font-weight: 500; font-style: normal; }
  @font-face { font-family: 'Cormorant'; src: url(${cormorant600}) format('woff2'); font-weight: 600; font-style: normal; }
  @font-face { font-family: 'Cormorant'; src: url(${cormorant400i}) format('woff2'); font-weight: 400; font-style: italic; }
  @font-face { font-family: 'Great Vibes'; src: url(${greatVibes}) format('woff2'); font-weight: 400; font-style: normal; }
  @font-face { font-family: 'Jost'; src: url(${jost}) format('woff2'); font-weight: 400; font-style: normal; }
  * { margin: 0; padding: 0; box-sizing: border-box; }
  html, body { width: 1200px; height: 630px; overflow: hidden; background: #02070f; }
  .card {
    position: relative; width: 1200px; height: 630px; overflow: hidden;
    background:
      radial-gradient(ellipse 70% 46% at 50% 112%, rgba(140, 96, 48, 0.30) 0%, rgba(40, 52, 70, 0.10) 45%, transparent 72%),
      radial-gradient(ellipse 50% 46% at 12% 12%, rgba(24, 58, 98, 0.42) 0%, transparent 72%),
      radial-gradient(ellipse 46% 44% at 90% 18%, rgba(20, 50, 88, 0.36) 0%, transparent 72%),
      linear-gradient(180deg, #020611 0%, #061424 40%, #0a1c31 64%, #071322 84%, #030812 100%);
  }
  canvas { position: absolute; inset: 0; width: 1200px; height: 630px; display: block; }
  .vignette {
    position: absolute; inset: 0;
    background:
      radial-gradient(ellipse 72% 70% at 50% 48%, transparent 38%, rgba(0, 3, 8, 0.34) 78%, rgba(0, 2, 6, 0.72) 100%),
      linear-gradient(180deg, rgba(0, 3, 8, 0.42) 0%, transparent 16%, transparent 80%, rgba(0, 2, 6, 0.52) 100%);
  }
  .horizon {
    position: absolute; left: -4%; right: -4%; bottom: 0; height: 84px;
    background:
      radial-gradient(ellipse 34% 160% at 12% 130%, #01040a 0 68%, transparent 69%),
      radial-gradient(ellipse 44% 190% at 55% 140%, #01040a 0 68%, transparent 69%),
      radial-gradient(ellipse 36% 150% at 96% 132%, #01040a 0 68%, transparent 69%),
      linear-gradient(to top, #01040a 0%, rgba(1, 4, 10, 0.85) 30%, transparent 100%);
    filter: blur(1px);
  }
  .grain {
    position: absolute; inset: 0; opacity: 0.07; mix-blend-mode: overlay;
    background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.85' numOctaves='2' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='160' height='160' filter='url(%23n)'/%3E%3C/svg%3E");
  }
  .content {
    position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center;
    padding-bottom: 34px; text-align: center;
  }
  .top-mark { display: flex; align-items: center; gap: 14px; margin-bottom: 22px; color: rgba(246, 221, 180, 0.86); }
  .top-mark span { display: block; width: 64px; height: 1px; background: linear-gradient(90deg, transparent, rgba(240, 204, 150, 0.66)); }
  .top-mark span:last-child { transform: scaleX(-1); }
  .top-mark p {
    font-family: 'Jost'; font-size: 13px; letter-spacing: 0.38em; text-transform: uppercase; padding-left: 0.38em;
    color: rgba(244, 224, 192, 0.86);
  }
  .star { margin-bottom: 8px; filter: drop-shadow(0 0 12px rgba(255, 194, 108, 0.7)); }
  h1 { display: flex; flex-direction: column; align-items: center; font-family: 'Cormorant'; font-weight: 500; line-height: 1; }
  .happy {
    font-size: 46px; letter-spacing: 0.62em; margin-right: -0.62em; font-weight: 500;
    background: linear-gradient(180deg, #fffaf1 0%, #f9e6c4 45%, #e8c188 100%);
    -webkit-background-clip: text; background-clip: text; -webkit-text-fill-color: transparent;
    filter: drop-shadow(0 0 22px rgba(255, 184, 92, 0.35));
  }
  .birthday {
    margin-top: 6px; font-size: 148px; font-weight: 600; letter-spacing: 0.075em; margin-right: -0.075em;
    background: linear-gradient(180deg, #fffbf3 0%, #fbe9c9 34%, #f0cb90 68%, #c9965a 100%);
    -webkit-background-clip: text; background-clip: text; -webkit-text-fill-color: transparent;
    filter: drop-shadow(0 0 36px rgba(255, 180, 88, 0.36)) drop-shadow(0 12px 26px rgba(0, 0, 0, 0.62));
  }
  .rule { display: flex; align-items: center; gap: 16px; margin-top: 12px; }
  .rule span { display: block; width: 150px; height: 1px; background: linear-gradient(90deg, transparent, rgba(243, 209, 156, 0.7)); }
  .rule span:last-child { transform: scaleX(-1); }
  .rule i { width: 6px; height: 6px; background: #f8dca8; transform: rotate(45deg); box-shadow: 0 0 12px rgba(255, 198, 110, 0.9); }
  .name {
    margin-top: 2px; padding: 0 0.2em 0.12em; font-family: 'Great Vibes'; font-size: 138px; line-height: 0.92;
    background: linear-gradient(180deg, #fffaf0 0%, #f9e5c2 34%, #eec583 70%, #c48f52 100%);
    -webkit-background-clip: text; background-clip: text; -webkit-text-fill-color: transparent;
    filter: drop-shadow(0 0 30px rgba(255, 184, 92, 0.42)) drop-shadow(0 10px 22px rgba(0, 0, 0, 0.58));
  }
  .footer {
    position: absolute; left: 0; right: 0; bottom: 24px; display: flex; justify-content: center;
    font-family: 'Cormorant'; font-style: italic; font-weight: 400; font-size: 20px; letter-spacing: 0.02em;
    color: rgba(240, 222, 194, 0.66);
  }
</style>
</head>
<body>
  <div class="card">
    <canvas id="sky" width="1200" height="630"></canvas>
    <div class="vignette"></div>
    <div class="horizon"></div>
    <div class="content">
      <div class="top-mark">
        <span></span>
        <p>A little birthday surprise</p>
        <span></span>
      </div>
      <svg class="star" width="26" height="26" viewBox="0 0 40 40"><path d="M20 1.5c1.3 10.4 7.1 16.2 18.5 18.5C27.1 21.3 21.3 27.1 20 38.5 18.7 27.1 12.9 21.3 1.5 20 12.9 18.7 18.7 12.9 20 1.5Z" fill="#f6d9a4"/></svg>
      <h1>
        <span class="happy">HAPPY</span>
        <span class="birthday">BIRTHDAY</span>
      </h1>
      <div class="rule"><span></span><i></i><span></span></div>
      <div class="name">SUP</div>
    </div>
    <div class="footer">written in fireworks, made just for you</div>
    <div class="grain"></div>
  </div>

<script>
(() => {
  const canvas = document.getElementById('sky');
  const ctx = canvas.getContext('2d');
  const W = 1200, H = 630;
  const TAU = Math.PI * 2;

  // deterministic rng
  let s = 0x5eed1234;
  const rnd = () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

  // ----- Stars
  for (let i = 0; i < 520; i++) {
    const x = rnd() * W, y = rnd() * H * 0.82;
    const r = rnd() < 0.86 ? 0.35 + rnd() * 0.6 : 0.9 + rnd() * 0.9;
    const a = 0.18 + rnd() * 0.62;
    ctx.fillStyle = rnd() < 0.3 ? 'rgba(226,236,255,' + a + ')' : 'rgba(255,238,214,' + a + ')';
    ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
    if (r > 1.2) {
      ctx.strokeStyle = 'rgba(255,236,206,' + (a * 0.5) + ')'; ctx.lineWidth = 0.6;
      ctx.beginPath(); ctx.moveTo(x - r * 5, y); ctx.lineTo(x + r * 5, y); ctx.moveTo(x, y - r * 5); ctx.lineTo(x, y + r * 5); ctx.stroke();
    }
  }

  // ----- Soft milky way haze
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 40; i++) {
    const t = i / 39;
    const x = 60 + t * 1080 + (rnd() - 0.5) * 80;
    const y = 430 - t * 360 + (rnd() - 0.5) * 80;
    const rad = 70 + rnd() * 100;
    const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
    g.addColorStop(0, 'rgba(70, 100, 150, 0.045)');
    g.addColorStop(1, 'rgba(70, 100, 150, 0)');
    ctx.fillStyle = g; ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  ctx.restore();

  const warm = ['#ffd58f', '#ffe6bb', '#ffc16a', '#fff2da', '#ffb055', '#f6ddb6'];

  function glowDot(x, y, r, color, alpha) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r * 4.5);
    g.addColorStop(0, color);
    g.addColorStop(0.22, color);
    g.addColorStop(1, 'rgba(255,160,60,0)');
    ctx.globalAlpha = alpha;
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, r * 4.5, 0, TAU); ctx.fill();
    ctx.globalAlpha = 1;
  }

  function burst(cx, cy, R, opts) {
    const { count = 140, seed = 1, squash = 0.92, droop = 0.16, core = 1, trail = 0.75, tint = 0, tilt = 0 } = opts || {};
    let ls = seed * 99991;
    const rr = () => { ls = (ls + 0x6d2b79f5) >>> 0; let t = ls; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';

    // wide atmospheric bloom
    const bloom = ctx.createRadialGradient(cx, cy, 0, cx, cy, R * 2.1);
    bloom.addColorStop(0, 'rgba(255, 190, 104, ' + 0.26 * core + ')');
    bloom.addColorStop(0.35, 'rgba(255, 160, 70, ' + 0.10 * core + ')');
    bloom.addColorStop(1, 'rgba(255, 140, 50, 0)');
    ctx.fillStyle = bloom; ctx.fillRect(cx - R * 2.2, cy - R * 2.2, R * 4.4, R * 4.4);

    const rays = [];
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * TAU + (rr() - 0.5) * 0.09 + tilt;
      const speed = 0.72 + rr() * 0.3;
      const len = R * speed;
      rays.push({ ang, len, w: 0.6 + rr() * 1.2, a: 0.35 + rr() * 0.6, c: warm[tint + Math.floor(rr() * 3)] });
    }
    rays.sort((a, b) => a.a - b.a);
    for (const ray of rays) {
      const dx = Math.cos(ray.ang), dy = Math.sin(ray.ang) * squash;
      const steps = 26;
      let px = cx, py = cy;
      for (let k = 1; k <= steps; k++) {
        const t = k / steps;
        const radius = ray.len * (1 - Math.pow(1 - t, 2.2));
        const fall = droop * radius * radius * t * t * 0.0042;
        const nx = cx + dx * radius + Math.cos(ray.ang + 1.57) * 0.2;
        const ny = cy + dy * radius + fall;
        const seg = 1 - t;
        const alpha = ray.a * Math.pow(seg, 1.35) * trail;
        ctx.strokeStyle = ray.c;
        ctx.globalAlpha = alpha;
        ctx.lineWidth = Math.max(0.35, ray.w * (0.4 + seg * 0.9));
        ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(px, py); ctx.lineTo(nx, ny); ctx.stroke();
        px = nx; py = ny;
      }
      // ember tip
      glowDot(px, py, ray.w * 1.15, ray.c, 0.8 * Math.pow(0.86, 8));
    }
    // bright core
    const coreG = ctx.createRadialGradient(cx, cy, 0, cx, cy, R * 0.42);
    coreG.addColorStop(0, 'rgba(255, 247, 228, ' + 0.95 * core + ')');
    coreG.addColorStop(0.18, 'rgba(255, 214, 150, ' + 0.6 * core + ')');
    coreG.addColorStop(0.55, 'rgba(255, 170, 84, ' + 0.2 * core + ')');
    coreG.addColorStop(1, 'rgba(255, 150, 60, 0)');
    ctx.globalAlpha = 1;
    ctx.fillStyle = coreG;
    ctx.beginPath(); ctx.arc(cx, cy, R * 0.42, 0, TAU); ctx.fill();

    // scattered lingering embers
    for (let i = 0; i < count * 0.35; i++) {
      const ang = rr() * TAU;
      const rr2 = R * (0.55 + rr() * 0.62);
      const ex = cx + Math.cos(ang) * rr2 + (rr() - 0.5) * 16;
      const ey = cy + Math.sin(ang) * rr2 * squash + Math.abs(Math.cos(ang)) * rr2 * droop + (rr() - 0.5) * 16;
      glowDot(ex, ey, 0.7 + rr() * 1.1, warm[Math.floor(rr() * warm.length)], 0.25 + rr() * 0.55);
    }
    ctx.restore();
  }

  function rocketTrail(x0, y0, x1, y1, bend) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const N = 60;
    for (let i = 0; i < N; i++) {
      const t = i / (N - 1);
      const x = x0 + (x1 - x0) * t + Math.sin(t * Math.PI) * bend;
      const y = y0 + (y1 - y0) * Math.pow(t, 0.82);
      const a = Math.pow(t, 1.7);
      glowDot(x, y, 0.5 + t * 1.5, i > N - 12 ? '#fff3de' : '#ffc574', a * 0.7);
    }
    ctx.restore();
  }

  // ----- Main reveals behind the type (kept low, off centre, so the title stays crisp)
  burst(170, 196, 134, { count: 150, seed: 11, squash: 0.98, droop: 3.6, core: 0.8, trail: 0.82, tint: 0 });
  burst(1034, 180, 122, { count: 138, seed: 23, squash: 0.98, droop: 4.4, core: 0.75, trail: 0.74, tint: 1 });
  burst(92, 478, 72, { count: 92, seed: 37, squash: 0.94, droop: 12, core: 0.6, trail: 0.64, tint: 2 });
  burst(1104, 460, 84, { count: 102, seed: 53, squash: 0.95, droop: 11, core: 0.6, trail: 0.66, tint: 0 });
  burst(262, 86, 44, { count: 58, seed: 71, squash: 0.96, droop: 8, core: 0.5, trail: 0.52, tint: 3 });
  burst(922, 76, 38, { count: 52, seed: 89, squash: 0.96, droop: 8, core: 0.45, trail: 0.5, tint: 1 });

  // faint distant bursts near the horizon
  burst(330, 512, 30, { count: 38, seed: 101, squash: 0.92, droop: 14, core: 0.32, trail: 0.45, tint: 0 });
  burst(880, 500, 34, { count: 42, seed: 113, squash: 0.92, droop: 14, core: 0.32, trail: 0.45, tint: 2 });

  // rising trails hinting at more to come
  rocketTrail(530, 620, 468, 132, 14);

  // ----- Drifting golden dust
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 130; i++) {
    const x = rnd() * W, y = 60 + rnd() * (H - 90);
    glowDot(x, y, 0.5 + rnd() * 1.2, warm[Math.floor(rnd() * warm.length)], 0.1 + rnd() * 0.35);
  }
  ctx.restore();
})();
</script>
</body>
</html>`;

const exe = chromeCandidates.find((p) => existsSync(p));
if (!exe) {
  console.error('Chrome/Edge was not found. Set CHROME_PATH to generate the OG image.');
  process.exit(1);
}

const browser = await chromium.launch({ executablePath: exe, headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
  await page.setContent(html, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(250);
  await page.screenshot({ path: outPath, type: 'png', clip: { x: 0, y: 0, width: 1200, height: 630 } });
  console.log(`Wrote ${outPath}`);
} finally {
  await browser.close();
}
