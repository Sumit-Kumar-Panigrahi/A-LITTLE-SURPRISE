import
  {
    COLORS,
    createBurst,
    createRng,
    crossetteChildren,
    emitCrackle,
    hashSeed,
    type BurstContext,
    type ParticleInit,
    type RGB,
  } from '../bursts';
import { DEFAULT_CRACKLE_DELAY, PATTERN_DEFAULTS } from '../config';
import type
  {
    EngineStats,
    FireworkSpec,
    PaletteName,
    ShowEngine,
    ShowEngineOptions,
  } from '../types';

const VIEW_HEIGHT = 59.5;

interface P2 {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  life: number;
  sizeStart: number;
  sizeEnd: number;
  r: number;
  g: number;
  b: number;
  gravity: number;
  drag: number;
  trail: boolean;
  trailInterval: number;
  trailTimer: number;
  trailLife: number;
  trailSize: number;
  trailR: number;
  trailG: number;
  trailB: number;
  trailGravity: number;
  trailDrag: number;
  flicker: number;
  phase: number;
  splitAt: number;
  splitSpeed: number;
  splitHue: number;
}

interface Rocket2D {
  spec: FireworkSpec;
  palette: PaletteName;
  sx: number;
  sy: number;
  sz: number;
  cx: number;
  cy: number;
  cz: number;
  tx: number;
  ty: number;
  tz: number;
  px: number;
  py: number;
  pz: number;
  age: number;
  rise: number;
  trailTimer: number;
  seed: number;
  sizeScale: number;
}

interface Flare2D {
  x: number;
  y: number;
  color: RGB;
  start: number;
  end: number;
  age: number;
  life: number;
  opacity: number;
  delay: number;
}

const FLARE_COLORS: Record<PaletteName, RGB> = {
  gold: [1.0, 0.76, 0.42],
  champagne: [1.0, 0.89, 0.72],
  amber: [1.0, 0.66, 0.3],
  rose: [0.95, 0.66, 0.58],
  silver: [0.96, 0.93, 0.88],
  mixed: [1.0, 0.82, 0.55],
};

const SPRITE_COLORS = new Map<string, HTMLCanvasElement>();

function glowSprite(r: number, g: number, b: number): HTMLCanvasElement {
  const cr = Math.round(Math.min(1, Math.max(0, r)) * 32) * 8;
  const cg = Math.round(Math.min(1, Math.max(0, g)) * 32) * 8;
  const cb = Math.round(Math.min(1, Math.max(0, b)) * 32) * 8;
  const key = `${cr},${cg},${cb}`;
  const existing = SPRITE_COLORS.get(key);
  if (existing) return existing;
  const canvas = document.createElement('canvas');
  canvas.width = 48;
  canvas.height = 48;
  const c = canvas.getContext('2d');
  if (c) {
    const grad = c.createRadialGradient(24, 24, 0, 24, 24, 24);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.16, `rgba(${Math.min(255, cr + 80)},${Math.min(255, cg + 80)},${Math.min(255, cb + 80)},0.9)`);
    grad.addColorStop(0.36, `rgba(${cr},${cg},${cb},0.46)`);
    grad.addColorStop(0.68, `rgba(${cr},${cg},${cb},0.1)`);
    grad.addColorStop(1, `rgba(${cr},${cg},${cb},0)`);
    c.fillStyle = grad;
    c.fillRect(0, 0, 48, 48);
  }
  SPRITE_COLORS.set(key, canvas);
  return canvas;
}

/**
 * Lightweight Canvas 2D fallback. It reuses the same ballistic shell patterns as the WebGL
 * engine so the story still works if WebGL is blocked or unavailable.
 */
export class Canvas2DShowEngine implements ShowEngine {
  readonly kind = 'canvas2d' as const;

  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly quality: ShowEngineOptions['quality'];
  private readonly reducedMotion: boolean;
  private readonly capacity: number;

  private timeScale: number;
  private time = 0;
  private ambientTime = 0;
  private running = false;
  private destroyed = false;
  private rafId = 0;
  private lastFrame = 0;

