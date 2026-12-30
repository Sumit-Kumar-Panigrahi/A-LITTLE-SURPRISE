import type { PaletteName, PatternName } from './types';

export type RGB = readonly [number, number, number];
type Dir = readonly [number, number, number];

export interface ParticleInit {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  sizeStart: number;
  sizeEnd: number;
  color: RGB;
  intensity?: number;
  gravity?: number;
  drag?: number;
  /** Seconds between trail sparks. 0 disables the trail. */
  trailInterval?: number;
  trailLife?: number;
  trailSize?: number;
  trailColor?: RGB;
  trailIntensity?: number;
  trailGravity?: number;
  trailDrag?: number;
  /** When > 0, brightness pulses (roughly rad/s). */
  flicker?: number;
  /** Crossette fuse time and child velocity (world units / second). */
  splitAt?: number;
  splitSpeed?: number;
  splitHue?: number;
}

export interface BurstContext {
  rng: () => number;
  /** Viewport-aware burst radius multiplier. */
  sizeScale: number;
  /** Quality-aware particle multiplier (already includes finale pressure). */
  starScale: number;
  spawn: (init: ParticleInit) => void;
}

/** Palette values are intentionally warm and restrained. Additive blending turns dense centres white-hot. */
export const COLORS = {
  gold: [1.0, 0.73, 0.35] as RGB,
  goldLight: [1.0, 0.84, 0.54] as RGB,
  champagne: [1.0, 0.89, 0.68] as RGB,
  warmWhite: [1.0, 0.95, 0.86] as RGB,
  amber: [1.0, 0.57, 0.2] as RGB,
  deepAmber: [0.98, 0.43, 0.13] as RGB,
  copper: [0.96, 0.52, 0.26] as RGB,
  rose: [0.96, 0.59, 0.49] as RGB,
  roseGold: [1.0, 0.71, 0.55] as RGB,
  silver: [0.9, 0.93, 1.0] as RGB,
} as const;

const PALETTES: Record<PaletteName, readonly RGB[]> = {
  gold: [COLORS.gold, COLORS.champagne, COLORS.goldLight, COLORS.gold, COLORS.amber, COLORS.champagne],
  champagne: [COLORS.champagne, COLORS.warmWhite, COLORS.champagne, COLORS.goldLight, COLORS.champagne],
  amber: [COLORS.amber, COLORS.gold, COLORS.deepAmber, COLORS.goldLight, COLORS.champagne, COLORS.copper],
  rose: [COLORS.rose, COLORS.roseGold, COLORS.champagne, COLORS.warmWhite, COLORS.goldLight],
  silver: [COLORS.warmWhite, COLORS.silver, COLORS.champagne, COLORS.goldLight],
  mixed: [COLORS.gold, COLORS.champagne, COLORS.amber, COLORS.roseGold, COLORS.warmWhite, COLORS.rose],
};

const GRAVITY = 3.0;
const TRAIL_COLORS: readonly RGB[] = [COLORS.goldLight, COLORS.gold, COLORS.champagne, COLORS.amber];
const CROSSETTE_CHILD_COLORS: readonly RGB[] = [COLORS.goldLight, COLORS.champagne, COLORS.roseGold];

