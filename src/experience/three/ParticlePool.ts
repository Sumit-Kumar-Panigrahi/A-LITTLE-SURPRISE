import * as THREE from 'three';
import
  {
    createRng,
    type ParticleInit,
  } from '../bursts';

const FLAG_TRAIL = 1;
const FLAG_FLICKER = 2;
const FLAG_SPLIT = 4;
/** Short-lived spark left behind by a trailing star (not a star that emits trails). */
const FLAG_TRAILSPARK = 8;

export interface SplitRequest {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  speed: number;
  hue: number;
}

const PARTICLE_VERTEX = /* glsl */ `
  attribute vec3 aColor;
  attribute float aSize;
  attribute float aAlpha;

  uniform float uProjectionScale;
  uniform float uMaxPointSize;

  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    float projected = aSize * uProjectionScale / max(1.0, -mvPosition.z);
    gl_PointSize = clamp(projected, 1.0, uMaxPointSize);
    vColor = aColor;
    vAlpha = aAlpha;
  }
`;

const PARTICLE_FRAGMENT = /* glsl */ `
  precision highp float;

  uniform float uGain;

  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    vec2 uv = gl_PointCoord - 0.5;
    float d = length(uv) * 2.0;
    if (d > 1.0) discard;

    float edge = smoothstep(1.0, 0.58, d);
    float core = exp(-d * d * 9.5);
    float halo = exp(-d * d * 2.5) * 0.44;
    float glow = (core + halo) * edge;

    vec3 color = vColor * glow * vAlpha * uGain;
    gl_FragColor = vec4(color, 0.0);
  }
`;

/**
 * A dense, swap-remove particle pool. All state lives in typed arrays; only the live
 * prefix is uploaded to the GPU each frame.
 */
export class ParticlePool {
  readonly capacity: number;
  count = 0;
  readonly points: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;
  readonly splitRequests: SplitRequest[] = [];

  private readonly geometry: THREE.BufferGeometry;
  private readonly material: THREE.ShaderMaterial;
  private readonly trailRate: number;
  private readonly rng = createRng(0x51f15e);
  private overflow = 0;
  private readonly drawRng = createRng(0xa11ce);

  private readonly px: Float32Array;
  private readonly py: Float32Array;
  private readonly pz: Float32Array;
  private readonly vx: Float32Array;
  private readonly vy: Float32Array;
  private readonly vz: Float32Array;
  private readonly age: Float32Array;
  private readonly life: Float32Array;
  private readonly sizeStart: Float32Array;
  private readonly sizeEnd: Float32Array;
  private readonly baseR: Float32Array;
  private readonly baseG: Float32Array;
  private readonly baseB: Float32Array;
  private readonly gravity: Float32Array;
  private readonly drag: Float32Array;
  private readonly trailInterval: Float32Array;
  private readonly trailTimer: Float32Array;
  private readonly trailLife: Float32Array;
  private readonly trailSize: Float32Array;
  private readonly trailR: Float32Array;
  private readonly trailG: Float32Array;
  private readonly trailB: Float32Array;
  private readonly trailGravity: Float32Array;
  private readonly trailDrag: Float32Array;
  private readonly trailIntensity: Float32Array;
  private readonly flicker: Float32Array;
  private readonly phase: Float32Array;
  private readonly splitAt: Float32Array;
  private readonly splitSpeed: Float32Array;
  private readonly flags: Uint8Array;
  private readonly splitHue: Uint8Array;

  private readonly positionBuffer: Float32Array;
  private readonly colorBuffer: Float32Array;
  private readonly sizeBuffer: Float32Array;
  private readonly alphaBuffer: Float32Array;

