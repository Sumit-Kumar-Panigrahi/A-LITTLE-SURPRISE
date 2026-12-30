import * as THREE from 'three';
import type { RGB } from '../bursts';
import { createGlowTexture } from './SkyBackdrop';

export interface FlareInit {
  x: number;
  y: number;
  z: number;
  color: string;
  startScale: number;
  endScale: number;
  life: number;
  opacity: number;
  delay?: number;
  ease?: number;
}

/** Pooled additive glows that sell the flash and the warm light spilling into the sky. */
export class FlareLayer {
  private readonly sprites: THREE.Sprite[] = [];
  private readonly materials: THREE.SpriteMaterial[] = [];
  private readonly ages: number[] = [];
  private readonly lives: number[] = [];
  private readonly delays: number[] = [];
  private readonly startScales: number[] = [];
  private readonly endScales: number[] = [];
  private readonly opacities: number[] = [];
  private readonly eases: number[] = [];
  private readonly texture: THREE.CanvasTexture;
  private readonly group = new THREE.Group();

  constructor(scene: THREE.Scene, private readonly poolSize = 18) {
    this.texture = createGlowTexture(128);
    for (let i = 0; i < poolSize; i += 1) {
      const material = new THREE.SpriteMaterial({
        map: this.texture,
        color: 0xffffff,
        transparent: true,
        opacity: 0,
        blending: THREE.CustomBlending,
        blendEquation: THREE.AddEquation,
        blendSrc: THREE.SrcAlphaFactor,
        blendDst: THREE.OneFactor,
        blendEquationAlpha: THREE.AddEquation,
        blendSrcAlpha: THREE.ZeroFactor,
        blendDstAlpha: THREE.OneFactor,
        depthTest: false,
        depthWrite: false,
        toneMapped: false,
      });
      const sprite = new THREE.Sprite(material);
      sprite.visible = false;
      sprite.renderOrder = 2;
      this.materials.push(material);
      this.sprites.push(sprite);
      this.ages.push(0);
      this.lives.push(0);
      this.delays.push(0);
      this.startScales.push(1);
      this.endScales.push(1);
      this.opacities.push(0);
      this.eases.push(2.4);
      this.group.add(sprite);
    }
    scene.add(this.group);
  }

  trigger(init: FlareInit): void {
    let slot = -1;
    let oldest = -Infinity;
    for (let i = 0; i < this.poolSize; i += 1) {
      if (this.lives[i] <= 0 || this.ages[i] > this.lives[i] + this.delays[i]) {
        slot = i;
        break;
      }
      const progress = (this.ages[i] - this.delays[i]) / Math.max(0.001, this.lives[i]);
      if (progress > oldest) {
        oldest = progress;
        slot = i;
      }
    }
    if (slot < 0) return;
    const sprite = this.sprites[slot];
    const material = this.materials[slot];
    material.color.set(init.color);
    material.opacity = 0;
    sprite.position.set(init.x, init.y, init.z);
    sprite.scale.setScalar(init.startScale);
    sprite.visible = false;
    this.ages[slot] = 0;
    this.lives[slot] = init.life;
    this.delays[slot] = init.delay ?? 0;
    this.startScales[slot] = init.startScale;
    this.endScales[slot] = init.endScale;
    this.opacities[slot] = init.opacity;
    this.eases[slot] = init.ease ?? 2.4;
  }

  update(dt: number): void {
    for (let i = 0; i < this.poolSize; i += 1) {
      const life = this.lives[i];
      if (life <= 0) continue;
      this.ages[i] += dt;
      const age = this.ages[i] - this.delays[i];
      const sprite = this.sprites[i];
      const material = this.materials[i];
      if (age < 0) {
        sprite.visible = false;
        continue;
      }
      const t = age / life;
      if (t >= 1) {
        this.lives[i] = 0;
        sprite.visible = false;
        material.opacity = 0;
        continue;
      }
      const ease = this.eases[i];
      const expand = 1 - Math.pow(1 - t, 3);
      const scale = this.startScales[i] + (this.endScales[i] - this.startScales[i]) * expand;
      const fadeIn = Math.min(1, age / 0.035);
      const fade = Math.pow(1 - t, ease);
      sprite.visible = true;
      sprite.scale.setScalar(scale);
      material.opacity = this.opacities[i] * fadeIn * fade;
    }
  }

  clear(): void {
    for (let i = 0; i < this.poolSize; i += 1) {
      this.lives[i] = 0;
      this.ages[i] = 0;
      this.materials[i].opacity = 0;
      this.sprites[i].visible = false;
    }
  }

  dispose(): void {
    this.group.removeFromParent();
    for (const material of this.materials) material.dispose();
    this.texture.dispose();
  }
}

