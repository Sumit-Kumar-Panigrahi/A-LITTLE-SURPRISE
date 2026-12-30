import { Canvas2DShowEngine } from './fallback/Canvas2DShowEngine';
import { detectWebGLSupport, type DeviceProfile } from './quality';
import { ThreeShowEngine } from './three/ThreeShowEngine';
import type { ShowEngine, ShowEngineOptions } from './types';

export interface EngineChoice {
  engine: ShowEngine;
  attemptedWebGL: boolean;
}

export function createShowEngine(canvas: HTMLCanvasElement, profile: DeviceProfile): EngineChoice {
  const options: ShowEngineOptions = {
    canvas,
    quality: profile.quality,
    reducedMotion: profile.reducedMotion,
    timeScale: profile.timeScale,
  };

  if (!profile.prefer2d && detectWebGLSupport()) {
    try {
      return { engine: new ThreeShowEngine(options), attemptedWebGL: true };
    } catch (error) {
      console.warn('WebGL renderer could not start; using the Canvas 2D fallback.', error);
    }
  }

  return { engine: new Canvas2DShowEngine(options), attemptedWebGL: false };
}
