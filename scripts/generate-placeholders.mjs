// Generates the five neutral placeholder photographs in public/photos.
// They are original procedural artwork (no external images) meant to be replaced by
// your own memories: simply overwrite photo-01.jpg … photo-05.jpg, keeping the names.
// Usage: npm run generate:placeholders
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = resolve(__dirname, '..');
const outDir = resolve(root, 'public', 'photos');
mkdirSync(outDir, { recursive: true });

const chromeCandidates = [
  process.env.CHROME_PATH,
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
].filter(Boolean);
const exe = chromeCandidates.find((p) => existsSync(p));
if (!exe) {
  console.error('Chrome/Edge was not found. Set CHROME_PATH to generate the placeholders.');
  process.exit(1);
}

function fontData(rel) {
  return `data:font/woff2;base64,${readFileSync(resolve(root, 'node_modules', rel)).toString('base64')}`;
}
const cormorant = fontData('@fontsource/cormorant-garamond/files/cormorant-garamond-latin-500-normal.woff2');
const jost = fontData('@fontsource/jost/files/jost-latin-400-normal.woff2');

// Shared canvas helpers, injected into every page.
const LIB = /* js */ `
  const TAU = Math.PI * 2;
  function makeRng(seed) {
    let s = seed >>> 0;
    return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  function shade(ctx, w, h, stops, horizontal) {
    const g = horizontal ? ctx.createLinearGradient(0, 0, w, 0) : ctx.createLinearGradient(0, 0, 0, h);
    for (const [o, c] of stops) g.addColorStop(o, c);
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  }
  function glow(ctx, x, y, r, inner, outer, comp = 'lighter') {
    ctx.save(); ctx.globalCompositeOperation = comp;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, inner); g.addColorStop(0.45, outer.replace(/[\\d.]+\\)$/, '0.22)')); g.addColorStop(1, outer.replace(/[\\d.]+\\)$/, '0)'));
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); ctx.restore();
  }
  function bokeh(ctx, x, y, r, rgb, alpha, blur = 5, ring = 0.5) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.filter = 'blur(' + blur + 'px)';
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, 'rgba(' + rgb + ',' + alpha * 0.55 + ')');
    g.addColorStop(ring, 'rgba(' + rgb + ',' + alpha + ')');
    g.addColorStop(Math.min(0.98, ring + 0.18), 'rgba(' + rgb + ',' + alpha * 0.72 + ')');
    g.addColorStop(1, 'rgba(' + rgb + ',0)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
    ctx.restore();
  }
  function grain(ctx, w, h, strength, seed) {
    const r = makeRng(seed);
    const img = ctx.getImageData(0, 0, w, h);
    const d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      const n = (r() - 0.5) * strength;
      d[i] += n; d[i + 1] += n; d[i + 2] += n;
    }
    ctx.putImageData(img, 0, 0);
  }
  function vignette(ctx, w, h, amount) {
    const g = ctx.createRadialGradient(w / 2, h * 0.48, Math.min(w, h) * 0.25, w / 2, h * 0.5, Math.max(w, h) * 0.78);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(0.65, 'rgba(2,5,10,' + amount * 0.45 + ')');
    g.addColorStop(1, 'rgba(2,5,10,' + amount + ')');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
  }
`;