export interface SmokePuff {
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
  alpha: number;
  delay?: number;
  drag?: number;
}

const SMOKE_VERTEX = /* glsl */ `
  attribute vec3 aColor;
  attribute float aSize;
  attribute float aAlpha;
  attribute float aSeed;

  uniform float uProjectionScale;
  uniform float uMaxPointSize;

  varying vec3 vColor;
  varying float vAlpha;
  varying float vSeed;

  void main() {
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    float projected = aSize * uProjectionScale / max(1.0, -mvPosition.z);
    gl_PointSize = clamp(projected, 2.0, uMaxPointSize);
    vColor = aColor;
    vAlpha = aAlpha;
    vSeed = aSeed;
  }
`;

const SMOKE_FRAGMENT = /* glsl */ `
  precision highp float;

  varying vec3 vColor;
  varying float vAlpha;
  varying float vSeed;

  void main() {
    vec2 uv = gl_PointCoord - 0.5;
    float d = length(uv) * 2.0;
    if (d > 1.0) discard;

    float falloff = pow(smoothstep(1.0, 0.0, d), 1.85);
    float angle = atan(uv.y, uv.x);
    float lobes = 0.74 + 0.26 * sin(angle * 3.0 + vSeed * 6.283)
                           * sin(angle * 5.0 - vSeed * 9.0 + d * 4.2);
    float alpha = falloff * (0.72 + 0.28 * lobes) * vAlpha;
    gl_FragColor = vec4(vColor, clamp(alpha, 0.0, 1.0));
  }
`;

/** Slow, low-opacity smoke puffs rendered with ordinary alpha blending. */
export class SmokeLayer {
  readonly capacity: number;
  private count = 0;
  private readonly geometry: THREE.BufferGeometry;
  private readonly material: THREE.ShaderMaterial;
  readonly points: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;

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
  private readonly alphaMax: Float32Array;
  private readonly drag: Float32Array;
  private readonly seed: Float32Array;

  private readonly positionBuffer: Float32Array;
  private readonly colorBuffer: Float32Array;
  private readonly sizeBuffer: Float32Array;
  private readonly alphaBuffer: Float32Array;
  private readonly seedBuffer: Float32Array;

  constructor(scene: THREE.Scene, capacity: number, pixelRatio: number) {
    this.capacity = capacity;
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
    this.alphaMax = f();
    this.drag = f();
    this.seed = f();

    this.positionBuffer = new Float32Array(capacity * 3);
    this.colorBuffer = new Float32Array(capacity * 3);
    this.sizeBuffer = new Float32Array(capacity);
    this.alphaBuffer = new Float32Array(capacity);
    this.seedBuffer = new Float32Array(capacity);

    this.geometry = new THREE.BufferGeometry();
    const pos = new THREE.BufferAttribute(this.positionBuffer, 3).setUsage(THREE.DynamicDrawUsage);
    const col = new THREE.BufferAttribute(this.colorBuffer, 3).setUsage(THREE.DynamicDrawUsage);
    const siz = new THREE.BufferAttribute(this.sizeBuffer, 1).setUsage(THREE.DynamicDrawUsage);
    const alp = new THREE.BufferAttribute(this.alphaBuffer, 1).setUsage(THREE.DynamicDrawUsage);
    const sed = new THREE.BufferAttribute(this.seedBuffer, 1).setUsage(THREE.DynamicDrawUsage);
    this.geometry.setAttribute('position', pos);
    this.geometry.setAttribute('aColor', col);
    this.geometry.setAttribute('aSize', siz);
    this.geometry.setAttribute('aAlpha', alp);
    this.geometry.setAttribute('aSeed', sed);
    this.geometry.setDrawRange(0, 0);

    this.material = new THREE.ShaderMaterial({
      vertexShader: SMOKE_VERTEX,
      fragmentShader: SMOKE_FRAGMENT,
      uniforms: {
        uProjectionScale: { value: 1000 },
        uMaxPointSize: { value: 420 * pixelRatio },
      },
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: THREE.NormalBlending,
      toneMapped: false,
    });

    this.points = new THREE.Points(this.geometry, this.material);
    this.points.frustumCulled = false;
    this.points.renderOrder = 1;
    scene.add(this.points);
  }

  setProjection(projectionScale: number, pixelRatio: number): void {
    this.material.uniforms.uProjectionScale.value = projectionScale;
    this.material.uniforms.uMaxPointSize.value = 420 * pixelRatio;
  }