  constructor(capacity: number, trailRateScale: number, pixelRatio: number) {
    this.capacity = capacity;
    this.trailRate = trailRateScale;

    const f = () => new Float32Array(capacity);
    this.px = f();
    this.py = f();
    this.pz = f();
    this.vx = f();
    this.vy = f();
    this.vz = f();
    this.age = f();
    this.life = f();
    this.sizeStart = f();
    this.sizeEnd = f();
    this.baseR = f();
    this.baseG = f();
    this.baseB = f();
    this.gravity = f();
    this.drag = f();
    this.trailInterval = f();
    this.trailTimer = f();
    this.trailLife = f();
    this.trailSize = f();
    this.trailR = f();
    this.trailG = f();
    this.trailB = f();
    this.trailGravity = f();
    this.trailDrag = f();
    this.trailIntensity = f();
    this.flicker = f();
    this.phase = f();
    this.splitAt = f();
    this.splitSpeed = f();
    this.flags = new Uint8Array(capacity);
    this.splitHue = new Uint8Array(capacity);

    this.positionBuffer = new Float32Array(capacity * 3);
    this.colorBuffer = new Float32Array(capacity * 3);
    this.sizeBuffer = new Float32Array(capacity);
    this.alphaBuffer = new Float32Array(capacity);

    this.geometry = new THREE.BufferGeometry();
    const positionAttribute = new THREE.BufferAttribute(this.positionBuffer, 3);
    const colorAttribute = new THREE.BufferAttribute(this.colorBuffer, 3);
    const sizeAttribute = new THREE.BufferAttribute(this.sizeBuffer, 1);
    const alphaAttribute = new THREE.BufferAttribute(this.alphaBuffer, 1);
    positionAttribute.setUsage(THREE.DynamicDrawUsage);
    colorAttribute.setUsage(THREE.DynamicDrawUsage);
    sizeAttribute.setUsage(THREE.DynamicDrawUsage);
    alphaAttribute.setUsage(THREE.DynamicDrawUsage);
    this.geometry.setAttribute('position', positionAttribute);
    this.geometry.setAttribute('aColor', colorAttribute);
    this.geometry.setAttribute('aSize', sizeAttribute);
    this.geometry.setAttribute('aAlpha', alphaAttribute);
    this.geometry.setDrawRange(0, 0);

    this.material = new THREE.ShaderMaterial({
      vertexShader: PARTICLE_VERTEX,
      fragmentShader: PARTICLE_FRAGMENT,
      uniforms: {
        uProjectionScale: { value: 1000 },
        uMaxPointSize: { value: 96 * pixelRatio },
        uGain: { value: 1 },
      },
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendEquation: THREE.AddEquation,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneFactor,
      blendEquationAlpha: THREE.AddEquation,
      blendSrcAlpha: THREE.ZeroFactor,
      blendDstAlpha: THREE.OneFactor,
      toneMapped: false,
    });

    this.points = new THREE.Points(this.geometry, this.material);
    this.points.frustumCulled = false;
    this.points.renderOrder = 3;
  }

  setProjection(projectionScale: number, pixelRatio: number): void {
    this.material.uniforms.uProjectionScale.value = projectionScale;
    this.material.uniforms.uMaxPointSize.value = 96 * pixelRatio;
  }

  setGain(gain: number): void {
    this.material.uniforms.uGain.value = gain;
  }

  private allocate(): number {
    if (this.count < this.capacity) {
      const index = this.count;
      this.count += 1;
      return index;
    }
    // Budget exhausted: replace active slots in a rolling fashion. This only happens
    // during the densest finale volleys on low-end devices.
    const index = this.overflow % this.capacity;
    this.overflow += 1;
    return index;
  }

  spawn(init: ParticleInit): void {
    const i = this.allocate();
    this.px[i] = init.x;
    this.py[i] = init.y;
    this.pz[i] = init.z;
    this.vx[i] = init.vx;
    this.vy[i] = init.vy;
    this.vz[i] = init.vz;
    this.age[i] = 0;
    this.life[i] = init.life;
    this.sizeStart[i] = init.sizeStart;
    this.sizeEnd[i] = init.sizeEnd;
    const intensity = init.intensity ?? 1;
    this.baseR[i] = init.color[0] * intensity;
    this.baseG[i] = init.color[1] * intensity;
    this.baseB[i] = init.color[2] * intensity;
    this.gravity[i] = init.gravity ?? 3;
    this.drag[i] = init.drag ?? 0.6;

    const interval = init.trailInterval ?? 0;
    if (interval > 0) {
      const adjusted = interval / this.trailRate;
      this.flags[i] = FLAG_TRAIL;
      this.trailInterval[i] = adjusted;
      this.trailTimer[i] = adjusted * (0.3 + 0.65 * this.rng());
      this.trailLife[i] = init.trailLife ?? 0.6;
      this.trailSize[i] = init.trailSize ?? 0.14;
      const tc = init.trailColor ?? init.color;
      const ti = init.trailIntensity ?? 0.5;
      this.trailR[i] = tc[0] * ti;
      this.trailG[i] = tc[1] * ti;
      this.trailB[i] = tc[2] * ti;
      this.trailGravity[i] = init.trailGravity ?? 1.05;
      this.trailDrag[i] = init.trailDrag ?? 0.85;
    } else {
      this.flags[i] = 0;
      this.trailInterval[i] = 0;
      this.trailTimer[i] = 0;
    }

    if ((init.flicker ?? 0) > 0) {
      this.flags[i] |= FLAG_FLICKER;
      this.flicker[i] = init.flicker ?? 0;
      this.phase[i] = this.rng();
    } else {
      this.flicker[i] = 0;
      this.phase[i] = 0;
    }

    if (init.splitAt !== undefined) {
      this.flags[i] |= FLAG_SPLIT;
      this.splitAt[i] = init.splitAt;
      this.splitSpeed[i] = init.splitSpeed ?? 7;
      this.splitHue[i] = init.splitHue ?? 0;
    } else {
      this.splitAt[i] = 0;
      this.splitSpeed[i] = 0;
      this.splitHue[i] = 0;
    }
  }

