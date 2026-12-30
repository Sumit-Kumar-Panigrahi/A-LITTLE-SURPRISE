import * as THREE from 'three';
import
  {
    COLORS,
    createBurst,
    createRng,
    crossetteChildren,
    emitCrackle,
    hashSeed,
    type BurstContext,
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
import { ParticlePool } from './ParticlePool';
import { SkyBackdrop } from './SkyBackdrop';
import { FlareLayer, SmokeLayer } from './SmokeFlares';

const FOV = 46;
const CAMERA_Z = 70;
const FOV_TAN = Math.tan(THREE.MathUtils.degToRad(FOV / 2));

interface Rocket {
  spec: FireworkSpec;
  pattern: FireworkSpec['pattern'];
  palette: PaletteName;
  startX: number;
  startY: number;
  startZ: number;
  ctrlX: number;
  ctrlY: number;
  ctrlZ: number;
  targetX: number;
  targetY: number;
  targetZ: number;
  prevX: number;
  prevY: number;
  prevZ: number;
  age: number;
  rise: number;
  trailTimer: number;
  smokeTimer: number;
  seed: number;
  sizeScale: number;
}

interface TimedEvent {
  at: number;
  fn: () => void;
}

interface Waiter {
  at: number;
  resolve: (completed: boolean) => void;
}

const PALETTE_LOOK: Record<PaletteName, { flare: string; core: string; smoke: RGB }> = {
  gold: { flare: '#ffc369', core: '#fff2d8', smoke: [0.45, 0.37, 0.27] },
  champagne: { flare: '#ffe2b5', core: '#fff7e8', smoke: [0.44, 0.4, 0.34] },
  amber: { flare: '#ffa74a', core: '#ffe5bd', smoke: [0.46, 0.34, 0.23] },
  rose: { flare: '#eaa18e', core: '#fff0df', smoke: [0.43, 0.35, 0.32] },
  silver: { flare: '#f4ead9', core: '#ffffff', smoke: [0.38, 0.4, 0.45] },
  mixed: { flare: '#ffd08a', core: '#fff3de', smoke: [0.44, 0.38, 0.32] },
};

export class ThreeShowEngine implements ShowEngine {
  readonly kind = 'webgl' as const;

  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera: THREE.PerspectiveCamera;
  private readonly pool: ParticlePool;
  private readonly smoke: SmokeLayer;
  private readonly flares: FlareLayer;
  private readonly sky: SkyBackdrop;
  private readonly quality: ShowEngineOptions['quality'];
  private readonly reducedMotion: boolean;

  private timeScale: number;
  private time = 0;
  private ambientTime = 0;
  private running = false;
  private destroyed = false;
  private rafId = 0;
  private lastFrame = 0;

  private viewWidth = 100;
  private viewHeight = 60;
  private aspect = 1.7;
  private sizeScale = 0.97;
  private xFit = 1;
  private dpr = 1;

  private rocketList: Rocket[] = [];
  private timedEvents: TimedEvent[] = [];
  private waiterList: Waiter[] = [];
  private launches = 0;
  private explosions = 0;

  private shakeEnergy = 0;
  private focusTarget = 0;
  private focusMix = 0;
  private nextShootingStar = 5;
  private readonly shootRng = createRng(0x5a0071);
  private readonly splitRng = createRng(0xc205e77e);

  constructor(options: ShowEngineOptions) {
    const { canvas, quality, reducedMotion } = options;
    this.quality = quality;
    this.reducedMotion = reducedMotion;
    this.timeScale = options.timeScale ?? 1;

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: false,
      powerPreference: 'high-performance',
      stencil: false,
    });
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.toneMapping = THREE.NoToneMapping;

    this.camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 500);
    this.camera.position.set(0, 0, CAMERA_Z);
    this.camera.lookAt(0, 0, 0);

    this.sky = new SkyBackdrop(this.scene, quality, reducedMotion);

    const initialDpr = Math.min(window.devicePixelRatio || 1, quality.maxDpr);
    this.pool = new ParticlePool(quality.capacity, quality.trailRateScale, initialDpr);
    this.smoke = new SmokeLayer(this.scene, Math.max(90, Math.round(210 * quality.smokeScale)), initialDpr);
    this.flares = new FlareLayer(this.scene, 24);
    this.scene.add(this.pool.points);
    this.scene.add(this.smoke.points);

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
    this.timedEvents = [];
    this.rocketList = [];
    this.pool.dispose();
    this.smoke.dispose();
    this.flares.dispose();
    this.sky.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }

  clear(): void {
    this.releaseWaiters(false);
    this.timedEvents = [];
    this.rocketList = [];
    this.pool.clear();
    this.smoke.clear();
    this.flares.clear();
    this.launches = 0;
    this.explosions = 0;
    this.time = 0;
    this.shakeEnergy = 0;
    this.focusTarget = 0;
    this.focusMix = 0;
    this.pool.setGain(1);
    this.camera.position.set(0, 0, CAMERA_Z);
    this.camera.lookAt(0, 0, 0);
  }

  wait(seconds: number): Promise<boolean> {
    if (this.destroyed) return Promise.resolve(false);
    const delay = Math.max(0, seconds);
    return new Promise<boolean>((resolve) => {
      this.waiterList.push({ at: this.time + delay, resolve });
    });
  }

  after(seconds: number, callback: () => void): void {
    if (this.destroyed) return;
    this.timedEvents.push({ at: this.time + Math.max(0, seconds), fn: callback });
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
      particles: this.pool.count,
      capacity: this.pool.capacity,
      time: this.time,
      quality: this.quality.tier,
    };
  }

  /** Fires a rocket immediately. It breaks after `riseTime` seconds of show time. */
  launch(spec: FireworkSpec): void {
    if (this.destroyed) return;
    this.launches += 1;
    const seed = (spec.seed ?? hashSeed(`${spec.id ?? 'shot'}-${this.launches}`)) >>> 0;
    const rng = createRng(seed);
    const pattern = spec.pattern;
    const defaults = PATTERN_DEFAULTS[pattern];
    const palette = spec.palette ?? defaults.palette;
    const baseSpecScale = spec.scale ?? defaults.scale;

    const targetX = spec.target.x * this.xFit * (this.viewWidth * 0.5);
    const targetY = spec.target.y * (this.viewHeight * 0.5);
    const targetZ = (rng() - 0.5) * 2.2;

    const launchNdcX = spec.target.x * (this.aspect < 0.8 ? 0.42 : 0.7) + (rng() - 0.5) * 0.12;
    const startX = launchNdcX * (this.viewWidth * 0.5);
    const startY = -this.viewHeight * 0.5 - 2.2;
    const startZ = targetZ + (rng() - 0.5) * 1.8;
    const dx = targetX - startX;
    const ctrlX = startX + dx * 0.52 + (rng() - 0.5) * this.viewWidth * 0.045;
    const ctrlY = startY + (targetY - startY) * 0.7;
    const ctrlZ = targetZ + (rng() - 0.5) * 2.2;

    const finaleBoost = spec.isFinale ? 1.055 : 1;
    const reduced = this.reducedMotion ? 0.86 : 1;
    const sizeScale = this.sizeScale * baseSpecScale * finaleBoost * reduced;

    this.rocketList.push({
      spec,
      pattern,
      palette,
      startX,
      startY,
      startZ,
      ctrlX,
      ctrlY,
      ctrlZ,
      targetX,
      targetY,
      targetZ,
      prevX: startX,
      prevY: startY,
      prevZ: startZ,
      age: 0,
      rise: Math.max(0.35, spec.riseTime),
      trailTimer: 0,
      smokeTimer: 0.02,
      seed,
      sizeScale,
    });
  }

  private readonly handleResize = (): void => {
    if (this.destroyed) return;
    const width = Math.max(1, window.innerWidth);
    const height = Math.max(1, window.innerHeight);
    this.dpr = Math.min(window.devicePixelRatio || 1, this.quality.maxDpr, 2.2);
    this.renderer.setPixelRatio(this.dpr);
    this.renderer.setSize(width, height, false);

    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.aspect = width / height;
    this.viewHeight = 2 * CAMERA_Z * FOV_TAN;
    this.viewWidth = this.viewHeight * this.aspect;

    // Portrait screens get slightly smaller bursts and a narrower horizontal spread so
    // shells stay inside the frame while still feeling generous.
    this.sizeScale = THREE.MathUtils.clamp(0.7 + (this.aspect - 0.5) * 0.215, 0.7, 1.02);
    this.xFit = Math.min(1, Math.max(0.56, 0.56 + (this.aspect - 0.5) * 0.4));

    const projectionScale = (height * this.dpr) / (2 * FOV_TAN);
    this.pool.setProjection(projectionScale, this.dpr);
    this.smoke.setProjection(projectionScale, this.dpr);
    this.sky.resize(this.viewWidth, this.viewHeight, this.dpr);
  };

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

    this.pool.fillAndUpload();
    this.smoke.fillAndUpload();
    this.render();
  };

  private simulate(dt: number): void {
    this.time += dt;

    this.updateRockets(dt);
    this.pool.update(dt);
    this.processSplits();
    this.smoke.update(dt);
    this.flares.update(dt);

    // Photo focus: gently calm the sparks behind the photograph.
    const focusRate = 1 - Math.exp(-dt * 4.6);
    this.focusMix += (this.focusTarget - this.focusMix) * focusRate;
    this.pool.setGain(1 - 0.27 * this.focusMix);

    if (this.shakeEnergy > 0.0005) {
      this.shakeEnergy *= Math.exp(-dt * 4.8);
    } else {
      this.shakeEnergy = 0;
    }

    this.updateShootingStar();

    // Timed launch/crackle events. Callbacks may append new future events.
    if (this.timedEvents.length > 0) {
      let i = 0;
      while (i < this.timedEvents.length) {
        const event = this.timedEvents[i];
        if (event.at <= this.time + 1e-7) {
          this.timedEvents.splice(i, 1);
          event.fn();
        } else {
          i += 1;
        }
      }
    }

    // Scene waits.
    if (this.waiterList.length > 0) {
      const due: Waiter[] = [];
      const pending: Waiter[] = [];
      for (const waiter of this.waiterList) {
        if (waiter.at <= this.time + 1e-7) due.push(waiter);
        else pending.push(waiter);
      }
      this.waiterList = pending;
      for (const waiter of due) waiter.resolve(true);
    }
  }

  private releaseWaiters(completed: boolean): void {
    const waiters = this.waiterList;
    this.waiterList = [];
    for (const waiter of waiters) waiter.resolve(completed);
  }

  private updateRockets(dt: number): void {
    for (let i = this.rocketList.length - 1; i >= 0; i -= 1) {
      const rocket = this.rocketList[i];
      rocket.age += dt;
      const t = Math.min(1, rocket.age / rocket.rise);
      const inv = 1 - t;
      const a = inv * inv;
      const b = 2 * inv * t;
      const c = t * t;
      const x = a * rocket.startX + b * rocket.ctrlX + c * rocket.targetX;
      const y = a * rocket.startY + b * rocket.ctrlY + c * rocket.targetY;
      const z = a * rocket.startZ + b * rocket.ctrlZ + c * rocket.targetZ;
      const vx = (x - rocket.prevX) / dt;
      const vy = (y - rocket.prevY) / dt;
      const vz = (z - rocket.prevZ) / dt;
      rocket.prevX = x;
      rocket.prevY = y;
      rocket.prevZ = z;

      if (rocket.age >= rocket.rise) {
        this.rocketList.splice(i, 1);
        this.explode(rocket);
        continue;
      }

      const rng = createRng((rocket.seed ^ Math.imul(Math.floor(rocket.age * 1000) + 1, 2654435761)) >>> 0);

      // Incandescent motor flame.
      this.pool.spawnEmber(
        x + (rng() - 0.5) * 0.08,
        y,
        z,
        0,
        0,
        0,
        0.085,
        0.8,
        0.52,
        COLORS.warmWhite,
        1.05,
        0,
        0,
      );

      // Spark exhaust. Each spark is a tiny short-lived ember left behind the rocket.
      rocket.trailTimer -= dt;
      let guard = 0;
      const sparkInterval = 0.014 / this.quality.trailRateScale;
      while (rocket.trailTimer <= 0 && guard < 6) {
        const life = 0.4 + rng() * 0.72;
        const color = rng() < 0.55 ? COLORS.goldLight : rng() < 0.5 ? COLORS.champagne : COLORS.copper;
        const flicker = rng() < 0.22 ? 18 + rng() * 14 : 0;
        this.pool.spawnEmber(
          x + (rng() - 0.5) * 0.14,
          y - 0.1 - rng() * 0.2,
          z + (rng() - 0.5) * 0.25,
          -vx * 0.028 + (rng() - 0.5) * 1.8,
          -vy * 0.02 - 0.25 + (rng() - 0.5) * 1.5,
          -vz * 0.02 + (rng() - 0.5) * 0.8,
          life,
          0.2 + rng() * 0.14,
          0.05,
          color,
          0.72 + rng() * 0.3,
          0.95,
          1.15 + rng() * 0.7,
          flicker,
        );
        rocket.trailTimer += sparkInterval * (0.76 + rng() * 0.48);
        guard += 1;
      }

      // Thin lingering motor smoke.
      rocket.smokeTimer -= dt;
      if (rocket.smokeTimer <= 0) {
        rocket.smokeTimer += 0.105;
        const s = 0.42 + rng() * 0.25;
        this.smoke.emit({
          x: x + (rng() - 0.5) * 0.35,
          y: y - 0.3 + (rng() - 0.5) * 0.3,
          z: z - 0.8,
          vx: -vx * 0.012 + (rng() - 0.5) * 0.25 + 0.16,
          vy: -0.12 + (rng() - 0.5) * 0.15,
          vz: (rng() - 0.5) * 0.2,
          life: 1.9 + rng() * 1.2,
          sizeStart: s,
          sizeEnd: s * (3.4 + rng() * 1.8),
          color: [0.4, 0.38, 0.35],
          alpha: 0.032 + rng() * 0.018,
          delay: rng() * 0.06,
          drag: 0.85,
        });
      }
    }
  }

  private explode(rocket: Rocket): void {
    this.explosions += 1;
    const { spec, pattern, palette, seed } = rocket;
    const look = PALETTE_LOOK[palette];
    const origin = { x: rocket.targetX, y: rocket.targetY, z: rocket.targetZ };
    const pressure = this.pool.count / this.pool.capacity;
    let starScale = this.quality.starScale * (spec.isFinale ? 0.94 : 1) * (this.reducedMotion ? 0.74 : 1);
    if (pressure > 0.62) starScale *= 0.7;
    else if (pressure > 0.46) starScale *= 0.85;
    starScale = Math.max(0.38, starScale);

    const rng = createRng((seed ^ 0x9e3779b9) >>> 0);
    const ctx: BurstContext = {
      rng,
      sizeScale: rocket.sizeScale,
      starScale,
      spawn: (init) => this.pool.spawn(init),
    };

    const burstScale = (spec.scale ?? PATTERN_DEFAULTS[pattern].scale) * (spec.isFinale ? 1.05 : 1);

    // 1. Optical bloom: a fast white-hot core, a warm flash, and a slow ambient wash.
    this.flares.trigger({
      x: origin.x,
      y: origin.y,
      z: origin.z + 2.4,
      color: look.core,
      startScale: 0.5,
      endScale: 4.4 * burstScale,
      life: 0.34,
      opacity: 0.88,
      ease: 2.5,
    });
    this.flares.trigger({
      x: origin.x,
      y: origin.y,
      z: origin.z + 1.6,
      color: look.flare,
      startScale: 1.1 * burstScale,
      endScale: 8.8 * burstScale,
      life: 0.95,
      opacity: 0.56,
      ease: 2.9,
    });
    this.flares.trigger({
      x: origin.x,
      y: origin.y,
      z: origin.z + 0.6,
      color: look.flare,
      startScale: 1.2 * burstScale,
      endScale: 15 * burstScale,
      life: 1.85,
      opacity: 0.18,
      ease: 2.3,
      delay: 0.03,
    });

    // 2. Smoke: soft, warm puffs that drift and slowly thin out behind the sparks.
    const puffCount = Math.max(3, Math.round((spec.isFinale ? 8 : 9) * this.quality.smokeScale));
    for (let i = 0; i < puffCount; i += 1) {
      const angle = rng() * Math.PI * 2;
      const radius = rng() * 2.6 * burstScale;
      const startSize = (1.8 + rng() * 1.5) * burstScale;
      this.smoke.emit({
        x: origin.x + Math.cos(angle) * radius * 0.5,
        y: origin.y + Math.sin(angle) * radius * 0.5,
        z: origin.z - 1.6 - rng() * 2.6,
        vx: Math.cos(angle) * (0.3 + rng() * 0.95) + 0.34,
        vy: Math.sin(angle) * (0.18 + rng() * 0.5) + 0.2,
        vz: (rng() - 0.5) * 0.3,
        life: 3.8 + rng() * 2.8,
        sizeStart: startSize,
        sizeEnd: startSize * (3.8 + rng() * 2.0),
        color: look.smoke,
        alpha: 0.05 + rng() * 0.045,
        delay: rng() * 0.22,
        drag: 1.05 + rng() * 0.35,
      });
    }

    // 3. The shell itself.
    createBurst(pattern, palette, origin, ctx);

    // 4. Optional late crackle cluster.
    if (spec.crackle) {
      const crackleDelay = spec.crackleDelay ?? DEFAULT_CRACKLE_DELAY;
      const crackleSeed = (seed ^ 0xc0ffee) >>> 0;
      this.after(crackleDelay, () => {
        const crackleStarScale = Math.max(0.42, Math.min(0.96, this.quality.starScale * (this.reducedMotion ? 0.72 : 1)));
        emitCrackle(
          origin,
          1,
          palette,
          {
            rng: createRng(crackleSeed),
            sizeScale: rocket.sizeScale,
            starScale: crackleStarScale,
            spawn: (init) => this.pool.spawn(init),
          },
        );
      });
    }

    // 5. A hint of camera shake, only for the biggest shells and never in reduced motion.
    if (!this.reducedMotion) {
      const strength =
        pattern === 'dahlia' || pattern === 'palm' || pattern === 'chrysanthemum'
          ? 0.62
          : pattern === 'willow'
            ? 0.4
            : 0.48;
      const gain = spec.isFinale ? 1.12 : 1;
      this.shakeEnergy = Math.min(1.15, this.shakeEnergy + strength * gain);
    }
  }

  private processSplits(): void {
    const splits = this.pool.splitRequests;
    if (splits.length === 0) return;
    const ctx: BurstContext = {
      rng: this.splitRng,
      sizeScale: 1,
      starScale: 1,
      spawn: (init) => this.pool.spawn(init),
    };
    for (const split of splits) {
      const children = crossetteChildren(split.vx, split.vy, split.vz, split.speed, split.hue, ctx);
      for (const child of children) {
        this.pool.spawn({
          x: split.x + (this.splitRng() - 0.5) * 0.3,
          y: split.y + (this.splitRng() - 0.5) * 0.3,
          z: split.z + (this.splitRng() - 0.5) * 0.5,
          vx: child.vx,
          vy: child.vy,
          vz: child.vz,
          life: 0.95 + this.splitRng() * 0.52,
          sizeStart: 0.37 + this.splitRng() * 0.05,
          sizeEnd: 0.12,
          color: child.color,
          intensity: 1.0,
          gravity: 2.65,
          drag: 0.5 + this.splitRng() * 0.06,
          trailInterval: 0.03 * (0.85 + this.splitRng() * 0.3),
          trailLife: 0.56 + this.splitRng() * 0.24,
          trailSize: 0.16,
          trailColor: split.hue === 2 ? COLORS.roseGold : COLORS.gold,
          trailIntensity: 0.55,
          flicker: child.flicker,
        });
      }
    }
  }

  private updateShootingStar(): void {
    if (!this.quality.shootingStars || this.reducedMotion) return;
    if (this.ambientTime < this.nextShootingStar) return;
    // Keep photographs undisturbed; wait for a quiet beat.
    if (this.focusTarget > 0.2) {
      this.nextShootingStar = this.ambientTime + 1.5;
      return;
    }
    this.nextShootingStar = this.ambientTime + 6 + this.shootRng() * 6;

    const goingRight = this.shootRng() < 0.5;
    const dir = goingRight ? 1 : -1;
    const startX = (goingRight ? -1 : 1) * this.viewWidth * (0.28 + this.shootRng() * 0.14);
    const startY = this.viewHeight * (0.19 + this.shootRng() * 0.2);
    const speed = this.viewHeight * (1.05 + this.shootRng() * 0.25);
    const slope = 0.42 + this.shootRng() * 0.12;
    const norm = Math.hypot(1, slope);
    this.pool.spawn({
      x: startX,
      y: startY,
      z: -9,
      vx: (dir * speed) / norm,
      vy: (-speed * slope) / norm,
      vz: 0,
      life: 0.7 + this.shootRng() * 0.18,
      sizeStart: 0.6,
      sizeEnd: 0.22,
      color: [1.0, 0.93, 0.82],
      intensity: 0.95,
      gravity: 0.2,
      drag: 0.11,
      trailInterval: 0.0065,
      trailLife: 0.95,
      trailSize: 0.19,
      trailColor: [1.0, 0.82, 0.58],
      trailIntensity: 0.62,
      trailGravity: 0.2,
      trailDrag: 0.4,
    });
  }

  private render(): void {
    if (this.shakeEnergy > 0.001 && !this.reducedMotion) {
      const s = this.shakeEnergy;
      const t = this.ambientTime;
      this.camera.position.set(
        (Math.sin(t * 79.1) * 0.62 + Math.sin(t * 43.7 + 1.4) * 0.38) * 0.23 * s,
        (Math.sin(t * 61.3 + 0.7) * 0.7 + Math.sin(t * 97.9) * 0.3) * 0.16 * s,
        CAMERA_Z,
      );
      this.camera.lookAt(0, 0, 0);
    } else {
      this.camera.position.set(0, 0, CAMERA_Z);
      this.camera.lookAt(0, 0, 0);
    }
    this.sky.update(this.ambientTime);
    this.renderer.render(this.scene, this.camera);
  }
}

export type { RGB };