  private width = 1280;
  private height = 720;
  private dpr = 1;
  private aspect = 16 / 9;
  private viewWidth = VIEW_HEIGHT * (16 / 9);
  private sizeScale = 0.96;
  private xFit = 1;
  private unit = 12;

  private particles: P2[] = [];
  private rockets: Rocket2D[] = [];
  private flares: Flare2D[] = [];
  private events: Array<{ at: number; fn: () => void }> = [];
  private waiters: Array<{ at: number; resolve: (ok: boolean) => void }> = [];
  private launches = 0;
  private explosions = 0;
  private shake = 0;
  private focusTarget = 0;
  private focusMix = 0;
  private nextShootingStar = 5;
  private readonly rng = createRng(0x2d2d2d2d);
  private readonly shootRng = createRng(0x5a0071);
  private readonly splitRng = createRng(0xc205e77e);

  private stars: Array<{ x: number; y: number; r: number; a: number; speed: number; phase: number; warm: boolean }> = [];

  constructor(options: ShowEngineOptions) {
    this.canvas = options.canvas;
    const ctx = this.canvas.getContext('2d', { alpha: true });
    if (!ctx) throw new Error('Canvas 2D is unavailable');
    this.ctx = ctx;
    this.quality = options.quality;
    this.reducedMotion = options.reducedMotion;
    this.timeScale = options.timeScale ?? 1;
    this.capacity = Math.min(10500, options.quality.capacity);

    this.handleResize();
    window.addEventListener('resize', this.handleResize, { passive: true });
    window.addEventListener('orientationchange', this.handleResize, { passive: true });
  }

  start(): void {
    if (this.running || this.destroyed) return;
    this.running = true;
    this.lastFrame = performance.now();
    this.nextShootingStar = this.ambientTime + 4.5 + this.shootRng() * 3;
    this.rafId = requestAnimationFrame(this.frame);
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.running = false;
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('orientationchange', this.handleResize);
    this.releaseWaiters(false);
  }

  clear(): void {
    this.releaseWaiters(false);
    this.events = [];
    this.rockets = [];
    this.particles = [];
    this.flares = [];
    this.launches = 0;
    this.explosions = 0;
    this.time = 0;
    this.shake = 0;
    this.focusTarget = 0;
    this.focusMix = 0;
  }

  wait(seconds: number): Promise<boolean> {
    if (this.destroyed) return Promise.resolve(false);
    return new Promise((resolve) => {
      this.waiters.push({ at: this.time + Math.max(0, seconds), resolve });
    });
  }

  after(seconds: number, callback: () => void): void {
    if (this.destroyed) return;
    this.events.push({ at: this.time + Math.max(0, seconds), fn: callback });
  }

  setPhotoFocus(active: boolean): void {
    this.focusTarget = active ? 1 : 0;
  }

  setTimeScale(scale: number): void {
    if (Number.isFinite(scale)) this.timeScale = Math.min(20, Math.max(0.1, scale));
  }

  getStats(): EngineStats {
    return {
      kind: this.kind,
      launches: this.launches,
      explosions: this.explosions,
      particles: this.particles.length,
      capacity: this.capacity,
      time: this.time,
      quality: this.quality.tier,
    };
  }

  private releaseWaiters(ok: boolean): void {
    const list = this.waiters;
    this.waiters = [];
    for (const waiter of list) waiter.resolve(ok);
  }