  /** Cheap direct spawn for rocket sparks and other non-trailing embers. */
  spawnEmber(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    life: number,
    sizeStart: number,
    sizeEnd: number,
    color: readonly [number, number, number],
    intensity: number,
    gravity: number,
    drag: number,
    flicker = 0,
  ): void {
    const i = this.allocate();
    this.px[i] = x;
    this.py[i] = y;
    this.pz[i] = z;
    this.vx[i] = vx;
    this.vy[i] = vy;
    this.vz[i] = vz;
    this.age[i] = 0;
    this.life[i] = life;
    this.sizeStart[i] = sizeStart;
    this.sizeEnd[i] = sizeEnd;
    this.baseR[i] = color[0] * intensity;
    this.baseG[i] = color[1] * intensity;
    this.baseB[i] = color[2] * intensity;
    this.gravity[i] = gravity;
    this.drag[i] = drag;
    this.flags[i] = flicker > 0 ? FLAG_FLICKER : 0;
    this.trailInterval[i] = 0;
    this.trailTimer[i] = 0;
    this.splitAt[i] = 0;
    this.flicker[i] = flicker;
    this.phase[i] = this.rng();
  }

  private emitTrail(source: number): void {
    const i = this.allocate();
    const rng = this.rng;
    const life = this.trailLife[source] * (0.62 + rng() * 0.5);
    this.px[i] = this.px[source] + (rng() - 0.5) * 0.14;
    this.py[i] = this.py[source] + (rng() - 0.5) * 0.14;
    this.pz[i] = this.pz[source] + (rng() - 0.5) * 0.3;
    this.vx[i] = this.vx[source] * 0.11 + (rng() - 0.5) * 0.7;
    this.vy[i] = this.vy[source] * 0.11 + (rng() - 0.5) * 0.7 - 0.08;
    this.vz[i] = this.vz[source] * 0.11 + (rng() - 0.5) * 0.5;
    this.age[i] = 0;
    this.life[i] = life;
    this.sizeStart[i] = this.trailSize[source] * (0.72 + rng() * 0.42);
    this.sizeEnd[i] = this.sizeStart[i] * 0.42;
    const dim = 0.78 + rng() * 0.32;
    this.baseR[i] = this.trailR[source] * dim;
    this.baseG[i] = this.trailG[source] * dim;
    this.baseB[i] = this.trailB[source] * dim;
    this.gravity[i] = this.trailGravity[source] * (0.65 + rng() * 0.5);
    this.drag[i] = this.trailDrag[source] * (0.78 + rng() * 0.5);
    this.flags[i] = FLAG_TRAILSPARK;
    this.trailInterval[i] = 0;
    this.trailTimer[i] = 0;
    this.flicker[i] = 0;
    this.phase[i] = 0;
    this.splitAt[i] = 0;
  }

  private copySlot(from: number, to: number): void {
    this.px[to] = this.px[from];
    this.py[to] = this.py[from];
    this.pz[to] = this.pz[from];
    this.vx[to] = this.vx[from];
    this.vy[to] = this.vy[from];
    this.vz[to] = this.vz[from];
    this.age[to] = this.age[from];
    this.life[to] = this.life[from];
    this.sizeStart[to] = this.sizeStart[from];
    this.sizeEnd[to] = this.sizeEnd[from];
    this.baseR[to] = this.baseR[from];
    this.baseG[to] = this.baseG[from];
    this.baseB[to] = this.baseB[from];
    this.gravity[to] = this.gravity[from];
    this.drag[to] = this.drag[from];
    this.trailInterval[to] = this.trailInterval[from];
    this.trailTimer[to] = this.trailTimer[from];
    this.trailLife[to] = this.trailLife[from];
    this.trailSize[to] = this.trailSize[from];
    this.trailR[to] = this.trailR[from];
    this.trailG[to] = this.trailG[from];
    this.trailB[to] = this.trailB[from];
    this.trailGravity[to] = this.trailGravity[from];
    this.trailDrag[to] = this.trailDrag[from];
    this.trailIntensity[to] = this.trailIntensity[from];
    this.flicker[to] = this.flicker[from];
    this.phase[to] = this.phase[from];
    this.splitAt[to] = this.splitAt[from];
    this.splitSpeed[to] = this.splitSpeed[from];
    this.flags[to] = this.flags[from];
    this.splitHue[to] = this.splitHue[from];
  }

  private removeAt(index: number): void {
    const last = this.count - 1;
    if (index !== last) {
      this.copySlot(last, index);
    }
    this.count = last;
  }