// ---------------------------------------------------------------------------
// Photo 01 — 3:2 landscape, golden hour over still water
// ---------------------------------------------------------------------------
function sceneOne(w, h) {
  const horizon = h * 0.58;
  shade(ctx, w, h, [[0, '#0b1c34'], [0.3, '#1d3654'], [0.5, '#5a5762'], [0.6, '#d9945a'], [0.66, '#f3c07a'], [0.7, '#6b4a3c'], [0.8, '#17222f'], [1, '#070d16']]);
  // sun
  glow(ctx, w * 0.66, horizon - 28, w * 0.34, 'rgba(255, 226, 172, 0.9)', 'rgba(255, 172, 92, 0.5)', 'screen');
  ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.filter = 'blur(2px)';
  const sg = ctx.createRadialGradient(w * 0.66, horizon - 28, 0, w * 0.66, horizon - 28, 74);
  sg.addColorStop(0, 'rgba(255,250,235,1)'); sg.addColorStop(0.55, 'rgba(255,224,164,0.82)'); sg.addColorStop(1, 'rgba(255,190,110,0)');
  ctx.fillStyle = sg; ctx.beginPath(); ctx.arc(w * 0.66, horizon - 28, 80, 0, TAU); ctx.fill(); ctx.restore();
  // soft clouds
  const r = makeRng(101);
  for (let i = 0; i < 26; i++) {
    const cx = r() * w, cy = h * (0.12 + r() * 0.36), rw = 140 + r() * 300, rh = 16 + r() * 30;
    const warm = 1 - Math.abs(cx / w - 0.66);
    ctx.save(); ctx.filter = 'blur(' + (18 + r() * 14) + 'px)'; ctx.globalAlpha = 0.1 + r() * 0.16;
    ctx.fillStyle = r() < warm ? 'rgba(255, 196, 138, 1)' : 'rgba(80, 104, 140, 1)';
    ctx.beginPath(); ctx.ellipse(cx, cy, rw, rh, (r() - 0.5) * 0.2, 0, TAU); ctx.fill(); ctx.restore();
  }
  // distant headlands
  ctx.save(); ctx.fillStyle = '#131b26';
  ctx.beginPath(); ctx.moveTo(0, horizon);
  const pts = [[0, horizon - 18], [w * 0.1, horizon - 38], [w * 0.2, horizon - 22], [w * 0.3, horizon - 40], [w * 0.4, horizon - 16], [w * 0.48, horizon - 4], [w * 0.56, horizon]];
  for (const [x, y] of pts) ctx.lineTo(x, y);
  ctx.lineTo(0, horizon); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(w, horizon); ctx.lineTo(w * 0.82, horizon - 30); ctx.lineTo(w * 0.74, horizon - 14); ctx.lineTo(w * 0.68, horizon); ctx.closePath(); ctx.fill();
  ctx.restore();
  // water shimmer
  ctx.save();
  ctx.beginPath(); ctx.rect(0, horizon, w, h - horizon); ctx.clip();
  for (let i = 0; i < 240; i++) {
    const y = horizon + Math.pow(r(), 1.5) * (h - horizon);
    const spread = 60 + (y - horizon) * 0.9;
    const x = w * 0.66 + (r() - 0.5) * spread * 2.6;
    const len = 14 + r() * spread * 0.42;
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = (0.07 + r() * 0.3) * (1 - (y - horizon) / (h - horizon) * 0.6);
    ctx.fillStyle = r() < 0.2 ? '#fff3da' : '#ffc47c';
    ctx.beginPath(); ctx.ellipse(x, y, len, 1.2 + r() * 1.8, 0, 0, TAU); ctx.fill();
  }
  ctx.restore();
  // drifting bokeh
  for (let i = 0; i < 26; i++) {
    bokeh(ctx, w * (0.05 + r() * 0.9), h * (0.15 + r() * 0.5), 6 + r() * 22, '255, 196, 120', 0.05 + r() * 0.12, 4 + r() * 6);
  }
  grain(ctx, w, h, 20, 7); vignette(ctx, w, h, 0.6);
  // bottom gradient for caption legibility
  const b = ctx.createLinearGradient(0, h - 200, 0, h); b.addColorStop(0, 'rgba(2,6,12,0)'); b.addColorStop(1, 'rgba(2,6,12,0.62)');
  ctx.fillStyle = b; ctx.fillRect(0, h - 200, w, 200);
}