export function createRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashSeed(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function pick<T>(items: readonly T[], rng: () => number): T {
  return items[Math.min(items.length - 1, Math.floor(rng() * items.length))];
}

function paletteColor(palette: PaletteName, rng: () => number): RGB {
  return pick(PALETTES[palette], rng);
}

function trailColor(palette: PaletteName, rng: () => number): RGB {
  if (palette === 'rose') return rng() < 0.4 ? COLORS.roseGold : pick(TRAIL_COLORS, rng);
  if (palette === 'silver') return rng() < 0.5 ? COLORS.champagne : COLORS.goldLight;
  return pick(TRAIL_COLORS, rng);
}

interface SphereOptions {
  jitter?: number;
  rotY?: number;
  upperBias?: number;
}

/** Evenly distributed shell directions using a jittered Fibonacci sphere. */
function sphereDirection(index: number, count: number, rng: () => number, options: SphereOptions = {}): Dir {
  const jitter = options.jitter ?? 0.06;
  const rotY = options.rotY ?? rng() * Math.PI * 2;
  const golden = Math.PI * (3 - Math.sqrt(5));
  const y = 1 - (2 * (index + 0.5)) / count;
  const radius = Math.sqrt(Math.max(0, 1 - y * y));
  const theta = golden * index + rotY;
  let dx = Math.cos(theta) * radius;
  let dy = y;
  let dz = Math.sin(theta) * radius;

  if (options.upperBias) {
    dy = Math.min(1, dy + options.upperBias);
  }

  dx += (rng() - 0.5) * 2 * jitter;
  dy += (rng() - 0.5) * 2 * jitter;
  dz += (rng() - 0.5) * 2 * jitter;
  const length = Math.hypot(dx, dy, dz) || 1;
  dx /= length;
  dy /= length;
  dz /= length;
  return [dx, dy, dz];
}

function rotateVector(v: Dir, rx: number, ry: number, rz: number): Dir {
  const cx = Math.cos(rx);
  const sx = Math.sin(rx);
  const cy = Math.cos(ry);
  const sy = Math.sin(ry);
  const cz = Math.cos(rz);
  const sz = Math.sin(rz);
  let [x, y, z] = v;
  // X
  [y, z] = [y * cx - z * sx, y * sx + z * cx];
  // Y
  [x, z] = [x * cy + z * sy, -x * sy + z * cy];
  // Z
  [x, y] = [x * cz - y * sz, x * sz + y * cz];
  return [x, y, z];
}

function ringDirection(index: number, count: number, rx: number, ry: number, rz: number): Dir {
  const angle = (index / count) * Math.PI * 2;
  return rotateVector([Math.cos(angle), Math.sin(angle), 0], rx, ry, rz);
}

function scaledCount(base: number, ctx: BurstContext, minimum = 18): number {
  return Math.max(minimum, Math.round(base * ctx.starScale));
}

function jitterPos(amount: number, rng: () => number): number {
  return (rng() - 0.5) * 2 * amount;
}

function addRadialStar(
  ctx: BurstContext,
  dir: Dir,
  origin: { x: number; y: number; z: number },
  options: {
    speed: number;
    life: number;
    sizeStart: number;
    sizeEnd: number;
    color: RGB;
    drag: number;
    gravity?: number;
    intensity?: number;
    trailInterval?: number;
    trailLife?: number;
    trailSize?: number;
    trailColor?: RGB;
    trailIntensity?: number;
    flicker?: number;
    splitAt?: number;
    splitSpeed?: number;
    splitHue?: number;
  },
): void {
  const { rng } = ctx;
  const startJitter = 0.18;
  ctx.spawn({
    x: origin.x + dir[0] * startJitter + jitterPos(0.08, rng),
    y: origin.y + dir[1] * startJitter + jitterPos(0.08, rng),
    z: origin.z + dir[2] * startJitter + jitterPos(0.3, rng),
    vx: dir[0] * options.speed,
    vy: dir[1] * options.speed,
    vz: dir[2] * options.speed,
    life: options.life,
    sizeStart: options.sizeStart,
    sizeEnd: options.sizeEnd,
    color: options.color,
    intensity: options.intensity ?? 1.08,
    gravity: options.gravity ?? GRAVITY,
    drag: options.drag,
    trailInterval: options.trailInterval ?? 0,
    trailLife: options.trailLife,
    trailSize: options.trailSize,
    trailColor: options.trailColor,
    trailIntensity: options.trailIntensity ?? 0.74,
    flicker: options.flicker ?? 0,
    splitAt: options.splitAt,
    splitSpeed: options.splitSpeed,
    splitHue: options.splitHue,
  });
}

interface Origin {
  x: number;
  y: number;
  z: number;
}

function addChrysanthemum(ctx: BurstContext, o: Origin, palette: PaletteName, baseSpeed: number, trail: number): void {
  const { rng, sizeScale } = ctx;
  const count = scaledCount(232, ctx, 70);
  const rotY = rng() * Math.PI * 2;
  const speed = baseSpeed * sizeScale;
  for (let i = 0; i < count; i += 1) {
    const dir = sphereDirection(i, count, rng, { jitter: 0.075, rotY });
    const s = speed * (0.9 + rng() * 0.15);
    addRadialStar(ctx, dir, o, {
      speed: s,
      life: 2.35 + rng() * 0.95,
      sizeStart: 0.6 + rng() * 0.1,
      sizeEnd: 0.22,
      color: paletteColor(palette, rng),
      intensity: 1.12,
      drag: 0.93 + rng() * 0.05,
      trailInterval: trail * (0.82 + rng() * 0.36),
      trailLife: 0.72 + rng() * 0.36,
      trailSize: 0.25,
      trailColor: trailColor(palette, rng),
      trailIntensity: 0.76,
    });
  }
  // Inner pistil gives the shell depth and a hot, champagne heart.
  const inner = scaledCount(54, ctx, 20);
  for (let i = 0; i < inner; i += 1) {
    const dir = sphereDirection(i, inner, rng, { jitter: 0.12, rotY: rotY + 1.1 });
    addRadialStar(ctx, dir, o, {
      speed: speed * (0.43 + rng() * 0.1),
      life: 1.45 + rng() * 0.55,
      sizeStart: 0.44,
      sizeEnd: 0.16,
      color: rng() < 0.55 ? COLORS.champagne : COLORS.warmWhite,
      intensity: 1.04,
      drag: 1.5,
      trailInterval: 0.05,
      trailLife: 0.4,
      trailSize: 0.2,
      trailColor: COLORS.goldLight,
      trailIntensity: 0.62,
    });
  }
}

function addPeony(ctx: BurstContext, o: Origin, palette: PaletteName, baseSpeed: number, layerScale = 1): void {
  const { rng, sizeScale } = ctx;
  const count = scaledCount(252 * layerScale, ctx, 60);
  const rotY = rng() * Math.PI * 2;
  const speed = baseSpeed * sizeScale * (0.88 + 0.12 * layerScale);
  for (let i = 0; i < count; i += 1) {
    const dir = sphereDirection(i, count, rng, { jitter: 0.065, rotY });
    const s = speed * (0.9 + rng() * 0.15);
    const hasShortTrail = rng() < 0.24;
    addRadialStar(ctx, dir, o, {
      speed: s,
      life: 1.9 + rng() * 0.7,
      sizeStart: 0.62 + rng() * 0.11,
      sizeEnd: 0.22,
      color: paletteColor(palette, rng),
      drag: 1.04 + rng() * 0.07,
      gravity: 2.75,
      intensity: 1.16,
      trailInterval: hasShortTrail ? 0.03 : 0,
      trailLife: 0.5,
      trailSize: 0.21,
      trailColor: COLORS.goldLight,
      trailIntensity: 0.62,
    });
  }
  const inner = scaledCount(66, ctx, 18);
  for (let i = 0; i < inner; i += 1) {
    const dir = sphereDirection(i, inner, rng, { jitter: 0.14, rotY: rotY + 2.2 });
    addRadialStar(ctx, dir, o, {
      speed: speed * (0.45 + rng() * 0.09),
      life: 1.5 + rng() * 0.5,
      sizeStart: 0.42,
      sizeEnd: 0.15,
      color: palette === 'gold' ? COLORS.champagne : paletteColor(palette, rng),
      drag: 1.5,
      gravity: 2.6,
      intensity: 1.04,
    });
  }
}

function addWillow(ctx: BurstContext, o: Origin, palette: PaletteName, baseSpeed: number, layerScale = 1): void {
  const { rng, sizeScale } = ctx;
  const count = scaledCount(168 * layerScale, ctx, 54);
  const rotY = rng() * Math.PI * 2;
  const speed = baseSpeed * sizeScale;
  for (let i = 0; i < count; i += 1) {
    const dir = sphereDirection(i, count, rng, { jitter: 0.055, rotY, upperBias: 0.06 });
    const s = speed * (0.88 + rng() * 0.2);
    const color =
      palette === 'champagne'
        ? rng() < 0.6
          ? COLORS.champagne
          : COLORS.goldLight
        : rng() < 0.5
          ? COLORS.gold
          : rng() < 0.5
            ? COLORS.amber
            : rng() < 0.55
              ? COLORS.goldLight
              : COLORS.deepAmber;
    ctx.spawn({
      x: o.x + dir[0] * 0.22 + jitterPos(0.08, rng),
      y: o.y + dir[1] * 0.22 + jitterPos(0.08, rng),
      z: o.z + dir[2] * 0.22 + jitterPos(0.35, rng),
      vx: dir[0] * s,
      vy: dir[1] * s,
      vz: dir[2] * s * 0.75,
      life: 4.65 + rng() * 1.65,
      sizeStart: 0.5 + rng() * 0.08,
      sizeEnd: 0.17,
      color,
      intensity: 1.08,
      gravity: 4.0 + rng() * 0.35,
      drag: 0.37 + rng() * 0.05,
      trailInterval: 0.021 * (0.86 + rng() * 0.28),
      trailLife: 0.95 + rng() * 0.4,
      trailSize: 0.25,
      trailColor: rng() < 0.55 ? COLORS.gold : COLORS.amber,
      trailIntensity: 0.72,
    });
  }
  const inner = scaledCount(38, ctx, 12);
  for (let i = 0; i < inner; i += 1) {
    const dir = sphereDirection(i, inner, rng, { jitter: 0.11, rotY: rotY + 1.7 });
    addRadialStar(ctx, dir, o, {
      speed: speed * (0.5 + rng() * 0.12),
      life: 2.15 + rng() * 0.55,
      sizeStart: 0.38,
      sizeEnd: 0.14,
      color: rng() < 0.6 ? COLORS.champagne : COLORS.warmWhite,
      drag: 1.25,
      gravity: 3.2,
      intensity: 1.0,
      trailInterval: 0.05,
      trailLife: 0.45,
      trailSize: 0.2,
      trailColor: COLORS.goldLight,
      trailIntensity: 0.58,
    });
  }
}

function addCrossette(ctx: BurstContext, o: Origin, palette: PaletteName): void {
  const { rng, sizeScale } = ctx;
  const count = scaledCount(48, ctx, 24);
  const rotY = rng() * Math.PI * 2;
  const speed = 27.5 * sizeScale;
  for (let i = 0; i < count; i += 1) {
    const dir = sphereDirection(i, count, rng, { jitter: 0.045, rotY });
    const s = speed * (0.9 + rng() * 0.14);
    const childColorIndex = rng() < 0.5 ? 0 : rng() < 0.65 ? 1 : 2;
    const color = palette === 'amber' ? (rng() < 0.6 ? COLORS.gold : COLORS.champagne) : paletteColor(palette, rng);
    addRadialStar(ctx, dir, o, {
      speed: s,
      life: 1.12,
      sizeStart: 0.78,
      sizeEnd: 0.44,
      color,
      intensity: 1.16,
      gravity: 1.45,
      drag: 0.82 + rng() * 0.05,
      trailInterval: 0.016,
      trailLife: 0.58,
      trailSize: 0.28,
      trailColor: COLORS.goldLight,
      trailIntensity: 0.8,
      splitAt: 0.56 + rng() * 0.14,
      splitSpeed: 10.8 * sizeScale,
      splitHue: childColorIndex,
    });
  }
  const inner = scaledCount(78, ctx, 20);
  for (let i = 0; i < inner; i += 1) {
    const dir = sphereDirection(i, inner, rng, { jitter: 0.12, rotY: rotY + 0.9 });
    addRadialStar(ctx, dir, o, {
      speed: speed * (0.42 + rng() * 0.1),
      life: 1.7 + rng() * 0.5,
      sizeStart: 0.4,
      sizeEnd: 0.15,
      color: rng() < 0.5 ? COLORS.champagne : COLORS.goldLight,
      drag: 1.5,
      gravity: 2.7,
      intensity: 1.02,
      trailInterval: 0.05,
      trailLife: 0.4,
      trailSize: 0.2,
      trailColor: COLORS.goldLight,
      trailIntensity: 0.6,
    });
  }
}

function addRing(
  ctx: BurstContext,
  o: Origin,
  palette: PaletteName,
  count: number,
  speedMul: number,
  tilt: readonly [number, number, number],
  trail: number,
  options: { rose?: boolean } = {},
): void {
  const { rng, sizeScale } = ctx;
  const n = scaledCount(count, ctx, 36);
  const speed = 32.0 * sizeScale * speedMul;
  const [rx, ry, rz] = tilt;
  for (let i = 0; i < n; i += 1) {
    const dir = ringDirection(i, n, rx, ry, rz);
    const s = speed * (0.975 + rng() * 0.05);
    const color = options.rose
      ? paletteColor('rose', rng)
      : paletteColor(palette === 'gold' || palette === 'champagne' ? palette : 'gold', rng);
    addRadialStar(ctx, dir, o, {
      speed: s,
      life: 2.2 + rng() * 0.65,
      sizeStart: 0.62 + rng() * 0.08,
      sizeEnd: 0.22,
      color,
      intensity: 1.14,
      gravity: 2.68,
      drag: 1.06 + rng() * 0.05,
      trailInterval: trail * (0.85 + rng() * 0.28),
      trailLife: 0.7 + rng() * 0.34,
      trailSize: 0.25,
      trailColor: options.rose ? COLORS.roseGold : trailColor(palette, rng),
      trailIntensity: 0.74,
    });
  }
}

function addPalm(ctx: BurstContext, o: Origin, palette: PaletteName): void {
  const { rng, sizeScale } = ctx;
  const count = scaledCount(68, ctx, 28);
  const rotY = rng() * Math.PI * 2;
  const speed = 33.5 * sizeScale;
  for (let i = 0; i < count; i += 1) {
    const dir = sphereDirection(i, count, rng, { jitter: 0.05, rotY, upperBias: 0.1 });
    const s = speed * (0.88 + rng() * 0.18);
    addRadialStar(ctx, dir, o, {
      speed: s,
      life: 3.0 + rng() * 0.75,
      sizeStart: 0.92 + rng() * 0.14,
      sizeEnd: 0.28,
      color: rng() < 0.55 ? COLORS.gold : paletteColor(palette, rng),
      intensity: 1.2,
      gravity: 3.5,
      drag: 0.95 + rng() * 0.05,
      trailInterval: 0.012 * (0.85 + rng() * 0.25),
      trailLife: 0.85 + rng() * 0.4,
      trailSize: 0.3,
      trailColor: rng() < 0.6 ? COLORS.goldLight : COLORS.amber,
      trailIntensity: 0.82,
    });
  }
  const inner = scaledCount(56, ctx, 16);
  for (let i = 0; i < inner; i += 1) {
    const dir = sphereDirection(i, inner, rng, { jitter: 0.12, rotY: rotY + 2.4 });
    addRadialStar(ctx, dir, o, {
      speed: speed * (0.4 + rng() * 0.12),
      life: 1.8 + rng() * 0.6,
      sizeStart: 0.42,
      sizeEnd: 0.15,
      color: rng() < 0.55 ? COLORS.champagne : COLORS.warmWhite,
      intensity: 1.02,
      gravity: 2.9,
      drag: 1.5,
      trailInterval: 0.05,
      trailLife: 0.4,
      trailSize: 0.2,
      trailColor: COLORS.goldLight,
      trailIntensity: 0.58,
    });
  }
}

function addStrobe(ctx: BurstContext, o: Origin, palette: PaletteName): void {
  const { rng, sizeScale } = ctx;
  const count = scaledCount(190, ctx, 52);
  const rotY = rng() * Math.PI * 2;
  const speed = 26.5 * sizeScale;
  for (let i = 0; i < count; i += 1) {
    const dir = sphereDirection(i, count, rng, { jitter: 0.08, rotY });
    const s = speed * (0.86 + rng() * 0.18);
    const color = rng() < 0.55 ? COLORS.warmWhite : rng() < 0.5 ? COLORS.champagne : COLORS.silver;
    ctx.spawn({
      x: o.x + dir[0] * 0.2 + jitterPos(0.08, rng),
      y: o.y + dir[1] * 0.2 + jitterPos(0.08, rng),
      z: o.z + dir[2] * 0.2 + jitterPos(0.35, rng),
      vx: dir[0] * s,
      vy: dir[1] * s,
      vz: dir[2] * s * 0.8,
      life: 3.45 + rng() * 1.45,
      sizeStart: 0.58 + rng() * 0.12,
      sizeEnd: 0.22,
      color,
      intensity: 1.16,
      gravity: 1.5,
      drag: 1.2 + rng() * 0.08,
      flicker: 14 + rng() * 12,
    });
  }
  const inner = scaledCount(46, ctx, 16);
  for (let i = 0; i < inner; i += 1) {
    const dir = sphereDirection(i, inner, rng, { jitter: 0.1, rotY: rotY + 1.4 });
    addRadialStar(ctx, dir, o, {
      speed: speed * (0.58 + rng() * 0.1),
      life: 1.75 + rng() * 0.5,
      sizeStart: 0.4,
      sizeEnd: 0.15,
      color: palette === 'champagne' ? COLORS.goldLight : paletteColor(palette, rng),
      intensity: 1.0,
      gravity: 2.1,
      drag: 1.45,
      trailInterval: 0.05,
      trailLife: 0.4,
      trailSize: 0.2,
      trailColor: COLORS.goldLight,
      trailIntensity: 0.58,
    });
  }
}

function addDoubleRing(ctx: BurstContext, o: Origin, palette: PaletteName): void {
  const { rng } = ctx;
  const rz = rng() * Math.PI * 2;
  addRing(ctx, o, 'gold', 122, 1.0, [(rng() - 0.5) * 1.15, (rng() - 0.5) * 0.95, rz], 0.04, {});
  addRing(ctx, o, palette, 94, 0.68, [0.5 + (rng() - 0.5) * 0.5, -0.38 + (rng() - 0.5) * 0.4, rz + 0.55], 0.042, {
    rose: true,
  });
  // A small bright heart ties the two rings together.
  const inner = scaledCount(54, ctx, 16);
  for (let i = 0; i < inner; i += 1) {
    const dir = sphereDirection(i, inner, rng, { jitter: 0.11, rotY: rz + 1.3 });
    addRadialStar(ctx, dir, o, {
      speed: 7.6 * ctx.sizeScale * (0.86 + rng() * 0.25),
      life: 1.6 + rng() * 0.55,
      sizeStart: 0.27,
      sizeEnd: 0.11,
      color: rng() < 0.5 ? COLORS.warmWhite : COLORS.champagne,
      intensity: 0.88,
      gravity: 2.4,
      drag: 1.05,
      flicker: rng() < 0.45 ? 17 + rng() * 5 : 0,
    });
  }
}

/** Main entry: expands one shell pattern around `origin`. */
export function createBurst(pattern: PatternName, palette: PaletteName, origin: Origin, ctx: BurstContext): void {
  const o: Origin = { x: origin.x, y: origin.y, z: origin.z };
  switch (pattern) {
    case 'dahlia': {
      const { rng, sizeScale } = ctx;
      const count = scaledCount(130, ctx, 50);
      const rotY = rng() * Math.PI * 2;
      const speed = 25.6 * sizeScale;
      for (let i = 0; i < count; i += 1) {
        const dir = sphereDirection(i, count, rng, { jitter: 0.055, rotY });
        addRadialStar(ctx, dir, o, {
          speed: speed * (0.9 + rng() * 0.14),
          life: 2.72 + rng() * 0.78,
          sizeStart: 0.47 + rng() * 0.07,
          sizeEnd: 0.18,
          color: paletteColor(palette === 'gold' ? 'gold' : palette, rng),
          intensity: 1.0,
          gravity: 3.15,
          drag: 0.49 + rng() * 0.04,
          trailInterval: 0.03 * (0.82 + rng() * 0.34),
          trailLife: 0.72 + rng() * 0.36,
          trailSize: 0.175,
          trailColor: trailColor(palette, rng),
          trailIntensity: 0.55,
        });
      }
      const inner = scaledCount(42, ctx, 16);
      for (let i = 0; i < inner; i += 1) {
        const dir = sphereDirection(i, inner, rng, { jitter: 0.12, rotY: rotY + 1.85 });
        addRadialStar(ctx, dir, o, {
          speed: speed * (0.43 + rng() * 0.08),
          life: 1.55 + rng() * 0.55,
          sizeStart: 0.28,
          sizeEnd: 0.11,
          color: rng() < 0.6 ? COLORS.champagne : COLORS.warmWhite,
          intensity: 0.86,
          gravity: 2.8,
          drag: 0.92,
          trailInterval: 0.08,
          trailLife: 0.34,
          trailSize: 0.12,
          trailColor: COLORS.goldLight,
          trailIntensity: 0.38,
        });
      }
      break;
    }
    case 'chrysanthemum':
      addChrysanthemum(ctx, o, palette, 22.9, 0.036);
      break;
    case 'peony':
      addPeony(ctx, o, palette, 22.1);
      break;
    case 'willow':
      addWillow(ctx, o, palette, 17.2);
      break;
    case 'crossette':
      addCrossette(ctx, o, palette);
      break;
    case 'ring': {
      const { rng } = ctx;
      const rz = rng() * Math.PI * 2;
      addRing(ctx, o, palette, 148, 1.0, [(rng() - 0.5) * 1.05, (rng() - 0.5) * 0.95, rz], 0.04);
      const inner = scaledCount(78, ctx, 22);
      for (let i = 0; i < inner; i += 1) {
        const dir = sphereDirection(i, inner, rng, { jitter: 0.11, rotY: rz + 0.8 });
        addRadialStar(ctx, dir, o, {
          speed: 22.2 * ctx.sizeScale * 0.48 * (0.88 + rng() * 0.16),
          life: 1.8 + rng() * 0.55,
          sizeStart: 0.27,
          sizeEnd: 0.11,
          color: rng() < 0.6 ? COLORS.champagne : COLORS.warmWhite,
          intensity: 0.86,
          gravity: 2.65,
          drag: 0.95,
          trailInterval: 0.085,
          trailLife: 0.34,
          trailSize: 0.12,
          trailColor: COLORS.goldLight,
          trailIntensity: 0.36,
        });
      }
      break;
    }
    case 'doubleRing':
      addDoubleRing(ctx, o, palette);
      break;
    case 'palm':
      addPalm(ctx, o, palette);
      break;
    case 'strobe':
      addStrobe(ctx, o, palette);
      break;
    default:
      addChrysanthemum(ctx, o, 'gold', 22.9, 0.036);
  }
}

/** Late crackling glitter that pops across the fading shell. */
export function emitCrackle(
  origin: Origin,
  scale: number,
  palette: PaletteName,
  ctx: BurstContext,
): void {
  const { rng, sizeScale } = ctx;
  const count = scaledCount(160, ctx, 48);
  const rotY = rng() * Math.PI * 2;
  const spread = 11.2 * sizeScale * scale;
  for (let i = 0; i < count; i += 1) {
    const dir = sphereDirection(i, count, rng, { jitter: 0.16, rotY });
    const radius = spread * (0.12 + 0.88 * Math.cbrt(rng()));
    const popDir = sphereDirection(i + 13, count, rng, { jitter: 0.3, rotY: rotY + 2.1 });
    const popSpeed = (0.8 + rng() * 4.2) * sizeScale;
    const bright = rng();
    const color: RGB =
      palette === 'rose'
        ? bright < 0.55
          ? COLORS.warmWhite
          : bright < 0.8
            ? COLORS.roseGold
            : COLORS.champagne
        : bright < 0.68
          ? COLORS.warmWhite
          : bright < 0.88
            ? COLORS.champagne
            : COLORS.goldLight;
    ctx.spawn({
      x: origin.x + dir[0] * radius,
      y: origin.y + dir[1] * radius,
      z: origin.z + dir[2] * radius * 0.6,
      vx: popDir[0] * popSpeed,
      vy: popDir[1] * popSpeed + 0.4,
      vz: popDir[2] * popSpeed * 0.5,
      life: 0.34 + rng() * 0.82,
      sizeStart: 0.2 + rng() * 0.14,
      sizeEnd: 0.07,
      color,
      intensity: 1.0,
      gravity: 1.25,
      drag: 1.15 + rng() * 0.5,
      flicker: 30 + rng() * 34,
    });
  }
}

/** Four-way child stars for a splitting crossette comet. */
export function crossetteChildren(
  vx: number,
  vy: number,
  vz: number,
  speed: number,
  hue: number,
  ctx: BurstContext,
): Array<{ vx: number; vy: number; vz: number; color: RGB; flicker: number }> {
  const { rng } = ctx;
  const vLen = Math.hypot(vx, vy, vz) || 1;
  const fx = vx / vLen;
  const fy = vy / vLen;
  const fz = vz / vLen;
  // Axis A lies in the screen plane, perpendicular to the parent's travel.
  let ax = -fy;
  let ay = fx;
  let az = 0;
  let aLen = Math.hypot(ax, ay, az);
  if (aLen < 0.05) {
    ax = 1;
    ay = 0;
    az = 0;
    aLen = 1;
  }
  ax /= aLen;
  ay /= aLen;
  az /= aLen;
  // Axis B completes an orthonormal frame with the parent velocity.
  const bx = fy * az - fz * ay;
  const by = fz * ax - fx * az;
  const bz = fx * ay - fy * ax;
  const base = 0.34;
  const childSpeed = speed / Math.SQRT2;
  const color = CROSSETTE_CHILD_COLORS[hue % CROSSETTE_CHILD_COLORS.length];
  const signs: ReadonlyArray<readonly [number, number]> = [
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1],
  ];
  return signs.map(([sa, sb]) => ({
    vx: vx * base + (ax * sa + bx * sb) * childSpeed + (rng() - 0.5) * 0.55,
    vy: vy * base + (ay * sa + by * sb) * childSpeed + (rng() - 0.3) * 0.4,
    vz: vz * base + (az * sa + bz * sb) * childSpeed + (rng() - 0.5) * 0.6,
    color,
    flicker: 20 + rng() * 6,
  }));
}
