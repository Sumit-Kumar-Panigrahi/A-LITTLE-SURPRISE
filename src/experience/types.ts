export type PatternName =
  | 'dahlia'
  | 'chrysanthemum'
  | 'peony'
  | 'willow'
  | 'crossette'
  | 'ring'
  | 'doubleRing'
  | 'palm'
  | 'strobe';

export type PaletteName = 'gold' | 'champagne' | 'amber' | 'rose' | 'silver' | 'mixed';

export interface FireworkSpec {
  id?: string;
  /** Explosion point in normalised screen coordinates (-1..1). */
  target: { x: number; y: number };
  /** Seconds from ignition until the shell breaks. */
  riseTime: number;
  pattern: PatternName;
  palette?: PaletteName;
  /** Size multiplier for the burst. */
  scale?: number;
  /** Adds a late crackling glitter cluster and its synchronised sound. */
  crackle?: boolean;
  crackleDelay?: number;
  /** Longer, airy tail sound for willows, palms and strobes. */
  sizzle?: boolean;
  /** Audio gain multiplier for this shot. */
  gain?: number;
  /** Marks a shot that belongs to the grand finale. */
  isFinale?: boolean;
  /** Optional deterministic seed. */
  seed?: number;
}

export interface EngineStats {
  kind: 'webgl' | 'canvas2d';
  launches: number;
  explosions: number;
  particles: number;
  capacity: number;
  time: number;
  quality: QualityTier;
}

export type QualityTier = 'high' | 'medium' | 'low';

export interface QualitySettings {
  tier: QualityTier;
  capacity: number;
  starScale: number;
  trailRateScale: number;
  maxDpr: number;
  starCount: number;
  smokeScale: number;
  cloudOctaves: number;
  shootingStars: boolean;
}

export interface ShowEngineOptions {
  canvas: HTMLCanvasElement;
  quality: QualitySettings;
  reducedMotion: boolean;
  timeScale?: number;
}

export interface ShowEngine {
  readonly kind: 'webgl' | 'canvas2d';
  /** Starts the render loop. Safe to call once. */
  start(): void;
  /** Stops the loop and releases GPU resources. */
  destroy(): void;
  /** Removes all live fireworks and pending events. Pending waits resolve `false`. */
  clear(): void;
  /** Resolves `true` once `seconds` of show time have elapsed, or `false` if cleared. */
  wait(seconds: number): Promise<boolean>;
  /** Runs `callback` after `seconds` of show time. Dropped silently on clear. */
  after(seconds: number, callback: () => void): void;
  launch(spec: FireworkSpec): void;
  setPhotoFocus(active: boolean): void;
  setTimeScale(scale: number): void;
  getStats(): EngineStats;
}

export type ShowPhase =
  | 'intro'
  | 'sky'
  | 'happy-birthday'
  | 'sup'
  | 'photo'
  | 'finale'
  | 'wishes';

export interface DirectorState {
  phase: ShowPhase;
  /** True while the current title, name or photograph is entering/holding. */
  revealActive: boolean;
  photoIndex: number;
  started: boolean;
  running: boolean;
  soundOn: boolean;
  reducedMotion: boolean;
  engineKind: 'webgl' | 'canvas2d' | null;
  quality: QualityTier | null;
  wishStage: 0 | 1 | 2 | 3 | 4;
}

export type StagePhase = 'happy-birthday' | 'sup' | 'photo';