// ---------------------------------------------------------------------------
// Photo 02 — 4:5 portrait, floating lanterns at blue-hour dusk
// ---------------------------------------------------------------------------
function sceneTwo(w, h) {
  shade(ctx, w, h, [[0, '#050f1f'], [0.35, '#0c2036'], [0.62, '#183247'], [0.78, '#3a3b46'], [0.9, '#5a3c36'], [1, '#160f10']]);
  const r = makeRng(202);
  // stars
  for (let i = 0; i < 160; i++) {
    ctx.fillStyle = 'rgba(235,240,255,' + (0.15 + r() * 0.6) + ')';
    ctx.beginPath(); ctx.arc(r() * w, r() * h * 0.55, 0.5 + r() * 1.4, 0, TAU); ctx.fill();
  }
  // dusk haze
  glow(ctx, w * 0.5, h * 0.88, w * 0.8, 'rgba(240, 160, 96, 0.2)', 'rgba(220, 120, 70, 0.2)', 'screen');
  // far hills
  ctx.fillStyle = '#091420'; ctx.beginPath(); ctx.moveTo(0, h);
  for (let x = 0; x <= w; x += 40) ctx.lineTo(x, h * 0.83 + Math.sin(x * 0.005 + 1.2) * 42 + Math.sin(x * 0.013) * 18);
  ctx.lineTo(w, h); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#050b13'; ctx.beginPath(); ctx.moveTo(0, h);
  for (let x = 0; x <= w; x += 40) ctx.lineTo(x, h * 0.92 + Math.sin(x * 0.004 + 3.2) * 30 + Math.sin(x * 0.017 + 1) * 10);
  ctx.lineTo(w, h); ctx.closePath(); ctx.fill();
  // lanterns: farther small, nearer large
  const lanterns = [];
  for (let i = 0; i < 38; i++) {
    const depth = r();
    const y = h * (0.1 + depth * 0.6);
    const x = w * (0.08 + r() * 0.84);
    const size = 9 + Math.pow(depth, 1.7) * 58 + r() * 8;
    lanterns.push({ x, y, size, depth, tone: r() });
  }
  lanterns.sort((a, b) => a.depth - b.depth);
  for (const l of lanterns) {
    const blur = 0.5 + (1 - l.depth) * 2.4;
    const alpha = 0.5 + l.depth * 0.34;
    const bw = l.size * 0.44, bh = l.size * 0.64;
    // soft warm halo around each lantern
    glow(ctx, l.x, l.y, l.size * 2.7, 'rgba(255, 178, 96, ' + (0.1 + l.depth * 0.13) + ')', 'rgba(255, 140, 70, 0.14)', 'screen');
    // paper body
    ctx.save(); ctx.globalCompositeOperation = 'source-over'; ctx.filter = 'blur(' + blur + 'px)';
    const g = ctx.createLinearGradient(0, l.y - bh, 0, l.y + bh);
    if (l.tone < 0.5) {
      g.addColorStop(0, 'rgba(255, 226, 170, ' + alpha + ')'); g.addColorStop(0.55, 'rgba(255, 188, 104, ' + alpha + ')'); g.addColorStop(1, 'rgba(214, 118, 52, ' + alpha + ')');
    } else {
      g.addColorStop(0, 'rgba(255, 206, 138, ' + alpha + ')'); g.addColorStop(0.55, 'rgba(246, 160, 84, ' + alpha + ')'); g.addColorStop(1, 'rgba(190, 96, 44, ' + alpha + ')');
    }
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(l.x - bw * 0.6, l.y - bh * 0.82);
    ctx.quadraticCurveTo(l.x, l.y - bh * 1.12, l.x + bw * 0.6, l.y - bh * 0.82);
    ctx.quadraticCurveTo(l.x + bw * 1.02, l.y, l.x + bw * 0.58, l.y + bh * 0.86);
    ctx.lineTo(l.x - bw * 0.58, l.y + bh * 0.86);
    ctx.quadraticCurveTo(l.x - bw * 1.02, l.y, l.x - bw * 0.6, l.y - bh * 0.82);
    ctx.closePath(); ctx.fill();
    // glowing opening at the base
    ctx.globalCompositeOperation = 'lighter';
    const flame = ctx.createRadialGradient(l.x, l.y + bh * 0.5, 0, l.x, l.y + bh * 0.5, bw * 1.1);
    flame.addColorStop(0, 'rgba(255, 246, 220, ' + (0.5 + l.depth * 0.35) + ')'); flame.addColorStop(0.5, 'rgba(255, 200, 120, 0.3)'); flame.addColorStop(1, 'rgba(255, 160, 80, 0)');
    ctx.fillStyle = flame; ctx.beginPath(); ctx.ellipse(l.x, l.y + bh * 0.5, bw * 0.9, bh * 0.5, 0, 0, TAU); ctx.fill();
    ctx.restore();
  }
  // foreground reeds silhouette
  ctx.save(); ctx.strokeStyle = '#03080f'; ctx.lineCap = 'round';
  for (let i = 0; i < 60; i++) {
    const x = r() * w, len = 70 + r() * 210, base = h + 10;
    const bend = (r() - 0.4) * 90;
    ctx.lineWidth = 2 + r() * 5;
    ctx.beginPath(); ctx.moveTo(x, base); ctx.quadraticCurveTo(x + bend * 0.4, base - len * 0.6, x + bend, base - len); ctx.stroke();
  }
  ctx.restore();
  grain(ctx, w, h, 20, 17); vignette(ctx, w, h, 0.62);
  const b = ctx.createLinearGradient(0, h - 240, 0, h); b.addColorStop(0, 'rgba(2,6,12,0)'); b.addColorStop(1, 'rgba(2,6,12,0.62)');
  ctx.fillStyle = b; ctx.fillRect(0, h - 240, w, 240);
}

