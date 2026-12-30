// Original procedural sound design for "A Little Birthday Surprise".
// Every sound in public/audio is synthesized here from noise and oscillators; no samples
// or third-party recordings are used. Run with: npm run generate:audio
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const outDir = resolve(__dirname, '..', 'public', 'audio');
mkdirSync(outDir, { recursive: true });

const SR = 44100;
const TAU = Math.PI * 2;

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
const smooth = (t) => {
  const x = clamp(t);
  return x * x * (3 - 2 * x);
};
const lerp = (a, b, t) => a + (b - a) * t;

class SVF {
  constructor() {
    this.low = 0;
    this.band = 0;
  }
  process(x, fc, q = 1) {
    const f = 2 * Math.sin(Math.PI * Math.min(fc, SR * 0.2) / SR);
    const damp = 1 / q;
    const high = x - this.low - damp * this.band;
    this.band += f * high;
    this.low += f * this.band;
    return { low: this.low, band: this.band, high };
  }
}

function makeStereo(seconds) {
  const n = Math.round(seconds * SR);
  return { n, L: new Float32Array(n), R: new Float32Array(n) };
}

function normalize(channels, peak, fadeIn = 0.004, fadeOut = 0.03) {
  let max = 1e-9;
  for (const ch of channels) for (let i = 0; i < ch.length; i += 1) max = Math.max(max, Math.abs(ch[i]));
  const gain = peak / max;
  const inN = Math.floor(fadeIn * SR);
  const outN = Math.floor(fadeOut * SR);
  for (const ch of channels) {
    for (let i = 0; i < ch.length; i += 1) {
      let g = gain;
      if (i < inN) g *= smooth(i / Math.max(1, inN));
      if (i > ch.length - outN) g *= smooth((ch.length - 1 - i) / Math.max(1, outN));
      ch[i] *= g;
    }
  }
}

function softClipInPlace(ch, drive = 1) {
  for (let i = 0; i < ch.length; i += 1) ch[i] = Math.tanh(ch[i] * drive) / Math.tanh(drive);
}

