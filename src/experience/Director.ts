import type { AudioDebugState, AudioEngine } from './AudioEngine';
import {
  FINALE_SHOTS,
  SHOW_SPECS,
  TIMING,
  type FinaleShot,
} from './config';
import type
  {
    DirectorState,
    EngineStats,
    FireworkSpec,
    ShowEngine,
    ShowPhase,
    StagePhase,
  } from './types';

export interface DirectorDebugInfo {
  state: DirectorState;
  engine: EngineStats;
  audio: AudioDebugState;
  events: Array<{ t: number; type: string; detail: string; launches: number; explosions: number }>;
  elapsedMs: number;
}

export interface DirectorOptions {
  initialSoundOn: boolean;
  reducedMotion: boolean;
  onStateChange: (state: DirectorState) => void;
}

interface LoggedEvent {
  t: number;
  type: string;
  detail: string;
  launches: number;
  explosions: number;
}

const REVEAL_PHASES: ReadonlySet<ShowPhase> = new Set<ShowPhase>(['happy-birthday', 'sup', 'photo']);

/**
 * The scene controller. Every wait is driven by the engine's simulation clock, never by
 * setTimeout, so pausing, tab visibility, replay and fast QA runs all stay coherent.
 */
export class ShowDirector {
  private readonly engine: ShowEngine;
  private readonly audio: AudioEngine;
  private readonly onStateChange: DirectorOptions['onStateChange'];

  private state: DirectorState;
  private runId = 0;
  private runStartedAt = 0;
  private starting = false;
  private disposed = false;
  private events: LoggedEvent[] = [];

  constructor(engine: ShowEngine, audio: AudioEngine, options: DirectorOptions) {
    this.engine = engine;
    this.audio = audio;
    this.onStateChange = options.onStateChange;
    this.audio.setMuted(!options.initialSoundOn);
    this.state = {
      phase: 'intro',
      revealActive: false,
      photoIndex: 0,
      started: false,
      running: false,
      soundOn: options.initialSoundOn,
      reducedMotion: options.reducedMotion,
      engineKind: engine.kind,
      quality: engine.getStats().quality,
      wishStage: 0,
    };
    this.onStateChange(this.state);
  }

  getState(): DirectorState {
    return this.state;
  }

  /** Called from the Start Experience button. Must run inside the user gesture. */
  async begin(): Promise<void> {
    if (this.starting || this.state.started || this.disposed) return;
    this.starting = true;
    try {
      // activate() resumes the AudioContext synchronously before awaiting network data.
      await this.audio.activate();
    } catch (error) {
      console.warn('Audio activation failed; starting the show silently.', error);
    }
    this.starting = false;
    if (this.disposed) return;
    this.audio.setStarted(true);
    this.startRun();
  }

  /** Replay: stops every spark, sound and timer, then starts again from Scene 01. */
  restart(): void {
    if (this.disposed) return;
    this.audio.setStarted(true);
    this.startRun();
  }

  setSoundOn(soundOn: boolean, notify = true): void {
    this.state = { ...this.state, soundOn };
    this.audio.setMuted(!soundOn);
    if (notify) this.onStateChange(this.state);
  }

  installDebugGlobal(): void {
    if (!import.meta.env.DEV) return;
    (window as unknown as { __SURPRISE_DEBUG__?: unknown }).__SURPRISE_DEBUG__ = {
      getDirector: () => ({
        debug: this.getDebugInfo(),
        restart: () => this.restart(),
        setSoundOn: (on: boolean) => this.setSoundOn(on),
        setTimeScale: (scale: number) => this.engine.setTimeScale(scale),
      }),
    };
  }

  getDebugInfo(): DirectorDebugInfo {
    return {
      state: this.state,
      engine: this.engine.getStats(),
      audio: this.audio.getDebugState(),
      events: this.events,
      elapsedMs: Math.round(performance.now() - this.runStartedAt),
    };
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.runId += 1;
    this.engine.clear();
  }

  private emit(partial: Partial<DirectorState>, force = false): void {
    if (this.disposed && !force) return;
    this.state = { ...this.state, ...partial };
    this.onStateChange(this.state);
  }

  private log(type: string, detail = ''): void {
    const stats = this.engine.getStats();
    this.events.push({
      t: Math.round(stats.time * 1000) / 1000,
      type,
      detail,
      launches: stats.launches,
      explosions: stats.explosions,
    });
  }

