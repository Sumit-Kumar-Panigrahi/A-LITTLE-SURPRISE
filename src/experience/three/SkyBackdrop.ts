import * as THREE from 'three';
import { createRng } from '../bursts';
import type { QualitySettings } from '../types';

const STAR_VERTEX = /* glsl */ `
  attribute vec3 aColor;
  attribute float aSize;
  attribute float aSpeed;
  attribute float aPhase;
  attribute float aKind;

  uniform float uTime;
  uniform float uDpr;

  varying vec3 vColor;
  varying float vAlpha;
  varying float vKind;

  void main() {
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    gl_Position = projectionMatrix * mvPosition;

    float wave = 0.5 + 0.5 * sin(uTime * aSpeed + aPhase * 6.2831853);
    float slow = 0.5 + 0.5 * sin(uTime * aSpeed * 0.31 + aPhase * 17.0);
    float shimmer = 0.82 + 0.18 * wave * (0.72 + 0.28 * slow);

    gl_PointSize = aSize * uDpr * (0.92 + 0.12 * wave + 0.22 * aKind);
    vColor = aColor;
    vAlpha = shimmer;
    vKind = aKind;
  }
`;

const STAR_FRAGMENT = /* glsl */ `
  precision highp float;

  varying vec3 vColor;
  varying float vAlpha;
  varying float vKind;

  void main() {
    vec2 uv = gl_PointCoord - 0.5;
    float d = length(uv) * 2.0;
    if (d > 1.0) discard;

    float edge = smoothstep(1.0, 0.5, d);
    float core = exp(-d * d * 12.0);
    float halo = exp(-d * d * 2.6) * 0.26;

    float spikes = 0.0;
    if (vKind > 0.5) {
      vec2 p = uv * 2.0;
      float sx = exp(-abs(p.y) * 22.0) * exp(-abs(p.x) * 2.4);
      float sy = exp(-abs(p.x) * 22.0) * exp(-abs(p.y) * 2.4);
      vec2 q = vec2(p.x * 0.8 + p.y * 0.6, -p.x * 0.6 + p.y * 0.8);
      float sd = exp(-abs(q.y) * 24.0) * exp(-abs(q.x) * 3.4)
               + exp(-abs(q.x) * 24.0) * exp(-abs(q.y) * 3.4);
      spikes = (sx + sy + sd) * 0.32;
    }

    float intensity = (core + halo + spikes) * edge;
    gl_FragColor = vec4(vColor * intensity * vAlpha, 0.0);
  }
`;

const CLOUD_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const CLOUD_FRAGMENT = /* glsl */ `
  precision highp float;

  uniform sampler2D uNoise;
  uniform float uTime;
  uniform float uOpacity;
  varying vec2 vUv;

  void main() {
    vec2 uv = vUv;
    float n1 = texture2D(uNoise, uv * vec2(1.85, 1.0) + vec2(uTime * 0.0032, 0.0)).r;
    float n2 = texture2D(uNoise, uv * vec2(3.4, 1.75) - vec2(uTime * 0.0048, 0.031)).g;
    float n3 = texture2D(uNoise, uv * vec2(5.4, 2.7) + vec2(uTime * 0.0072, 0.067)).b;

    float blend = n1 * 0.62 + n2 * 0.26 + n3 * 0.12;
    float density = smoothstep(0.51, 0.86, blend);
    float lowSky = smoothstep(0.04, 0.94, 1.0 - uv.y);
    float alpha = density * mix(0.28, 1.0, lowSky) * (0.05 + 0.08 * lowSky) * uOpacity;

    vec3 low = vec3(0.035, 0.062, 0.108);
    vec3 high = vec3(0.115, 0.148, 0.212);
    vec3 color = mix(low, high, clamp(n2 * 0.72 + n3 * 0.28, 0.0, 1.0));

    gl_FragColor = vec4(color, alpha);
  }
`;

function hash2(x: number, y: number, seed: number): number {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 144665);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967295;
}

function smooth(t: number): number {
  return t * t * (3 - 2 * t);
}