function writeWav(filename, channels, sampleRate = SR) {
  const numCh = channels.length;
  const n = channels[0].length;
  const bytesPerSample = 2;
  const dataSize = n * numCh * bytesPerSample;
  const buffer = Buffer.alloc(44 + dataSize);
  buffer.write('RIFF', 0);
  buffer.writeUInt32LE(36 + dataSize, 4);
  buffer.write('WAVE', 8);
  buffer.write('fmt ', 12);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(numCh, 22);
  buffer.writeUInt32LE(sampleRate, 24);
  buffer.writeUInt32LE(sampleRate * numCh * bytesPerSample, 28);
  buffer.writeUInt16LE(numCh * bytesPerSample, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write('data', 36);
  buffer.writeUInt32LE(dataSize, 40);
  let offset = 44;
  for (let i = 0; i < n; i += 1) {
    for (let c = 0; c < numCh; c += 1) {
      const v = clamp(channels[c][i], -1, 1);
      buffer.writeInt16LE(Math.round(v * 32767), offset);
      offset += 2;
    }
  }
  const outPath = resolve(outDir, filename);
  writeFileSync(outPath, buffer);
  console.log(`  ${filename.padEnd(24)} ${(buffer.length / 1024 / 1024).toFixed(2)} MB  ${(n / sampleRate).toFixed(2)}s`);
}

// ---------------------------------------------------------------------------
// Night ambience (seamlessly looped)
// ---------------------------------------------------------------------------
function makeAmbience() {
  const loopSeconds = 24;
  const fade = 2;
  const raw = makeStereo(loopSeconds + fade);
  const n = raw.n;
  const rngL = mulberry32(0xa11ce1);
  const rngR = mulberry32(0xa11ce2);

  // Crickets: narrow-band chirps with irregular phrasing, spread across the stereo field.
  const voices = [
    { freq: 4320, pan: -0.55, period: 0.82, phase: 0.1, pulses: 4, pulseRate: 31, amp: 0.03, seed: 11 },
    { freq: 4710, pan: 0.42, period: 1.07, phase: 0.45, pulses: 3, pulseRate: 28, amp: 0.024, seed: 23 },
    { freq: 5120, pan: -0.22, period: 1.43, phase: 0.7, pulses: 5, pulseRate: 34, amp: 0.017, seed: 37 },
    { freq: 3980, pan: 0.66, period: 1.91, phase: 0.25, pulses: 4, pulseRate: 26, amp: 0.019, seed: 41 },
    { freq: 4860, pan: 0.08, period: 2.4, phase: 0.6, pulses: 3, pulseRate: 30, amp: 0.012, seed: 59 },
  ];

  const windL = new SVF();
  const windR = new SVF();
  const airL = new SVF();
  const airR = new SVF();
  let brownL = 0;
  let brownR = 0;
  let brown2L = 0;
  let brown2R = 0;
  const voiceRng = voices.map((v) => mulberry32(v.seed * 7919));
  const voiceActivity = voices.map(() => ({ next: 0, on: true }));
  // Each voice is synthesized on the fly with pulse-envelope timers.
  const pulses = voices.map((v) => ({ start: -1, len: v.pulses / v.pulseRate, seed: v.phase * 10 }));

  for (let i = 0; i < n; i += 1) {
    const t = i / SR;

    // Low, soft night wind — heavily filtered brown noise with slow breathing.
    const whiteL = rngL() * 2 - 1;
    const whiteR = rngR() * 2 - 1;
    brownL = (brownL + 0.018 * whiteL) / 1.018;
    brownR = (brownR + 0.018 * whiteR) / 1.018;
    brown2L = 0.995 * brown2L + 0.01 * whiteL;
    brown2R = 0.995 * brown2R + 0.01 * whiteR;
    const swell =
      0.5 + 0.24 * Math.sin(TAU * 0.065 * t + 0.4) + 0.16 * Math.sin(TAU * 0.029 * t + 1.7) + 0.08 * Math.sin(TAU * 0.11 * t + 0.9);
    const cut = 190 + 90 * Math.sin(TAU * 0.043 * t + 0.8);
    const wL = windL.process(brownL * 7.5, cut, 0.7).low;
    const wR = windR.process(brownR * 7.5, cut, 0.7).low;
    const air = airL.process(whiteL, 2300, 0.6).band * 0.006 + airR.process(whiteR, 2700, 0.6).band * 0.006;
    let L = wL * swell * 0.38 + air * (0.7 + 0.3 * Math.sin(TAU * 0.05 * t));
    let R = wR * swell * 0.38 + air * (0.7 + 0.3 * Math.cos(TAU * 0.05 * t + 0.8));

    // Crickets.
    for (let v = 0; v < voices.length; v += 1) {
      const voice = voices[v];
      const p = pulses[v];
      const r = voiceRng[v];
      const cycle = ((t + voice.phase * voice.period) % voice.period) / voice.period;
      const chirpDuration = p.len;
      const localT = cycle * voice.period;
      if (localT > voice.period - chirpDuration - 0.12) {
        const activeT = localT - (voice.period - chirpDuration - 0.12);
        if (activeT >= 0) {
          const pulseLen = 1 / voice.pulseRate;
          const idx = Math.floor(activeT / pulseLen);
          const within = (activeT / pulseLen) % 1;
          if (idx < voice.pulses) {
            const gate = Math.sin(Math.PI * clamp(within)) ** 2;
            const overall = Math.sin(Math.PI * clamp(activeT / chirpDuration)) ** 0.5;
            const wobble = 0.92 + 0.08 * Math.sin(TAU * 2.3 * t + v);
            const tone = Math.sin(TAU * voice.freq * t + 0.04 * Math.sin(TAU * 74 * t)) * 0.82
              + Math.sin(TAU * voice.freq * 2.01 * t) * 0.1;
            const amp = voice.amp * gate * overall * wobble * (0.8 + 0.2 * r());
            const gl = Math.cos((voice.pan + 1) * Math.PI * 0.25);
            const gr = Math.sin((voice.pan + 1) * Math.PI * 0.25);
            L += tone * amp * gl;
            R += tone * amp * gr;
          }
        }
      }
    }
    raw.L[i] = L;
    raw.R[i] = R;
  }

  // Crossfade tail into head for a seamless loop.
  const L = new Float32Array(loopSeconds * SR);
  const R = new Float32Array(loopSeconds * SR);
  const fadeN = fade * SR;
  for (let i = 0; i < L.length; i += 1) {
    if (i < fadeN) {
      const g = smooth(i / fadeN);
      L[i] = raw.L[i] * g + raw.L[loopSeconds * SR + i] * (1 - g);
      R[i] = raw.R[i] * g + raw.R[loopSeconds * SR + i] * (1 - g);
    } else {
      L[i] = raw.L[i];
      R[i] = raw.R[i];
    }
  }
  const hi = new SVF();
  const hp = new SVF();
  // Gently remove subsonic rumble below ~28 Hz.
  for (let i = 0; i < L.length; i += 1) {
    hi.process(L[i], 29, 0.707);
    hp.process(R[i], 29, 0.707);
    L[i] = hi.low * 0.98 + hi.band * 0.12;
    R[i] = hp.low * 0.98 + hp.band * 0.12;
  }
  normalize([L, R], 0.125, 0.02, 0.02);
  return [L, R];
}

// ---------------------------------------------------------------------------
// Rocket ignition + upward burn (≈1.9 s)
// ---------------------------------------------------------------------------
function makeLaunch() {
  const dur = 1.95;
  const out = makeStereo(dur);
  const n = out.n;
  for (let c = 0; c < 2; c += 1) {
    const rng = mulberry32(0x1000 + c * 97);
    const ch = c === 0 ? out.L : out.R;
    const bp1 = new SVF();
    const bp2 = new SVF();
    const bp3 = new SVF();
    let phase = 0;
    for (let i = 0; i < n; i += 1) {
      const t = i / SR;
      const white = rng() * 2 - 1;
      // Ignition snap.
      const ign = Math.exp(-t * 58) * (white * 0.9 + Math.sin(TAU * 130 * t) * 0.35);
      const ignCrackle = t < 0.22 && rng() < 0.035 * Math.exp(-t * 9) ? (rng() * 2 - 1) * 1.4 : 0;

      // Rising motor whoosh: resonant noise band climbs as the rocket accelerates.
      const rise = clamp(t / 1.3);
      const cutoff = 240 + 1750 * Math.pow(rise, 1.9) + 160 * Math.sin(TAU * 11 * t);
      const a = bp1.process(white, cutoff, 1.25).band;
      const b = bp2.process(white, 950 + 2300 * rise, 0.8).band;
      const c2 = bp3.process(white, 3400 + 1900 * rise, 0.9).band;
      const env =
        smooth(t / 0.18) *
        (0.14 + 0.86 * Math.pow(clamp(t / 1.3), 1.55)) *
        (t < 1.36 ? 1 : Math.exp(-(t - 1.36) * 7.5)) *
        (0.82 + 0.18 * Math.sin(TAU * 27 * t + c));
      const fizz = (rng() < 0.2 ? white * 0.9 : white * 0.16) * Math.pow(1 - clamp(t / 1.75), 0.6);
      // A subtle tonal motor harmonic that climbs with thrust.
      const toneFreq = 92 + 120 * rise;
      phase += (TAU * toneFreq) / SR;
      const tone = Math.sin(phase) * 0.1 * smooth(t / 0.5) * (t < 1.34 ? 1 : Math.exp(-(t - 1.34) * 9));
      let sample = ign * 0.95 + ignCrackle * 0.4 + (a * 0.78 + b * 0.58 + c2 * 0.17) * env * 0.62 + fizz * env * 0.18 + tone * env;
      if (t > 1.72) sample *= smooth((dur - t) / (dur - 1.72));
      ch[i] = sample + (c === 0 ? 0 : out.L[i] * 0.08);
    }
  }
  softClipInPlace(out.L, 1.15);
  softClipInPlace(out.R, 1.15);
  normalize([out.L, out.R], 0.62, 0.002, 0.035);
  return [out.L, out.R];
}

// ---------------------------------------------------------------------------
// Explosion boom (normal + large)
// ---------------------------------------------------------------------------
function makeBoom({ dur, subStart, subEnd, subDecay, tailDecay, tailWeight, crackWeight, echo, seedBase, peak }) {
  const out = makeStereo(dur);
  const n = out.n;
  for (let c = 0; c < 2; c += 1) {
    const rng = mulberry32(seedBase + c * 131);
    const ch = c === 0 ? out.L : out.R;
    const nLow = new SVF();
    const nMid = new SVF();
    const nHigh = new SVF();
    const echoLow = new SVF();
    const echoLow2 = new SVF();
    let subPhase = 0;
    let brown = 0;
    let brown2 = 0;
    let prevWhite = 0;
    for (let i = 0; i < n; i += 1) {
      const t = i / SR;
      const white = rng() * 2 - 1;
      const diff = white - prevWhite;
      prevWhite = white;
      brown = (brown + 0.022 * white) / 1.022;
      brown2 = (brown2 + 0.012 * white) / 1.012;

      // Sub-bass thump with a quick downward pitch sweep.
      const freq = subEnd + (subStart - subEnd) * Math.exp(-t * 5.8);
      subPhase += (TAU * freq) / SR;
      const attack = 1 - Math.exp(-t * 240);
      const sub = Math.sin(subPhase) * attack * Math.exp(-t * subDecay) * 0.95;
      const subHarm = Math.sin(subPhase * 2 + 0.2) * attack * Math.exp(-t * subDecay * 1.8) * 0.2;

      // Sharp cracking transient.
      const crack = nHigh.process(diff * 0.8 + white * 0.35, 2100, 0.75).high * Math.exp(-t * 46) * crackWeight;
      const snap = Math.exp(-t * 120) * (white * 0.7 + diff * 0.25) * 0.8;

      // Low-mid thud that gives the burst its body.
      const thud = nMid.process(white, 170 + 80 * Math.exp(-t * 8), 0.8).low * Math.exp(-t * 13) * 1.5;

      // Dirty, rumbling tail. A second, deeper brown layer moves independently per channel.
      const low = nLow.process(brown * 9 + brown2 * 11, 95 + 50 * Math.exp(-t * 2.2), 0.72);
      const rumbleEnv = (1 - Math.exp(-t * 26)) * Math.exp(-t * tailDecay);
      const rumble = (low.low * 1.0 + low.band * 0.16 + brown2 * 0.25) * rumbleEnv * tailWeight * 1.28;

      // Broadband pressure wave that whooshes outward.
      const air = nMid.process(white, 700 * Math.exp(-t * 1.4) + 140, 0.5).band * Math.exp(-t * 5.5) * 0.45;

      // Secondary lower echoes, like sound bouncing off the horizon.
      const echo1Start = echo[0];
      const echo2Start = echo[1];
      let echoes = 0;
      if (t > echo1Start) {
        const u = t - echo1Start;
        echoes += echoLow.process(brown * 10, 120, 0.6).low * Math.exp(-u * 4.2) * (1 - Math.exp(-u * 35)) * 0.9;
      }
      if (t > echo2Start) {
        const u = t - echo2Start;
        echoes += echoLow2.process(brown * 10, 90, 0.6).low * Math.exp(-u * 3.1) * (1 - Math.exp(-u * 22)) * 0.55;
      }

      let sample = sub + subHarm + crack + snap * 0.42 + thud + rumble + air + echoes;
      // Gentle saturation glues the transient to the sub without harsh clipping.
      sample = Math.tanh(sample * 1.15) / Math.tanh(1.15);
      if (t > dur - 0.35) sample *= smooth((dur - t) / 0.35);
      ch[i] = sample;
    }
  }
  normalize([out.L, out.R], peak, 0.002, 0.05);
  return [out.L, out.R];
}

// ---------------------------------------------------------------------------
// Crackling glitter
// ---------------------------------------------------------------------------
function makeCrackle() {
  const dur = 2.75;
  const out = makeStereo(dur);
  const n = out.n;
  const rng = mulberry32(0xc4ac1e);
  const events = [];
  for (let i = 0; i < 540; i += 1) {
    // More pops early, thinning into a sparkling tail.
    const base = Math.pow(rng(), 1.35) * 2.15 + 0.04;
    const amp = Math.pow(rng(), 1.8) * 0.55 + 0.06;
    events.push({
      t: base,
      pan: rng() * 2 - 1,
      amp,
      freq: 2400 + rng() * 4200,
      decay: 55 + rng() * 95,
      len: 0.02 + rng() * 0.035,
      tick: 0.1 + rng() * 0.25,
      seed: Math.floor(rng() * 1e9),
    });
  }
  for (const e of events) {
    const r = mulberry32(e.seed);
    const start = Math.floor(e.t * SR);
    const lenN = Math.floor(e.len * SR);
    const gl = Math.cos((e.pan + 1) * Math.PI * 0.25);
    const gr = Math.sin((e.pan + 1) * Math.PI * 0.25);
    for (let j = 0; j < lenN; j += 1) {
      const u = j / SR;
      const w = r() * 2 - 1;
      const env = Math.exp(-u * e.decay) * (1 - Math.exp(-u * 2200));
      const pop = w * env + Math.sin(TAU * e.freq * u + 0.7) * env * e.tick;
      const idx = start + j;
      if (idx >= 0 && idx < n) {
        out.L[idx] += pop * e.amp * gl;
        out.R[idx] += pop * e.amp * gr;
      }
    }
  }
  // Soft fiery hiss bed beneath the pops.
  const rngL = mulberry32(0x8811);
  const rngR = mulberry32(0x8822);
  const hpL = new SVF();
  const hpR = new SVF();
  for (let i = 0; i < n; i += 1) {
    const t = i / SR;
    const env = smooth(t / 0.04) * Math.exp(-t * 1.45) * (0.7 + 0.3 * Math.sin(TAU * 9 * t));
    const a = hpL.process(rngL() * 2 - 1, 4800, 0.6).band * env * 0.11;
    const b = hpR.process(rngR() * 2 - 1, 5200, 0.6).band * env * 0.11;
    out.L[i] += a;
    out.R[i] += b;
  }
  normalize([out.L, out.R], 0.46, 0.003, 0.12);
  return [out.L, out.R];
}

// ---------------------------------------------------------------------------
// Willow / strobe sizzle
// ---------------------------------------------------------------------------
function makeSizzle() {
  const dur = 3.5;
  const out = makeStereo(dur);
  const n = out.n;
  for (let c = 0; c < 2; c += 1) {
    const rng = mulberry32(0x5117 + c * 313);
    const ch = c === 0 ? out.L : out.R;
    const bpA = new SVF();
    const bpB = new SVF();
    for (let i = 0; i < n; i += 1) {
      const t = i / SR;
      const white = rng() * 2 - 1;
      const sizzleEnv = smooth(t / 0.09) * Math.exp(-t * 1.12) * (0.74 + 0.26 * Math.sin(TAU * 13 * t + 1.2 * c));
      const shimmer = bpA.process(white, 5200 - 1700 * clamp(t / dur), 0.9).band * sizzleEnv * 0.8;
      const air = bpB.process(white, 2400, 0.5).band * sizzleEnv * 0.45;
      const grit = rng() < 0.0028 * Math.exp(-t * 0.8) ? (rng() * 2 - 1) * 1.4 : 0;
      let s = shimmer + air + grit * 0.45;
      if (t > dur - 0.4) s *= smooth((dur - t) / 0.4);
      ch[i] = s;
    }
  }
  normalize([out.L, out.R], 0.27, 0.008, 0.08);
  return [out.L, out.R];
}

console.log('Synthesizing original sound design...');
writeWav('night-ambience.wav', makeAmbience());
writeWav('rocket-launch.wav', makeLaunch());
writeWav('explosion-boom.wav', makeBoom({
  dur: 3.9,
  subStart: 64,
  subEnd: 30,
  subDecay: 2.7,
  tailDecay: 1.45,
  tailWeight: 0.95,
  crackWeight: 0.75,
  echo: [0.27, 0.62],
  seedBase: 0xb005,
  peak: 0.91,
}));
writeWav('explosion-large.wav', makeBoom({
  dur: 5.4,
  subStart: 52,
  subEnd: 24,
  subDecay: 1.85,
  tailDecay: 1.08,
  tailWeight: 1.22,
  crackWeight: 0.95,
  echo: [0.33, 0.81],
  seedBase: 0xb1a6,
  peak: 0.95,
}));
writeWav('crackle-glitter.wav', makeCrackle());
writeWav('willow-sizzle.wav', makeSizzle());
console.log('Audio generation complete.');