  private readonly handleResize = (): void => {
    if (this.destroyed) return;
    this.width = Math.max(1, window.innerWidth);
    this.height = Math.max(1, window.innerHeight);
    this.dpr = Math.min(window.devicePixelRatio || 1, this.quality.maxDpr, 2);
    this.canvas.width = Math.round(this.width * this.dpr);
    this.canvas.height = Math.round(this.height * this.dpr);
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    this.aspect = this.width / this.height;
    this.viewWidth = VIEW_HEIGHT * this.aspect;
    this.sizeScale = Math.min(1.02, Math.max(0.7, 0.7 + (this.aspect - 0.5) * 0.215));
    this.xFit = Math.min(1, Math.max(0.56, 0.56 + (this.aspect - 0.5) * 0.4));
    this.unit = this.height / VIEW_HEIGHT;

    const starCount = Math.round(this.quality.starCount * 0.8);
    this.stars = [];
    for (let i = 0; i < starCount; i += 1) {
      const band = i < starCount * 0.3;
      let x = this.rng() * this.width;
      let y: number;
      if (band) {
        const gauss = Math.sqrt(-2 * Math.log(Math.max(1e-6, this.rng()))) * Math.cos(2 * Math.PI * this.rng());
        y = this.height * (0.62 - ((x / this.width - 0.5) * 0.34)) + gauss * this.height * 0.07;
      } else {
        y = this.rng() * this.height;
      }
      this.stars.push({
        x,
        y,
        r: band ? 0.45 + this.rng() * 0.55 : 0.55 + this.rng() * 0.95,
        a: band ? 0.16 + this.rng() * 0.3 : 0.35 + this.rng() * 0.55,
        speed: 0.35 + this.rng() * 1.2,
        phase: this.rng(),
        warm: this.rng() < 0.22,
      });
    }
  };

  launch(spec: FireworkSpec): void {
    if (this.destroyed) return;
    this.launches += 1;
    const seed = (spec.seed ?? hashSeed(`${spec.id ?? 'shot'}-${this.launches}`)) >>> 0;
    const rng = createRng(seed);
    const pattern = spec.pattern;
    const defaults = PATTERN_DEFAULTS[pattern];
    const palette = spec.palette ?? defaults.palette;
    const baseScale = spec.scale ?? defaults.scale;

    const tx = spec.target.x * this.xFit * (this.viewWidth * 0.5);
    const ty = spec.target.y * (VIEW_HEIGHT * 0.5);
    const tz = (rng() - 0.5) * 2.2;
    const launchX = spec.target.x * (this.aspect < 0.8 ? 0.42 : 0.7) + (rng() - 0.5) * 0.12;
    const sx = launchX * (this.viewWidth * 0.5);
    const sy = -VIEW_HEIGHT * 0.5 - 2.2;
    const sz = tz + (rng() - 0.5) * 1.8;

    this.rockets.push({
      spec,
      palette,
      sx,
      sy,
      sz,
      cx: sx + (tx - sx) * 0.52 + (rng() - 0.5) * this.viewWidth * 0.045,
      cy: sy + (ty - sy) * 0.7,
      cz: tz + (rng() - 0.5) * 2.2,
      tx,
      ty,
      tz,
      px: sx,
      py: sy,
      pz: sz,
      age: 0,
      rise: Math.max(0.35, spec.riseTime),
      trailTimer: 0,
      seed,
      sizeScale: this.sizeScale * baseScale * (spec.isFinale ? 1.055 : 1) * (this.reducedMotion ? 0.86 : 1),
    });
  }

  private allocate(init: ParticleInit): P2 | null {
    if (this.particles.length >= this.capacity) return null;
    const intensity = init.intensity ?? 1;
    const colorIntensity = init.trailIntensity ?? 0.5;
    const tc = init.trailColor ?? init.color;
    const hasTrail = (init.trailInterval ?? 0) > 0;
    const adjustedInterval = (init.trailInterval ?? 0) / this.quality.trailRateScale;
    const p: P2 = {
      x: init.x,
      y: init.y,
      z: init.z,
      vx: init.vx,
      vy: init.vy,
      vz: init.vz,
      age: 0,
      life: init.life,
      sizeStart: init.sizeStart,
      sizeEnd: init.sizeEnd,
      r: init.color[0] * intensity,
      g: init.color[1] * intensity,
      b: init.color[2] * intensity,
      gravity: init.gravity ?? 3,
      drag: init.drag ?? 0.6,
      trail: hasTrail,
      trailInterval: adjustedInterval,
      trailTimer: adjustedInterval * (0.3 + 0.65 * this.rng()),
      trailLife: init.trailLife ?? 0.6,
      trailSize: init.trailSize ?? 0.14,
      trailR: tc[0] * colorIntensity,
      trailG: tc[1] * colorIntensity,
      trailB: tc[2] * colorIntensity,
      trailGravity: init.trailGravity ?? 1.05,
      trailDrag: init.trailDrag ?? 0.85,
      flicker: init.flicker ?? 0,
      phase: this.rng(),
      splitAt: init.splitAt ?? -1,
      splitSpeed: init.splitSpeed ?? 0,
      splitHue: init.splitHue ?? 0,
    };
    this.particles.push(p);
    return p;
  }