function periodicValueNoise(x: number, y: number, period: number, seed: number): number {
  const px = x * period;
  const py = y * period;
  const x0 = Math.floor(px);
  const y0 = Math.floor(py);
  const tx = smooth(px - x0);
  const ty = smooth(py - y0);
  const wrap = (n: number) => ((n % period) + period) % period;
  const a = hash2(wrap(x0), wrap(y0), seed);
  const b = hash2(wrap(x0 + 1), wrap(y0), seed);
  const c = hash2(wrap(x0), wrap(y0 + 1), seed);
  const d = hash2(wrap(x0 + 1), wrap(y0 + 1), seed);
  const top = a + (b - a) * tx;
  const bottom = c + (d - c) * tx;
  return top + (bottom - top) * ty;
}

function tileableFbm(x: number, y: number, basePeriod: number, octaves: number, seed: number): number {
  let sum = 0;
  let amplitude = 0.55;
  let norm = 0;
  let period = basePeriod;
  for (let o = 0; o < octaves; o += 1) {
    sum += periodicValueNoise(x, y, period, seed + o * 31) * amplitude;
    norm += amplitude;
    amplitude *= 0.5;
    period *= 2;
  }
  return sum / norm;
}

function createCloudTexture(octaves: number): THREE.DataTexture {
  const width = 256;
  const height = 128;
  const data = new Uint8Array(width * height * 4);
  const oct = Math.max(2, octaves);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const u = x / width;
      const v = y / height;
      const r = tileableFbm(u, v, 3, oct, 11);
      const g = tileableFbm(u, v, 6, Math.max(2, oct - 1), 47);
      const b = tileableFbm(u, v, 2, Math.min(4, oct + 1), 83);
      const i = (y * width + x) * 4;
      data[i] = Math.round(Math.min(1, Math.max(0, r)) * 255);
      data[i + 1] = Math.round(Math.min(1, Math.max(0, g)) * 255);
      data[i + 2] = Math.round(Math.min(1, Math.max(0, b)) * 255);
      data[i + 3] = 255;
    }
  }
  const texture = new THREE.DataTexture(data, width, height, THREE.RGBAFormat, THREE.UnsignedByteType);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.minFilter = THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  return texture;
}

/** Soft radial light used by additive flares. */
export function createGlowTexture(size = 128): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const half = size / 2;
    const gradient = ctx.createRadialGradient(half, half, 0, half, half, half);
    gradient.addColorStop(0, 'rgba(255,255,255,1)');
    gradient.addColorStop(0.12, 'rgba(255,255,255,0.94)');
    gradient.addColorStop(0.3, 'rgba(255,255,255,0.44)');
    gradient.addColorStop(0.58, 'rgba(255,255,255,0.12)');
    gradient.addColorStop(0.82, 'rgba(255,255,255,0.025)');
    gradient.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, size, size);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

export class SkyBackdrop {
  private readonly stars: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly cloudMesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private readonly starGeometry: THREE.BufferGeometry;
  private readonly starMaterial: THREE.ShaderMaterial;
  private readonly cloudMaterial: THREE.ShaderMaterial;
  private readonly cloudTexture: THREE.DataTexture;
  private readonly reducedMotion: boolean;