  update(dt: number): void {
    this.splitRequests.length = 0;
    let i = 0;
    while (i < this.count) {
      const nextAge = this.age[i] + dt;
      if (nextAge >= this.life[i]) {
        this.removeAt(i);
        continue;
      }
      this.age[i] = nextAge;

      const flags = this.flags[i];
      if ((flags & FLAG_SPLIT) !== 0 && nextAge >= this.splitAt[i]) {
        this.splitRequests.push({
          x: this.px[i],
          y: this.py[i],
          z: this.pz[i],
          vx: this.vx[i],
          vy: this.vy[i],
          vz: this.vz[i],
          speed: this.splitSpeed[i],
          hue: this.splitHue[i],
        });
        this.removeAt(i);
        continue;
      }

      const dragFactor = Math.exp(-this.drag[i] * dt);
      this.vx[i] *= dragFactor;
      this.vy[i] = this.vy[i] * dragFactor - this.gravity[i] * dt;
      this.vz[i] *= dragFactor;
      this.px[i] += this.vx[i] * dt;
      this.py[i] += this.vy[i] * dt;
      this.pz[i] += this.vz[i] * dt;

      if ((flags & FLAG_TRAIL) !== 0) {
        this.trailTimer[i] -= dt;
        let guard = 0;
        while (this.trailTimer[i] <= 0 && guard < 4) {
          const interval = this.trailInterval[i];
          if (interval <= 0) break;
          this.emitTrail(i);
          this.trailTimer[i] += interval * (0.82 + 0.36 * this.rng());
          guard += 1;
        }
      }
      i += 1;
    }
  }

  /** Upload the live particle prefix to the GPU. */
  fillAndUpload(): void {
    const { count, positionBuffer, colorBuffer, sizeBuffer, alphaBuffer } = this;
    const rng = this.drawRng;
    void rng;

    for (let i = 0; i < count; i += 1) {
      const life = this.life[i];
      const t = Math.min(1, this.age[i] / life);
      const remaining = 1 - t;

      const flags = this.flags[i];
      const isTrailSpark = (flags & FLAG_TRAILSPARK) !== 0;
      // Trail sparks fade a little quicker so each star keeps a bright head and a soft tail.
      let alpha = Math.pow(remaining, isTrailSpark ? 1.55 : 1.02);
      if ((flags & FLAG_FLICKER) !== 0) {
        const w = this.age[i] * this.flicker[i] + this.phase[i] * 37.0;
        const pulse = 0.5 + 0.5 * Math.sin(w);
        const irregular = 0.78 + 0.22 * Math.sin(w * 0.371 + this.phase[i] * 19.0);
        alpha *= (0.07 + 0.93 * pulse * pulse * pulse) * irregular;
      }

      // New stars are white-hot for a few frames, then settle into their true colour.
      const hot = Math.exp(-t * (isTrailSpark ? 8.0 : 5.5)) * 0.9;
      const r = this.baseR[i] + (1.0 - this.baseR[i]) * hot;
      const g = this.baseG[i] + (1.0 - this.baseG[i]) * hot;
      const b = this.baseB[i] + (1.0 - this.baseB[i]) * hot;

      const size = this.sizeEnd[i] + (this.sizeStart[i] - this.sizeEnd[i]) * Math.sqrt(remaining);
      const p = i * 3;
      positionBuffer[p] = this.px[i];
      positionBuffer[p + 1] = this.py[i];
      positionBuffer[p + 2] = this.pz[i];
      colorBuffer[p] = r;
      colorBuffer[p + 1] = g;
      colorBuffer[p + 2] = b;
      sizeBuffer[i] = size;
      alphaBuffer[i] = alpha;
    }

    const position = this.geometry.getAttribute('position') as THREE.BufferAttribute;
    const color = this.geometry.getAttribute('aColor') as THREE.BufferAttribute;
    const size = this.geometry.getAttribute('aSize') as THREE.BufferAttribute;
    const alpha = this.geometry.getAttribute('aAlpha') as THREE.BufferAttribute;
    position.clearUpdateRanges();
    color.clearUpdateRanges();
    size.clearUpdateRanges();
    alpha.clearUpdateRanges();
    if (count > 0) {
      position.addUpdateRange(0, count * 3);
      color.addUpdateRange(0, count * 3);
      size.addUpdateRange(0, count);
      alpha.addUpdateRange(0, count);
    }
    position.needsUpdate = true;
    color.needsUpdate = true;
    size.needsUpdate = true;
    alpha.needsUpdate = true;
    this.geometry.setDrawRange(0, count);
  }

  clear(): void {
    this.count = 0;
    this.overflow = 0;
    this.splitRequests.length = 0;
    this.geometry.setDrawRange(0, 0);
  }

  dispose(): void {
    this.geometry.dispose();
    this.material.dispose();
  }
}