// ---------------------------------------------------------------------------
// Photo 03 — 4:3 landscape, lone tree in a golden meadow
// ---------------------------------------------------------------------------
function sceneThree(w, h) {
  shade(ctx, w, h, [[0, '#1a2c44'], [0.28, '#3f4b5c'], [0.5, '#a5704b'], [0.62, '#e9a55f'], [0.72, '#f7cf8d'], [0.8, '#c98a4e'], [1, '#3d2a1b']]);
  const horizon = h * 0.62;
  glow(ctx, w * 0.34, horizon - 60, w * 0.42, 'rgba(255, 232, 180, 0.92)', 'rgba(255, 170, 92, 0.5)', 'screen');
  ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.filter = 'blur(3px)';
  const sg = ctx.createRadialGradient(w * 0.34, horizon - 60, 0, w * 0.34, horizon - 60, 86);
  sg.addColorStop(0, 'rgba(255, 252, 240, 1)'); sg.addColorStop(0.5, 'rgba(255, 226, 164, 0.85)'); sg.addColorStop(1, 'rgba(255, 190, 110, 0)');
  ctx.fillStyle = sg; ctx.beginPath(); ctx.arc(w * 0.34, horizon - 60, 90, 0, TAU); ctx.fill(); ctx.restore();
  // distant hills
  const r = makeRng(303);
  ctx.fillStyle = '#6b4a3a'; ctx.beginPath(); ctx.moveTo(0, h);
  for (let x = 0; x <= w; x += 30) ctx.lineTo(x, horizon - 24 + Math.sin(x * 0.003 + 2) * 26 + Math.sin(x * 0.009) * 10);
  ctx.lineTo(w, h); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#3d2c25'; ctx.beginPath(); ctx.moveTo(0, h);
  for (let x = 0; x <= w; x += 30) ctx.lineTo(x, horizon + Math.sin(x * 0.004 + 0.4) * 22 + 14);
  ctx.lineTo(w, h); ctx.closePath(); ctx.fill();
  // meadow gradient
  const mg = ctx.createLinearGradient(0, horizon, 0, h);
  mg.addColorStop(0, '#c68a48'); mg.addColorStop(0.35, '#9a6a34'); mg.addColorStop(1, '#35220f');
  ctx.fillStyle = mg; ctx.fillRect(0, horizon, w, h - horizon);
  // beaten path of light toward sun
  ctx.save(); ctx.globalCompositeOperation = 'lighter';
  const path = ctx.createRadialGradient(w * 0.36, horizon + 40, 0, w * 0.36, horizon + 40, w * 0.36);
  path.addColorStop(0, 'rgba(255, 214, 146, 0.55)'); path.addColorStop(1, 'rgba(255, 180, 90, 0)');
  ctx.fillStyle = path; ctx.beginPath(); ctx.ellipse(w * 0.36, horizon + 70, w * 0.34, 70, 0, 0, TAU); ctx.fill(); ctx.restore();
  // grass strokes
  for (let i = 0; i < 2200; i++) {
    const y = horizon + Math.pow(r(), 0.8) * (h - horizon);
    const scale = 0.3 + ((y - horizon) / (h - horizon)) * 1.5;
    const x = r() * w;
    const len = (12 + r() * 34) * scale;
    const light = r();
    ctx.strokeStyle = light < 0.22 ? 'rgba(255, 214, 138,' + (0.22 + r() * 0.4) + ')' : light < 0.6 ? 'rgba(120, 78, 32,' + (0.3 + r() * 0.35) + ')' : 'rgba(50, 32, 12,' + (0.35 + r() * 0.35) + ')';
    ctx.lineWidth = (1 + r() * 2.2) * scale;
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + (r() - 0.5) * 14 * scale, y - len * 0.6, x + (r() - 0.5) * 30 * scale, y - len); ctx.stroke();
  }
  // lone tree silhouette (right third)
  const tx = w * 0.68, ty = horizon + 26;
  ctx.save(); ctx.fillStyle = '#1c120b';
  ctx.beginPath();
  ctx.moveTo(tx - 30, ty); ctx.quadraticCurveTo(tx - 12, ty - 150, tx - 16, ty - 290);
  ctx.lineTo(tx + 12, ty - 290); ctx.quadraticCurveTo(tx + 12, ty - 150, tx + 34, ty); ctx.closePath(); ctx.fill();
  // branches
  ctx.strokeStyle = '#1c120b'; ctx.lineCap = 'round';
  const branch = (x, y, ang, len, width, depth) => {
    if (depth === 0) return;
    const nx = x + Math.cos(ang) * len, ny = y + Math.sin(ang) * len;
    ctx.lineWidth = width; ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + Math.cos(ang) * len * 0.5 + (r() - 0.5) * 24, y + Math.sin(ang) * len * 0.5, nx, ny); ctx.stroke();
    branch(nx, ny, ang - 0.35 - r() * 0.35, len * (0.66 + r() * 0.12), width * 0.68, depth - 1);
    branch(nx, ny, ang + 0.3 + r() * 0.35, len * (0.62 + r() * 0.14), width * 0.66, depth - 1);
    if (r() < 0.6) branch(nx, ny, ang + (r() - 0.5) * 0.4, len * 0.56, width * 0.55, depth - 1);
  };
  branch(tx - 2, ty - 250, -Math.PI / 2 - 0.5, 110, 14, 6);
  branch(tx - 2, ty - 250, -Math.PI / 2 + 0.55, 118, 14, 6);
  branch(tx, ty - 282, -Math.PI / 2, 92, 11, 5);
  // foliage clumps
  for (let i = 0; i < 130; i++) {
    const a = r() * TAU, rad = Math.pow(r(), 0.6);
    const fx = tx + Math.cos(a) * rad * 250 * 1.1, fy = ty - 390 + Math.sin(a) * rad * 150;
    ctx.globalAlpha = 0.55 + r() * 0.35;
    ctx.beginPath(); ctx.ellipse(fx, fy, 22 + r() * 44, 14 + r() * 26, r() * 3, 0, TAU); ctx.fill();
  }
  ctx.restore();
  // lens flare bokeh
  for (let i = 0; i < 22; i++) {
    bokeh(ctx, w * (0.1 + r() * 0.8), h * (0.18 + r() * 0.5), 8 + r() * 30, r() < 0.7 ? '255, 208, 140' : '255, 238, 210', 0.05 + r() * 0.13, 5 + r() * 5);
  }
  grain(ctx, w, h, 20, 27); vignette(ctx, w, h, 0.66);
  const b = ctx.createLinearGradient(0, h - 220, 0, h); b.addColorStop(0, 'rgba(2,6,12,0)'); b.addColorStop(1, 'rgba(2,6,12,0.66)');
  ctx.fillStyle = b; ctx.fillRect(0, h - 220, w, 220);
}