  constructor(scene: THREE.Scene, quality: QualitySettings, reducedMotion: boolean) {
    this.reducedMotion = reducedMotion;

    // --- Stars -----------------------------------------------------------------
    const count = quality.starCount;
    const rng = createRng(0x57a25f11);
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const sizes = new Float32Array(count);
    const speeds = new Float32Array(count);
    const phases = new Float32Array(count);
    const kinds = new Float32Array(count);

    let brightBudget = Math.max(4, Math.round(count * 0.018));
    const bandCount = Math.round(count * 0.34);

    for (let i = 0; i < count; i += 1) {
      let x: number;
      let y: number;
      if (i < bandCount) {
        x = (rng() * 2 - 1) * 82;
        const gauss = Math.sqrt(-2 * Math.log(Math.max(1e-6, rng()))) * Math.cos(2 * Math.PI * rng());
        y = x * 0.3 - 2 + gauss * 4.8;
      } else {
        x = (rng() * 2 - 1) * 82;
        y = (rng() * 2 - 1) * 42;
      }
      positions[i * 3] = x;
      positions[i * 3 + 1] = y;
      // Keep the depth tight so the field behaves like a distant celestial sphere.
      positions[i * 3 + 2] = -20 + rng() * 16;

      const band = i < bandCount;
      const isBright = !band && brightBudget > 0 && rng() < 0.028;
      if (isBright) brightBudget -= 1;

      const temperature = rng();
      let r: number;
      let g: number;
      let b: number;
      if (temperature < 0.2) {
        r = 1.0;
        g = 0.87;
        b = 0.72;
      } else if (temperature < 0.36) {
        r = 0.93;
        g = 0.93;
        b = 0.88;
      } else {
        r = 0.8;
        g = 0.87;
        b = 1.0;
      }
      const brightness = band ? 0.22 + rng() * 0.34 : 0.46 + rng() * 0.46 + (isBright ? 0.16 : 0);
      colors[i * 3] = r * brightness;
      colors[i * 3 + 1] = g * brightness;
      colors[i * 3 + 2] = b * brightness;

      sizes[i] = isBright ? 3.4 + rng() * 1.5 : band ? 0.85 + rng() * 1.0 : 1.0 + rng() * 1.65;
      speeds[i] = 0.35 + rng() * 1.2;
      phases[i] = rng();
      kinds[i] = isBright ? 1 : 0;
    }

    this.starGeometry = new THREE.BufferGeometry();
    this.starGeometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this.starGeometry.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
    this.starGeometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    this.starGeometry.setAttribute('aSpeed', new THREE.BufferAttribute(speeds, 1));
    this.starGeometry.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
    this.starGeometry.setAttribute('aKind', new THREE.BufferAttribute(kinds, 1));

    this.starMaterial = new THREE.ShaderMaterial({
      vertexShader: STAR_VERTEX,
      fragmentShader: STAR_FRAGMENT,
      uniforms: {
        uTime: { value: 0 },
        uDpr: { value: 1 },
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
    this.stars = new THREE.Points(this.starGeometry, this.starMaterial);
    this.stars.frustumCulled = false;
    this.stars.renderOrder = -10;
    scene.add(this.stars);

    // --- High atmosphere clouds -------------------------------------------------
    this.cloudTexture = createCloudTexture(quality.cloudOctaves);
    this.cloudMaterial = new THREE.ShaderMaterial({
      vertexShader: CLOUD_VERTEX,
      fragmentShader: CLOUD_FRAGMENT,
      uniforms: {
        uNoise: { value: this.cloudTexture },
        uTime: { value: 0 },
        uOpacity: { value: 1 },
      },
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: THREE.NormalBlending,
      toneMapped: false,
    });
    this.cloudMesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.cloudMaterial);
    this.cloudMesh.position.set(0, 0, -4);
    this.cloudMesh.renderOrder = -20;
    this.cloudMesh.frustumCulled = false;
    scene.add(this.cloudMesh);
  }

  resize(viewWidth: number, viewHeight: number, pixelRatio: number): void {
    this.starMaterial.uniforms.uDpr.value = pixelRatio;
    this.cloudMesh.scale.set(viewWidth * 1.22, viewHeight * 1.22, 1);
    // Multiply perspective size slightly so the cloud field fills the view at z=-4.
    this.cloudMesh.position.set(0, 0, -4);
  }

  update(ambientTime: number): void {
    this.starMaterial.uniforms.uTime.value = ambientTime;
    this.cloudMaterial.uniforms.uTime.value = this.reducedMotion ? 2.5 : ambientTime;
    void this.reducedMotion;
  }

  dispose(): void {
    this.stars.removeFromParent();
    this.cloudMesh.removeFromParent();
    this.starGeometry.dispose();
    this.starMaterial.dispose();
    this.cloudMesh.geometry.dispose();
    this.cloudMaterial.dispose();
    this.cloudTexture.dispose();
  }
}
