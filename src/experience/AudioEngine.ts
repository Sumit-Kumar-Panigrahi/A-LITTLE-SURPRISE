import { AUDIO_PATHS, DEFAULT_CRACKLE_DELAY, PATTERN_DEFAULTS, type AudioKey } from './config';
import type { FireworkSpec } from './types';

export interface AudioDebugState {
  supported: boolean;
  contextState: string;
  started: boolean;
  muted: boolean;
  loaded: AudioKey[];
  activeSources: number;
  currentTime: number;
}

const MASTER_LEVEL = 0.86;
const RUN_BUS_LEVEL = 0.9;

/**
 * All sound is original and procedurally synthesized (see scripts/generate-audio.mjs).
 * Web Audio gives sample-accurate scheduling, which keeps every boom locked to the
 * frame on which its shell visually breaks.
 */
export class AudioEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private runBus: GainNode | null = null;
  private ambienceSource: AudioBufferSourceNode | null = null;
  private ambienceGain: GainNode | null = null;
  private readonly buffers = new Map<AudioKey, AudioBuffer>();
  private readonly raw = new Map<AudioKey, ArrayBuffer>();
  private readonly activeSources = new Set<AudioBufferSourceNode>();
  private preparePromise: Promise<void> | null = null;
  private supported = typeof window !== 'undefined' && Boolean(window.AudioContext || (window as unknown as { webkitAudioContext?: unknown }).webkitAudioContext);
  private started = false;
  private muted = false;
  private destroyed = false;

  constructor() {
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this.handleVisibility);
    }
  }

  private createContext(): AudioContext | null {
    if (this.ctx) return this.ctx;
    if (!this.supported) return null;
    try {
      const Ctor: typeof AudioContext =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new Ctor({ latencyHint: 'interactive' });
      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -11;
      compressor.knee.value = 14;
      compressor.ratio.value = 5;
      compressor.attack.value = 0.003;
      compressor.release.value = 0.26;

      const master = ctx.createGain();
      master.gain.value = this.muted ? 0 : MASTER_LEVEL;
      master.connect(compressor);
      compressor.connect(ctx.destination);

      this.ctx = ctx;
      this.master = master;
      this.compressor = compressor;
      return ctx;
    } catch (error) {
      console.warn('Web Audio could not be initialized.', error);
      this.supported = false;
      return null;
    }
  }

  /** Downloads and decodes all assets. Safe to call on mount (before any user gesture). */
  prepare(): Promise<void> {
    if (this.preparePromise) return this.preparePromise;
    this.preparePromise = this.loadAll();
    return this.preparePromise;
  }

  private async loadAll(): Promise<void> {
    if (this.destroyed) return;
    const ctx = this.createContext();
    if (!ctx) return;

    const entries = Object.entries(AUDIO_PATHS) as Array<[AudioKey, string]>;
    await Promise.all(
      entries.map(async ([key, url]) => {
        try {
          const response = await fetch(url);
          if (!response.ok) throw new Error(`HTTP ${response.status}`);
          const data = await response.arrayBuffer();
          this.raw.set(key, data);
          const decoded = await ctx.decodeAudioData(data.slice(0));
          this.buffers.set(key, decoded);
        } catch (error) {
          console.warn(`Audio asset "${key}" could not be loaded; continuing without it.`, error);
        }
      }),
    );
  }

  /**
   * Must be called synchronously inside a click/tap handler. Resumes the AudioContext
   * while the browser still considers the gesture active, then waits for decoded assets.
   */
  async activate(): Promise<boolean> {
    if (this.destroyed) return false;
    const ctx = this.createContext();
    if (!ctx) return false;
    let resumePromise: Promise<void> = Promise.resolve();
    try {
      resumePromise = ctx.resume();
    } catch {
      // Some older browsers throw if resume is called at an awkward time; the click will
      // have unlocked the context regardless.
    }
    await this.prepare();
    await resumePromise.catch(() => undefined);
    if (ctx.state === 'suspended') {
      try {
        await ctx.resume();
      } catch {
        // ignore
      }
    }
    return this.buffers.size > 0;
  }

  setStarted(started: boolean): void {
    this.started = started;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    const ctx = this.ctx;
    const master = this.master;
    if (!ctx || !master) return;
    const now = ctx.currentTime;
    const target = muted ? 0 : MASTER_LEVEL;
    master.gain.cancelScheduledValues(now);
    master.gain.setTargetAtTime(target, now, 0.035);
  }

  isMuted(): boolean {
    return this.muted;
  }

  /**
   * Starts a fresh playback run: stops every pending source from the previous run and
   * restarts the night ambience from the top. Used on first start and on Replay.
   */
  beginRun(): void {
    const ctx = this.ctx;
    const master = this.master;
    if (!ctx || !master || this.destroyed) return;
    this.stopActiveSources();
    if (this.runBus) {
      this.runBus.disconnect();
      this.runBus = null;
    }
    if (this.ambienceSource) {
      this.ambienceSource.onended = null;
      try {
        this.ambienceSource.stop();
      } catch {
        // already stopped
      }
      this.ambienceSource.disconnect();
      this.ambienceSource = null;
    }
    if (this.ambienceGain) {
      this.ambienceGain.disconnect();
      this.ambienceGain = null;
    }

    const bus = ctx.createGain();
    bus.gain.value = RUN_BUS_LEVEL;
    bus.connect(master);
    this.runBus = bus;

    const ambienceBuffer = this.buffers.get('ambience');
    if (ambienceBuffer) {
      const source = ctx.createBufferSource();
      source.buffer = ambienceBuffer;
      source.loop = true;
      const gain = ctx.createGain();
      const now = ctx.currentTime;
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.95, now + 2.8);
      source.connect(gain);
      gain.connect(master);
      source.start(now + 0.03);
      this.ambienceSource = source;
      this.ambienceGain = gain;
    }

    this.started = true;
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => undefined);
    }
  }

  /** Stops all one-shot effects but leaves the ambience alone. */
  endRun(): void {
    this.stopActiveSources();
    if (this.runBus) {
      this.runBus.disconnect();
      this.runBus = null;
    }
  }

  stopAll(): void {
    this.endRun();
    if (this.ambienceSource) {
      this.ambienceSource.onended = null;
      try {
        this.ambienceSource.stop();
      } catch {
        // already stopped
      }
      this.ambienceSource.disconnect();
      this.ambienceSource = null;
    }
    this.ambienceGain?.disconnect();
    this.ambienceGain = null;
    this.started = false;
  }

  private stopActiveSources(): void {
    for (const source of this.activeSources) {
      source.onended = null;
      try {
        source.stop();
      } catch {
        // already finished
      }
      try {
        source.disconnect();
      } catch {
        // ignore
      }
    }
    this.activeSources.clear();
  }

  private playAt(key: AudioKey, delaySeconds: number, gainValue: number, pan = 0): void {
    const ctx = this.ctx;
    const bus = this.runBus;
    if (!ctx || !bus || this.destroyed) return;
    const buffer = this.buffers.get(key);
    if (!buffer) return;

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const gain = ctx.createGain();
    gain.gain.value = Math.max(0, gainValue);
    source.connect(gain);

    if (typeof ctx.createStereoPanner === 'function') {
      const panner = ctx.createStereoPanner();
      panner.pan.value = Math.max(-0.7, Math.min(0.7, pan));
      gain.connect(panner);
      panner.connect(bus);
    } else {
      gain.connect(bus);
    }

    const when = ctx.currentTime + 0.012 + Math.max(0, delaySeconds);
    source.start(when);
    this.activeSources.add(source);
    source.onended = () => {
      this.activeSources.delete(source);
      try {
        source.disconnect();
        gain.disconnect();
      } catch {
        // ignore
      }
    };
  }

  /**
   * Schedules every sound belonging to one shell at the moment its rocket is launched.
   * `delaySeconds` is the time until ignition (0 for immediate launches, or the lead-in
   * for shots pre-scheduled by the finale).
   */
  scheduleShot(spec: FireworkSpec, delaySeconds = 0): void {
    if (!this.ctx || !this.runBus || this.destroyed) return;
    const defaults = PATTERN_DEFAULTS[spec.pattern];
    const gain = spec.gain ?? 1;
    const pan = spec.target.x * 0.45;
    const rise = Math.max(0, spec.riseTime);
    const launchGain = 0.6 * gain;
    this.playAt('launch', delaySeconds, launchGain, pan * 0.65);

    const large = spec.pattern === 'dahlia' || spec.isFinale === true;
    const boomKey: AudioKey = large ? 'boomLarge' : 'boom';
    const boomGain = (spec.isFinale ? 0.55 : 0.8) * gain;
    this.playAt(boomKey, delaySeconds + rise, boomGain, pan);

    if (spec.crackle) {
      const delay = spec.crackleDelay ?? DEFAULT_CRACKLE_DELAY;
      this.playAt('crackle', delaySeconds + rise + delay, (spec.isFinale ? 0.56 : 0.68) * gain, pan * 0.9);
    }

    const sizzle = spec.sizzle ?? defaults.sizzle;
    if (sizzle) {
      this.playAt('sizzle', delaySeconds + rise + 0.06, (spec.isFinale ? 0.42 : 0.52) * gain, pan * 0.8);
    }
  }

  getDebugState(): AudioDebugState {
    return {
      supported: this.supported,
      contextState: this.ctx?.state ?? 'none',
      started: this.started,
      muted: this.muted,
      loaded: [...this.buffers.keys()],
      activeSources: this.activeSources.size,
      currentTime: this.ctx?.currentTime ?? 0,
    };
  }

  private readonly handleVisibility = (): void => {
    const ctx = this.ctx;
    if (!ctx || !this.started || this.destroyed) return;
    if (document.hidden) {
      void ctx.suspend().catch(() => undefined);
    } else {
      void ctx.resume().catch(() => undefined);
    }
  };

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.handleVisibility);
    }
    this.stopAll();
    for (const source of this.activeSources) {
      try {
        source.stop();
      } catch {
        // ignore
      }
    }
    this.activeSources.clear();
    this.runBus?.disconnect();
    this.runBus = null;
    this.ambienceSource?.disconnect();
    this.ambienceSource = null;
    this.master?.disconnect();
    this.master = null;
    this.compressor?.disconnect();
    this.compressor = null;
    const ctx = this.ctx;
    this.ctx = null;
    if (ctx) void ctx.close().catch(() => undefined);
  }
}