  emit(puff: SmokePuff): void {
    let i: number;
    if (this.count < this.capacity) {
      i = this.count;
      this.count += 1;
    } else {
      i = Math.floor(Math.random() * this.capacity);
    }
    this.px[i] = puff.x;
    this.py[i] = puff.y;
    this.pz[i] = puff.z;
    this.vx[i] = puff.vx;
    this.vy[i] = puff.vy;
    this.vz[i] = puff.vz;
    this.age[i] = -(puff.delay ?? 0);
    this.life[i] = puff.life;
    this.sizeStart[i] = puff.sizeStart;
    this.sizeEnd[i] = puff.sizeEnd;
    this.baseR[i] = puff.color[0];
    this.baseG[i] = puff.color[1];
    this.baseB[i] = puff.color[2];
    this.alphaMax[i] = puff.alpha;
    this.drag[i] = puff.drag ?? 1.2;
    this.seed[i] = Math.random();
  }

  update(dt: number): void {
    let i = 0;
    while (i < this.count) {
      this.age[i] += dt;
      if (this.age[i] >= this.life[i]) {
        const last = this.count - 1;
        if (i !== last) {
          this.px[i] = this.px[last];
          this.py[i] = this.py[last];
          this.pz[i] = this.pz[last];
          this.vx[i] = this.vx[last];
          this.vy[i] = this.vy[last];
          this.vz[i] = this.vz[last];
          this.age[i] = this.age[last];
          this.life[i] = this.life[last];
          this.sizeStart[i] = this.sizeStart[last];
          this.sizeEnd[i] = this.sizeEnd[last];
          this.baseR[i] = this.baseR[last];
          this.baseG[i] = this.baseG[last];
          this.baseB[i] = this.baseB[last];
          this.alphaMax[i] = this.alphaMax[last];
          this.drag[i] = this.drag[last];
          this.seed[i] = this.seed[last];
        }
        this.count = last;
        continue;
      }
      if (this.age[i] >= 0) {
        const damp = Math.exp(-this.drag[i] * dt);
        this.vx[i] = this.vx[i] * damp + Math.sin(this.age[i] * 0.45 + this.seed[i] * 9) * 0.035 * dt;
        this.vy[i] = this.vy[i] * damp + 0.035 * dt;
        this.vz[i] *= damp;
        this.px[i] += this.vx[i] * dt;
        this.py[i] += this.vy[i] * dt;
        this.pz[i] += this.vz[i] * dt;
      }
      i += 1;
    }
  }

  fillAndUpload(): void {
    for (let i = 0; i < this.count; i += 1) {
      const age = this.age[i];
      const life = this.life[i];
      const t = Math.max(0, Math.min(1, age / life));
      const fadeIn = age <= 0 ? 0 : Math.min(1, age / 0.55);
      const alpha = this.alphaMax[i] * fadeIn * Math.pow(1 - t, 1.65);
      const size = this.sizeStart[i] + (this.sizeEnd[i] - this.sizeStart[i]) * Math.pow(t, 0.55);
      const p = i * 3;
      this.positionBuffer[p] = this.px[i];
      this.positionBuffer[p + 1] = this.py[i];
      this.positionBuffer[p + 2] = this.pz[i];
      this.colorBuffer[p] = this.baseR[i];
      this.colorBuffer[p + 1] = this.baseG[i];
      this.colorBuffer[p + 2] = this.baseB[i];
      this.sizeBuffer[i] = size;
      this.alphaBuffer[i] = alpha;
      this.seedBuffer[i] = this.seed[i];
    }

    const pos = this.geometry.getAttribute('position') as THREE.BufferAttribute;
    const col = this.geometry.getAttribute('aColor') as THREE.BufferAttribute;
    const siz = this.geometry.getAttribute('aSize') as THREE.BufferAttribute;
    const alp = this.geometry.getAttribute('aAlpha') as THREE.BufferAttribute;
    const sed = this.geometry.getAttribute('aSeed') as THREE.BufferAttribute;
    for (const attribute of [pos, col, siz, alp, sed]) attribute.clearUpdateRanges();
    if (this.count > 0) {
      pos.addUpdateRange(0, this.count * 3);
      col.addUpdateRange(0, this.count * 3);
      siz.addUpdateRange(0, this.count);
      alp.addUpdateRange(0, this.count);
      sed.addUpdateRange(0, this.count);
    }
    pos.needsUpdate = true;
    col.needsUpdate = true;
    siz.needsUpdate = true;
    alp.needsUpdate = true;
    sed.needsUpdate = true;
    this.geometry.setDrawRange(0, this.count);
  }

  clear(): void {
    this.count = 0;
    this.geometry.setDrawRange(0, 0);
  }

  dispose(): void {
    this.points.removeFromParent();
    this.geometry.dispose();
    this.material.dispose();
  }
}
