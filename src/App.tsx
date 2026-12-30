import { useCallback, useEffect, useRef, useState } from 'react';
import { FinalWishes } from './components/FinalWishes';
import { RevealStage } from './components/RevealStage';
import { StartOverlay } from './components/StartOverlay';
import { AudioEngine } from './experience/AudioEngine';
import { PHOTO_PATHS } from './experience/config';
import { createShowEngine } from './experience/createEngine';
import { isRevealPhase, ShowDirector } from './experience/Director';
import { readDeviceProfile, type DeviceProfile } from './experience/quality';
import type { DirectorState, StagePhase } from './experience/types';

function createInitialState(profile: DeviceProfile): DirectorState {
  return {
    phase: 'intro',
    revealActive: false,
    photoIndex: 0,
    started: false,
    running: false,
    soundOn: true,
    reducedMotion: profile.reducedMotion,
    engineKind: null,
    quality: null,
    wishStage: 0,
  };
}

function StaticFallback() {
  return (
    <main className="experience experience--static" data-phase="static-fallback">
      <div className="sky" aria-hidden="true" />
      <div className="horizon" aria-hidden="true" />
      <div className="vignette" aria-hidden="true" />
      <section className="static-fallback">
        <p className="static-fallback__eyebrow">A little birthday surprise</p>
        <h1 className="static-fallback__title">HAPPY BIRTHDAY</h1>
        <p className="static-fallback__name">SUP</p>
        <p className="static-fallback__line">
          Keep a little wonder in your heart, a little sparkle in your eyes, and never stop being you.
        </p>
        <p className="static-fallback__line">
          The fireworks may fade, but may the happiness of today stay with you long after.
        </p>
        <p className="static-fallback__small">
          This browser could not start the animated show. Try a current browser with WebGL or Canvas enabled.
        </p>
      </section>
      <div className="grain" aria-hidden="true" />
    </main>
  );
}

export default function App() {
  const [profile] = useState<DeviceProfile>(() => readDeviceProfile());
  const [state, setState] = useState<DirectorState>(() => createInitialState(profile));
  const [assetsReady, setAssetsReady] = useState(false);
  const [fatal, setFatal] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const directorRef = useRef<ShowDirector | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const audio = new AudioEngine();
    // Start fetching/decoding audio immediately so the first click is instant.
    void audio.prepare();

    let engine: ReturnType<typeof createShowEngine>['engine'] | null = null;
    try {
      const choice = createShowEngine(canvas, profile);
      engine = choice.engine;
    } catch (error) {
      console.error('No renderer could be started for the show.', error);
      audio.destroy();
      setFatal(true);
      return;
    }

    engine.start();
    const director = new ShowDirector(engine, audio, {
      initialSoundOn: true,
      reducedMotion: profile.reducedMotion,
      onStateChange: setState,
    });
    directorRef.current = director;
    director.installDebugGlobal();

    let cancelled = false;
    void Promise.all(
      PHOTO_PATHS.map(
        (src) =>
          new Promise<void>((resolve) => {
            const image = new Image();
            image.decoding = 'async';
            image.onload = () => resolve();
            image.onerror = () => resolve();
            image.src = src;
          }),
      ),
    ).then(() => {
      if (!cancelled) setAssetsReady(true);
    });

    return () => {
      cancelled = true;
      directorRef.current = null;
      director.dispose();
      audio.destroy();
      engine?.destroy();
      if (import.meta.env.DEV) {
        delete (window as unknown as { __SURPRISE_DEBUG__?: unknown }).__SURPRISE_DEBUG__;
      }
    };
  }, [profile]);

  const handleBegin = useCallback(() => {
    void directorRef.current?.begin();
  }, []);

  const handleReplay = useCallback(() => {
    directorRef.current?.restart();
  }, []);

  if (fatal) return <StaticFallback />;

  const revealPhase = isRevealPhase(state.phase) ? (state.phase as StagePhase) : null;
  const showPhotoScrim = state.phase === 'photo' && state.revealActive;

  return (
    <main
      className={`experience${state.phase === 'wishes' ? ' is-wishes' : ''}`}
      data-phase={state.phase}
      data-started={state.started ? 'true' : 'false'}
      data-reveal-active={state.revealActive ? 'true' : 'false'}
      data-photo-index={state.photoIndex}
      data-wish-stage={state.wishStage}
      data-engine={state.engineKind ?? 'none'}
      data-quality={state.quality ?? 'none'}
      data-assets-ready={assetsReady ? 'true' : 'false'}
      data-reduced-motion={state.reducedMotion ? 'true' : 'false'}
    >
      <div className="sky" aria-hidden="true" />
      <canvas ref={canvasRef} className="fireworks-canvas" aria-hidden="true" />
      <div className="horizon" aria-hidden="true" />
      <div className="vignette" aria-hidden="true" />
      <div className={`photo-scrim${showPhotoScrim ? ' is-visible' : ''}`} aria-hidden="true" />

      <div className="stage">
        {revealPhase ? (
          <RevealStage
            key={`${revealPhase}-${revealPhase === 'photo' ? state.photoIndex : 0}`}
            phase={revealPhase}
            active={state.revealActive}
            photoIndex={state.photoIndex}
            reducedMotion={state.reducedMotion}
          />
        ) : null}
        {state.phase === 'wishes' ? <FinalWishes wishStage={state.wishStage} onReplay={handleReplay} /> : null}
      </div>

      <div className="grain" aria-hidden="true" />

      <StartOverlay started={state.started} reducedMotion={state.reducedMotion} onBegin={handleBegin} />
    </main>
  );
}