// ---------------------------------------------------------------------------
// Photo 04 — 3:4 portrait, city lights through a rainy window
// ---------------------------------------------------------------------------
function sceneFour(w, h) {
  shade(ctx, w, h, [[0, '#06101f'], [0.45, '#0b1e33'], [1, '#050b14']]);
  const r = makeRng(404);
  // city glow band
  glow(ctx, w * 0.5, h * 0.6, w * 0.95, 'rgba(255, 170, 90, 0.26)', 'rgba(255, 140, 70, 0.2)', 'screen');
  glow(ctx, w * 0.24, h * 0.42, w * 0.6, 'rgba(90, 150, 190, 0.26)', 'rgba(70, 120, 170, 0.2)', 'screen');
  // out-of-focus city lights
  const palette = ['255, 190, 108', '255, 214, 150', '255, 150, 86', '255, 226, 186', '148, 200, 228', '255, 168, 120'];
  for (let i = 0; i < 150; i++) {
    const y = h * (0.22 + Math.pow(r(), 0.8) * 0.66);
    const x = r() * w;
    const big = r();
    const rad = 8 + Math.pow(big, 2.4) * 96;
    const col = palette[Math.floor(r() * palette.length)];
    const alpha = 0.1 + r() * 0.36;
    bokeh(ctx, x, y, rad, col, alpha, 3 + rad * 0.09, 0.55 + r() * 0.2);
    // light vertical reflection streak
    if (r() < 0.3) {
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.filter = 'blur(' + (6 + rad * 0.1) + 'px)';
      const g = ctx.createLinearGradient(0, y, 0, y + rad * 4.2);
      g.addColorStop(0, 'rgba(' + col + ',' + alpha * 0.5 + ')'); g.addColorStop(1, 'rgba(' + col + ',0)');
      ctx.fillStyle = g; ctx.fillRect(x - rad * 0.32, y, rad * 0.64, rad * 4.2); ctx.restore();
    }
  }
  // raindrops on glass (refracted warm spots)
  for (let i = 0; i < 110; i++) {
    const x = r() * w, y = r() * h, rad = 3 + Math.pow(r(), 2.2) * 16;
    ctx.save();
    ctx.filter = 'blur(1.2px)';
    const g = ctx.createRadialGradient(x - rad * 0.25, y - rad * 0.3, 0, x, y, rad);
    const warm = r() < 0.65;
    g.addColorStop(0, warm ? 'rgba(255, 236, 200, 0.62)' : 'rgba(190, 224, 244, 0.5)');
    g.addColorStop(0.55, warm ? 'rgba(255, 178, 96, 0.32)' : 'rgba(120, 170, 210, 0.26)');
    g.addColorStop(1, 'rgba(10, 20, 34, 0.02)');
    ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(x, y, rad, rad * 1.25, 0, 0, TAU); ctx.fill();
    // tiny highlight
    ctx.filter = 'none'; ctx.fillStyle = 'rgba(255, 246, 228, 0.5)';
    ctx.beginPath(); ctx.arc(x - rad * 0.28, y - rad * 0.34, Math.max(0.7, rad * 0.16), 0, TAU); ctx.fill();
    ctx.restore();
  }
  // rain streaks
  ctx.save(); ctx.lineCap = 'round';
  for (let i = 0; i < 130; i++) {
    const x = r() * w, y = r() * h, len = 30 + r() * 120;
    ctx.strokeStyle = 'rgba(200, 224, 244,' + (0.025 + r() * 0.075) + ')';
    ctx.lineWidth = 0.8 + r() * 1.8;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - len * 0.12, y + len); ctx.stroke();
  }
  ctx.restore();
  // blurred window mullions crossing the frame
  ctx.save(); ctx.filter = 'blur(14px)'; ctx.fillStyle = 'rgba(3, 7, 13, 0.85)';
  ctx.fillRect(w * 0.08 - 18, 0, 36, h); ctx.fillRect(0, h * 0.3 - 16, w, 32);
  ctx.restore();
  grain(ctx, w, h, 22, 37); vignette(ctx, w, h, 0.6);
}