  private emitTrail(src: P2): void {
    if (this.particles.length >= this.capacity) return;
    const rng = this.rng;
    const dim = 0.78 + rng() * 0.32;
    this.particles.push({
      x: src.x + (rng() - 0.5) * 0.14,
      y: src.y + (rng() - 0.5) * 0.14,
      z: 0,
      vx: src.vx * 0.11 + (rng() - 0.5) * 0.7,
      vy: src.vy * 0.11 + (rng() - 0.5) * 0.7 - 0.08,
      vz: 0,
      age: 0,
      life: src.trailLife * (0.62 + rng() * 0.5),
      sizeStart: src.trailSize * (0.72 + rng() * 0.42),
      sizeEnd: src.trailSize * 0.3,
      r: src.trailR * dim,
      g: src.trailG * dim,
      b: src.trailB * dim,
      gravity: src.trailGravity * (0.65 + rng() * 0.5),
      drag: src.trailDrag * (0.78 + rng() * 0.5),
      trail: false,
      trailInterval: 0,
      trailTimer: 0,
      trailLife: 0,
      trailSize: 0,
      trailR: 0,
      trailG: 0,
      trailB: 0,
      trailGravity: 0,
      trailDrag: 0,
      flicker: 0,
      phase: 0,
      splitAt: -1,
      splitSpeed: 0,
      splitHue: 0,
    });
  }

  private ember(
    x: number,
    y: number,
    vx: number,
    vy: number,
    life: number,
    sizeStart: number,
    sizeEnd: number,
    color: RGB,
    intensity: number,
    gravity: number,
    drag: number,
    flicker = 0,
  ): void {
    if (this.particles.length >= this.capacity) return;
    this.particles.push({
      x,
      y,
      z: 0,
      vx,
      vy,
      vz: 0,
      age: 0,
      life,
      sizeStart,
      sizeEnd,
      r: color[0] * intensity,
      g: color[1] * intensity,
      b: color[2] * intensity,
      gravity,
      drag,
      trail: false,
      trailInterval: 0,
      trailTimer: 0,
      trailLife: 0,
      trailSize: 0,
      trailR: 0,
      trailG: 0,
      trailB: 0,
      trailGravity: 0,
      trailDrag: 0,
      flicker,
      phase: this.rng(),
      splitAt: -1,
      splitSpeed: 0,
      splitHue: 0,
    });
  }

  private readonly frame = (now: number): void => {
    if (!this.running) return;
    this.rafId = requestAnimationFrame(this.frame);
    const elapsed = Math.min(0.1, Math.max(0, (now - this.lastFrame) / 1000));
    this.lastFrame = now;
    this.ambientTime += elapsed * (this.reducedMotion ? 0.35 : 1);

    let remaining = elapsed * this.timeScale;
    let guard = 0;
    while (remaining > 0.0001 && guard < 12) {
      const step = Math.min(0.05, remaining);
      this.simulate(step);
      remaining -= step;
      guard += 1;
    }
    this.draw();
  };