  private startRun(): void {
    this.runId += 1;
    const runId = this.runId;
    this.engine.clear();
    this.engine.setPhotoFocus(false);
    this.audio.beginRun();
    this.events = [];
    this.runStartedAt = performance.now();
    this.emit(
      {
        phase: 'sky',
        revealActive: false,
        photoIndex: 0,
        started: true,
        running: true,
        wishStage: 0,
      },
      true,
    );
    this.log('run-start');
    void this.runShow(runId).catch((error) => {
      if (runId === this.runId) {
        console.error('The show sequence stopped unexpectedly.', error);
      }
    });
  }

  private async runShow(runId: number): Promise<void> {
    const alive = () => runId === this.runId && !this.disposed;
    const wait = async (seconds: number): Promise<boolean> => {
      const ok = await this.engine.wait(seconds);
      return ok && alive();
    };

    const fireNow = (spec: FireworkSpec): void => {
      if (!alive()) return;
      this.engine.launch(spec);
      this.audio.scheduleShot(spec, 0);
      this.log('launch', spec.id ?? spec.pattern);
    };

    const fireLater = (delay: number, spec: FireworkSpec): void => {
      if (delay <= 0) {
        fireNow(spec);
        return;
      }
      this.engine.after(delay, () => {
        if (!alive()) return;
        fireNow(spec);
      });
    };

    const reveal = (phase: StagePhase, photoIndex = 0): void => {
      this.emit({ phase, revealActive: true, photoIndex });
      this.engine.setPhotoFocus(phase === 'photo');
      this.log('reveal', phase === 'photo' ? `photo-${photoIndex}` : phase);
    };

    const beginExit = (): void => {
      this.emit({ revealActive: false });
      this.engine.setPhotoFocus(false);
      this.log('exit-begin');
    };

    const settleSky = (): void => {
      this.emit({ phase: 'sky', revealActive: false, photoIndex: 0 });
    };

    // ------------------------------------------------------------------ Scene 01
    // A breath of quiet night air before the first rocket.
    if (!(await wait(TIMING.openingPause))) return;

    fireNow(SHOW_SPECS.happyBirthday);
    if (!(await wait(SHOW_SPECS.happyBirthday.riseTime))) return;
    reveal('happy-birthday');
    if (!(await wait(TIMING.happyHold))) return;
    beginExit();
    if (!(await wait(TIMING.textExit))) return;
    settleSky();
    if (!(await wait(TIMING.sceneGap))) return;

    // ------------------------------------------------------------------ Scene 02
    fireNow(SHOW_SPECS.sup);
    if (!(await wait(SHOW_SPECS.sup.riseTime))) return;
    reveal('sup');
    if (!(await wait(TIMING.supHold))) return;
    beginExit();
    if (!(await wait(TIMING.textExit))) return;
    settleSky();
    if (!(await wait(TIMING.sceneGap))) return;

    // ------------------------------------------------------------------ Scene 03
    // Five photographs, each with its own rocket, its own shell, and its own reveal.
    for (let i = 0; i < SHOW_SPECS.photos.length; i += 1) {
      const spec = SHOW_SPECS.photos[i];
      fireNow(spec);
      if (!(await wait(spec.riseTime))) return;
      reveal('photo', i + 1);
      if (!(await wait(TIMING.photoHold))) return;
      beginExit();
      if (!(await wait(TIMING.photoFadeOut))) return;
      settleSky();
      const gap = i === SHOW_SPECS.photos.length - 1 ? TIMING.postFinalePhotoGap : TIMING.photoGap;
      if (!(await wait(gap))) return;
    }

    // ------------------------------------------------------------------ Scene 04
    this.emit({ phase: 'finale', revealActive: false, photoIndex: 0 });
    this.log('phase', 'finale');
    if (!(await wait(TIMING.finaleLeadIn))) return;

    for (const shot of FINALE_SHOTS) {
      fireLater(shot.at, shot.spec);
    }
    this.log('finale-scheduled', `${FINALE_SHOTS.length} shells`);

    if (!(await wait(TIMING.finaleTotal))) return;

    // ------------------------------------------------------------------ Scene 05
    this.emit({ phase: 'wishes', revealActive: false, photoIndex: 0, wishStage: 0 });
    this.log('phase', 'wishes');
    if (!(await wait(TIMING.wishesLineDelay))) return;
    this.emit({ wishStage: 1 });
    if (!(await wait(TIMING.wishesLineGap))) return;
    this.emit({ wishStage: 2 });
    if (!(await wait(TIMING.wishesGreetingGap))) return;
    this.emit({ wishStage: 3 });
    if (!(await wait(TIMING.wishesReplayGap))) return;
    this.emit({ wishStage: 4, running: false });
    this.log('complete');
  }
}

export function isRevealPhase(phase: ShowPhase): boolean {
  return REVEAL_PHASES.has(phase);
}

export { TIMING };
export type { FinaleShot };