// ---------------------------------------------------------------------------
// Photo 05 — 16:10 landscape, string lights over a rooftop at dusk
// ---------------------------------------------------------------------------
function sceneFive(w, h) {
  const horizon = h * 0.66;
  shade(ctx, w, h, [[0, '#081426'], [0.32, '#152c4a'], [0.52, '#3d4460'], [0.64, '#a0655a'], [0.72, '#e39b6a'], [0.8, '#5a3a3c'], [1, '#0a1019']]);
  const r = makeRng(505);
  for (let i = 0; i < 220; i++) {
    ctx.fillStyle = 'rgba(236, 240, 255,' + (0.12 + r() * 0.55) + ')';
    ctx.beginPath(); ctx.arc(r() * w, r() * h * 0.44, 0.5 + r() * 1.5, 0, TAU); ctx.fill();
  }
  // afterglow
  glow(ctx, w * 0.72, horizon, w * 0.55, 'rgba(255, 186, 120, 0.44)', 'rgba(255, 150, 90, 0.3)', 'screen');
  // distant skyline
  ctx.fillStyle = '#0d1726';
  let x = 0;
  while (x < w) {
    const bw = 40 + r() * 110, bh = 30 + r() * 150;
    ctx.fillRect(x, horizon - bh, bw, bh + 30);
    if (r() < 0.35) ctx.fillRect(x + bw * 0.4, horizon - bh - 30 - r() * 50, 4, 90);
    // windows
    for (let wy = horizon - bh + 14; wy < horizon - 6; wy += 18) {
      for (let wx = x + 8; wx < x + bw - 8; wx += 14) {
        if (r() < 0.17) { ctx.fillStyle = 'rgba(255, 206, 126,' + (0.35 + r() * 0.55) + ')'; ctx.fillRect(wx, wy, 5, 8); ctx.fillStyle = '#0d1726'; }
      }
    }
    x += bw + 4 + r() * 14;
  }
  // far city glow layer
  glow(ctx, w * 0.5, horizon, w * 0.7, 'rgba(255, 170, 100, 0.22)', 'rgba(255, 150, 90, 0.2)', 'screen');
  // rooftop floor / parapet
  ctx.fillStyle = '#070d16'; ctx.fillRect(0, horizon + 70, w, h - horizon - 70);
  const pg = ctx.createLinearGradient(0, horizon + 60, 0, h);
  pg.addColorStop(0, '#0d1828'); pg.addColorStop(1, '#03070d');
  ctx.fillStyle = pg; ctx.fillRect(0, horizon + 48, w, h - horizon - 48);
  // warm rim light along rooftop edge
  ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.filter = 'blur(3px)';
  ctx.fillStyle = 'rgba(255, 178, 104, 0.5)'; ctx.fillRect(0, horizon + 44, w, 4); ctx.restore();
  // string lights: three sagging cables
  const cables = [
    { x0: -40, y0: 96, x1: w + 40, y1: 70, sag: 170, n: 18 },
    { x0: -60, y0: 250, x1: w * 0.56, y1: 110, sag: 130, n: 12 },
    { x0: w * 0.46, y0: 100, x1: w + 60, y1: 300, sag: 190, n: 14 },
  ];
  for (const c of cables) {
    ctx.save(); ctx.strokeStyle = 'rgba(6, 10, 16, 0.9)'; ctx.lineWidth = 2.4;
    ctx.beginPath();
    for (let i = 0; i <= 60; i++) {
      const t = i / 60;
      const px = c.x0 + (c.x1 - c.x0) * t;
      const py = c.y0 + (c.y1 - c.y0) * t + Math.sin(Math.PI * t) * c.sag * (0.75 + 0.25 * Math.sin(Math.PI * t));
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.stroke(); ctx.restore();
    for (let i = 1; i < c.n; i++) {
      const t = i / c.n;
      const px = c.x0 + (c.x1 - c.x0) * t;
      const py = c.y0 + (c.y1 - c.y0) * t + Math.sin(Math.PI * t) * c.sag * (0.75 + 0.25 * Math.sin(Math.PI * t));
      const rad = 9 + r() * 4;
      glow(ctx, px, py + 10, rad * 5.5, 'rgba(255, 196, 112, 0.5)', 'rgba(255, 160, 80, 0.3)', 'lighter');
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      const gg = ctx.createRadialGradient(px - 2, py + 8, 0, px, py + 10, rad);
      gg.addColorStop(0, '#fffaf0'); gg.addColorStop(0.5, '#ffe0a2'); gg.addColorStop(1, 'rgba(255, 170, 84, 0.85)');
      ctx.fillStyle = gg; ctx.beginPath(); ctx.ellipse(px, py + 10, rad * 0.8, rad, 0, 0, TAU); ctx.fill(); ctx.restore();
    }
  }
  // rooftop plants / railing silhouettes in foreground
  ctx.fillStyle = '#03070d';
  ctx.fillRect(0, horizon + 48, w, 7);
  for (let px = 20; px < w; px += 46) ctx.fillRect(px, horizon + 34, 4, 22);
  ctx.fillRect(0, horizon + 32, w, 4);
  // potted foliage left corner
  for (let i = 0; i < 70; i++) {
    ctx.fillStyle = 'rgba(4, 9, 15, ' + (0.7 + r() * 0.3) + ')';
    const bx = 40 + r() * 320, by = horizon + 62 - Math.pow(r(), 1.4) * 150;
    ctx.beginPath(); ctx.ellipse(bx, by, 12 + r() * 32, 5 + r() * 12, r() * 3, 0, TAU); ctx.fill();
  }
  // drifting bokeh
  for (let i = 0; i < 18; i++) bokeh(ctx, r() * w, h * (0.1 + r() * 0.5), 6 + r() * 20, '255, 196, 126', 0.05 + r() * 0.1, 5);
  grain(ctx, w, h, 20, 47); vignette(ctx, w, h, 0.62);
  const b = ctx.createLinearGradient(0, h - 200, 0, h); b.addColorStop(0, 'rgba(2,6,12,0)'); b.addColorStop(1, 'rgba(2,6,12,0.66)');
  ctx.fillStyle = b; ctx.fillRect(0, h - 200, w, 200);
}

const scenes = [
  { file: 'photo-01.jpg', w: 1600, h: 1067, fn: sceneOne, seed: 11, label: 'Photo 01' },
  { file: 'photo-02.jpg', w: 1200, h: 1500, fn: sceneTwo, seed: 22, label: 'Photo 02' },
  { file: 'photo-03.jpg', w: 1600, h: 1200, fn: sceneThree, seed: 33, label: 'Photo 03' },
  { file: 'photo-04.jpg', w: 1200, h: 1600, fn: sceneFour, seed: 44, label: 'Photo 04' },
  { file: 'photo-05.jpg', w: 1600, h: 1000, fn: sceneFive, seed: 55, label: 'Photo 05' },
];

const browser = await chromium.launch({ executablePath: exe, headless: true });
try {
  for (const scene of scenes) {
    const { w, h } = scene;
    const html = `<!doctype html><html><head><meta charset="utf-8" /><style>
      @font-face { font-family: 'Cormorant'; src: url(${cormorant}) format('woff2'); font-weight: 500; }
      @font-face { font-family: 'Jost'; src: url(${jost}) format('woff2'); font-weight: 400; }
      * { margin: 0; padding: 0; box-sizing: border-box; }
      html, body { width: ${w}px; height: ${h}px; overflow: hidden; background: #06101f; }
      .shot { position: relative; width: ${w}px; height: ${h}px; overflow: hidden; }
      canvas { display: block; width: ${w}px; height: ${h}px; }
      .cap {
        position: absolute; left: 0; right: 0; bottom: ${Math.round(h * 0.045)}px; display: flex; flex-direction: column; align-items: center; gap: 6px;
        text-align: center; color: rgba(255, 243, 224, 0.86); text-shadow: 0 2px 14px rgba(0, 0, 0, 0.7);
      }
      .cap b { font-family: 'Cormorant'; font-weight: 500; font-size: ${Math.round(h * 0.028 + 6)}px; letter-spacing: 0.08em; text-transform: uppercase; }
      .cap span { font-family: 'Jost'; font-weight: 400; font-size: ${Math.round(h * 0.0135 + 4)}px; letter-spacing: 0.3em; text-transform: uppercase; color: rgba(255, 240, 218, 0.66); }
    </style></head><body>
      <div class="shot" id="shot">
        <canvas id="c" width="${w}" height="${h}"></canvas>
        <div class="cap"><b>${scene.label}</b><span>Placeholder · replace with a favourite memory</span></div>
      </div>
      <script>
        const ctx = document.getElementById('c').getContext('2d');
        const W = ${w}, H = ${h};
        ${LIB}
        (${scene.fn.toString()})(W, H);
      </script>
    </body></html>`;
    const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
    const errors = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.setContent(html, { waitUntil: 'load' });
    await page.evaluate(() => document.fonts.ready);
    await page.waitForTimeout(200);
    if (errors.length) throw new Error(`${scene.file}: ${errors.join('; ')}`);
    const buffer = await page.screenshot({ type: 'jpeg', quality: 90, clip: { x: 0, y: 0, width: w, height: h } });
    writeFileSync(resolve(outDir, scene.file), buffer);
    console.log(`  ${scene.file}  ${w}x${h}  ${(buffer.length / 1024).toFixed(0)} KB`);
    await page.close();
  }
} finally {
  await browser.close();
}
console.log('Placeholders written to public/photos.');