  private simulate(dt: number): void {
    this.time += dt;
    this.simulateRockets(dt);
    this.simulateParticles(dt);
    this.simulateFlares(dt);

    const focusRate = 1 - Math.exp(-dt * 4.6);
    this.focusMix += (this.focusTarget - this.focusMix) * focusRate;
    this.shake *= Math.exp(-dt * 5.2);

    if (this.quality.shootingStars && !this.reducedMotion && this.ambientTime >= this.nextShootingStar) {
      this.nextShootingStar = this.ambientTime + 6 + this.shootRng() * 6;
      if (this.focusTarget < 0.2) {
        const dir = this.shootRng() < 0.5 ? 1 : -1;
        const sx = -dir * this.viewWidth * (0.34 + this.shootRng() * 0.1);
        const sy = VIEW_HEIGHT * (0.2 + this.shootRng() * 0.16);
        const speed = VIEW_HEIGHT * (1.05 + this.shootRng() * 0.2);
        const norm = Math.hypot(1, 0.46);
        this.allocate({
          x: sx,
          y: sy,
          z: 0,
          vx: (dir * speed) / norm,
          vy: (-speed * 0.46) / norm,
          vz: 0,
          life: 0.8,
          sizeStart: 0.6,
          sizeEnd: 0.22,
          color: [1, 0.93, 0.82],
          intensity: 0.95,
          gravity: 0.2,
          drag: 0.11,
          trailInterval: 0.0065,
          trailLife: 0.95,
          trailSize: 0.19,
          trailColor: [1, 0.82, 0.58],
          trailIntensity: 0.62,
          trailGravity: 0.2,
          trailDrag: 0.4,
        });
      }
    }

    let i = 0;
    while (i < this.events.length) {
      const event = this.events[i];
      if (event.at <= this.time + 1e-7) {
        this.events.splice(i, 1);
        event.fn();
      } else {
        i += 1;
      }
    }

    if (this.waiters.length > 0) {
      const due: typeof this.waiters = [];
      const pending: typeof this.waiters = [];
      for (const waiter of this.waiters) {
        if (waiter.at <= this.time + 1e-7) due.push(waiter);
        else pending.push(waiter);
      }
      this.waiters = pending;
      for (const waiter of due) waiter.resolve(true);
    }
  }

  private simulateRockets(dt: number): void {
    for (let i = this.rockets.length - 1; i >= 0; i -= 1) {
      const r = this.rockets[i];
      r.age += dt;
      const t = Math.min(1, r.age / r.rise);
      const inv = 1 - t;
      const x = inv * inv * r.sx + 2 * inv * t * r.cx + t * t * r.tx;
      const y = inv * inv * r.sy + 2 * inv * t * r.cy + t * t * r.ty;
      const vx = (x - r.px) / dt;
      const vy = (y - r.py) / dt;
      r.px = x;
      r.py = y;

      if (r.age >= r.rise) {
        this.rockets.splice(i, 1);
        this.explode(r);
        continue;
      }

      const rng = createRng((r.seed ^ Math.imul(Math.floor(r.age * 1000) + 1, 2654435761)) >>> 0);
      this.ember(x, y, 0, 0, 0.085, 0.8, 0.52, COLORS.warmWhite, 1.05, 0, 0);
      r.trailTimer -= dt;
      let guard = 0;
      const interval = 0.015 / this.quality.trailRateScale;
      while (r.trailTimer <= 0 && guard < 5) {
        const color = rng() < 0.55 ? COLORS.goldLight : rng() < 0.5 ? COLORS.champagne : COLORS.copper;
        this.ember(
          x + (rng() - 0.5) * 0.14,
          y - 0.1 - rng() * 0.2,
          -vx * 0.028 + (rng() - 0.5) * 1.8,
          -vy * 0.02 - 0.25 + (rng() - 0.5) * 1.5,
          0.4 + rng() * 0.72,
          0.2 + rng() * 0.14,
          0.05,
          color,
          0.72 + rng() * 0.3,
          0.95,
          1.15 + rng() * 0.7,
          rng() < 0.22 ? 20 + rng() * 12 : 0,
        );
        r.trailTimer += interval * (0.76 + rng() * 0.48);
        guard += 1;
      }
    }
  }

  private explode(r: Rocket2D): void {
    this.explosions += 1;
    const pattern = r.spec.pattern;
    const palette = r.palette;
    const seed = r.seed;
    const burstScale = (r.spec.scale ?? PATTERN_DEFAULTS[pattern].scale) * (r.spec.isFinale ? 1.05 : 1);
    const pressure = this.particles.length / this.capacity;
    let starScale = this.quality.starScale * (r.spec.isFinale ? 0.94 : 1) * (this.reducedMotion ? 0.74 : 1);
    if (pressure > 0.62) starScale *= 0.7;
    else if (pressure > 0.46) starScale *= 0.85;
    starScale = Math.max(0.38, starScale);

    const ctx: BurstContext = {
      rng: createRng((seed ^ 0x9e3779b9) >>> 0),
      sizeScale: r.sizeScale,
      starScale,
      spawn: (init) => {
        this.allocate(init);
      },
    };

    const flare = FLARE_COLORS[palette];
    this.flares.push(
      { x: r.tx, y: r.ty, color: [1, 0.97, 0.9], start: 0.6, end: 5 * burstScale, age: 0, life: 0.36, opacity: 0.85, delay: 0 },
      { x: r.tx, y: r.ty, color: flare, start: 1.2 * burstScale, end: 9.5 * burstScale, age: 0, life: 1.0, opacity: 0.48, delay: 0 },
      { x: r.tx, y: r.ty, color: flare, start: 1.4 * burstScale, end: 15 * burstScale, age: 0, life: 1.9, opacity: 0.16, delay: 0.03 },
    );
    createBurst(pattern, palette, { x: r.tx, y: r.ty, z: r.tz }, ctx);

    if (r.spec.crackle) {
      const delay = r.spec.crackleDelay ?? DEFAULT_CRACKLE_DELAY;
      this.after(delay, () => {
        emitCrackle(
          { x: r.tx, y: r.ty, z: 0 },
          1,
          palette,
          {
            rng: createRng((seed ^ 0xc0ffee) >>> 0),
            sizeScale: r.sizeScale,
            starScale: Math.max(0.42, Math.min(0.96, this.quality.starScale * (this.reducedMotion ? 0.72 : 1))),
            spawn: (init) => {
              this.allocate(init);
            },
          },
        );
      });
    }
    if (!this.reducedMotion) {
      this.shake = Math.min(1.2, this.shake + (r.spec.isFinale ? 0.68 : 0.58));
    }
  }

  private simulateParticles(dt: number): void {
    const splits: Array<{ x: number; y: number; vx: number; vy: number; speed: number; hue: number }> = [];
    let i = 0;
    while (i < this.particles.length) {
      const p = this.particles[i];
      p.age += dt;
      if (p.age >= p.life) {
        this.particles[i] = this.particles[this.particles.length - 1];
        this.particles.pop();
        continue;
      }
      if (p.splitAt >= 0 && p.age >= p.splitAt) {
        splits.push({ x: p.x, y: p.y, vx: p.vx, vy: p.vy, speed: p.splitSpeed, hue: p.splitHue });
        this.particles[i] = this.particles[this.particles.length - 1];
        this.particles.pop();
        continue;
      }
      const damp = Math.exp(-p.drag * dt);
      p.vx *= damp;
      p.vy = p.vy * damp - p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.trail) {
        p.trailTimer -= dt;
        let guard = 0;
        while (p.trailTimer <= 0 && guard < 4) {
          this.emitTrail(p);
          p.trailTimer += p.trailInterval * (0.82 + 0.36 * this.rng());
          guard += 1;
        }
      }
      i += 1;
    }

    for (const split of splits) {
      const ctx: BurstContext = {
        rng: this.splitRng,
        sizeScale: 1,
        starScale: 1,
        spawn: (init) => {
          this.allocate(init);
        },
      };
      const children = crossetteChildren(split.vx, split.vy, 0, split.speed, split.hue, ctx);
      for (const child of children) {
        this.allocate({
          x: split.x,
          y: split.y,
          z: 0,
          vx: child.vx,
          vy: child.vy,
          vz: 0,
          life: 1.0 + this.splitRng() * 0.5,
          sizeStart: 0.37,
          sizeEnd: 0.12,
          color: child.color,
          intensity: 1,
          gravity: 2.65,
          drag: 0.52,
          trailInterval: 0.03,
          trailLife: 0.62,
          trailSize: 0.16,
          trailColor: split.hue === 2 ? COLORS.roseGold : COLORS.gold,
          trailIntensity: 0.55,
          flicker: child.flicker,
        });
      }
    }
  }

  private simulateFlares(dt: number): void {
    for (let i = this.flares.length - 1; i >= 0; i -= 1) {
      const f = this.flares[i];
      f.age += dt;
      if (f.age >= f.life + f.delay) this.flares.splice(i, 1);
    }
  }

  private draw(): void {
    const ctx = this.ctx;
    const { width: w, height: h, unit } = this;
    ctx.clearRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'lighter';

    // Stars
    for (const star of this.stars) {
      const wave = 0.5 + 0.5 * Math.sin(this.ambientTime * star.speed + star.phase * 6.283);
      const alpha = star.a * (0.82 + 0.18 * wave);
      ctx.globalAlpha = alpha;
      ctx.fillStyle = star.warm ? '#ffe3bd' : '#d5e2ff';
      ctx.beginPath();
      ctx.arc(star.x, star.y, star.r * (0.9 + 0.12 * wave), 0, Math.PI * 2);
      ctx.fill();
      if (star.r > 1.25) {
        ctx.globalAlpha = alpha * 0.45;
        ctx.fillRect(star.x - star.r * 2.6, star.y - 0.35, star.r * 5.2, 0.7);
        ctx.fillRect(star.x - 0.35, star.y - star.r * 2.6, 0.7, star.r * 5.2);
      }
    }

    // Soft flashes
    for (const f of this.flares) {
      const age = f.age - f.delay;
      if (age <= 0) continue;
      const t = Math.min(1, age / f.life);
      const scale = f.start + (f.end - f.start) * (1 - Math.pow(1 - t, 3));
      const alpha = f.opacity * Math.min(1, age / 0.035) * Math.pow(1 - t, 2.5);
      const sprite = glowSprite(f.color[0], f.color[1], f.color[2]);
      const sx = w * 0.5 + f.x * unit;
      const sy = h * 0.5 - f.y * unit;
      const radius = scale * unit * 0.5;
      ctx.globalAlpha = alpha * 0.85;
      ctx.drawImage(sprite, sx - radius, sy - radius, radius * 2, radius * 2);
    }

    // Particles
    const gain = 1 - 0.25 * this.focusMix;
    for (const p of this.particles) {
      const t = Math.min(1, p.age / p.life);
      const remaining = 1 - t;
      let alpha = Math.pow(remaining, 1.38) * gain;
      if (p.flicker > 0) {
        const angle = p.age * p.flicker + p.phase * 37;
        const pulse = 0.5 + 0.5 * Math.sin(angle);
        alpha *= (0.07 + 0.93 * pulse * pulse * pulse) * (0.78 + 0.22 * Math.sin(angle * 0.371 + p.phase * 19));
      }
      if (alpha < 0.006) continue;
      const hot = Math.exp(-t * 11) * 0.92;
      const r = p.r + (1 - p.r) * hot;
      const g = p.g + (1 - p.g) * hot;
      const b = p.b + (1 - p.b) * hot;
      const size = p.sizeEnd + (p.sizeStart - p.sizeEnd) * Math.sqrt(remaining);
      const radius = Math.max(0.75, size * unit * 1.18);
      const sprite = glowSprite(r, g, b);
      const sx = w * 0.5 + p.x * unit;
      const sy = h * 0.5 - p.y * unit;
      ctx.globalAlpha = Math.min(1, alpha);
      ctx.drawImage(sprite, sx - radius, sy - radius, radius * 2, radius * 2);
    }

    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }
}
