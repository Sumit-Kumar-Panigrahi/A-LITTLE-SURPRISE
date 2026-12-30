import type { QualitySettings, QualityTier } from './types';

const PRESETS: Record<QualityTier, Omit<QualitySettings, 'tier'>> = {
  high: {
    capacity: 38000,
    starScale: 1,
    trailRateScale: 1,
    maxDpr: 2,
    starCount: 1100,
    smokeScale: 1,
    cloudOctaves: 5,
    shootingStars: true,
  },
  medium: {
    capacity: 24000,
    starScale: 0.78,
    trailRateScale: 0.85,
    maxDpr: 1.6,
    starCount: 760,
    smokeScale: 0.8,
    cloudOctaves: 4,
    shootingStars: true,
  },
  low: {
    capacity: 13500,
    starScale: 0.56,
    trailRateScale: 0.66,
    maxDpr: 1.3,
    starCount: 460,
    smokeScale: 0.55,
    cloudOctaves: 3,
    shootingStars: false,
  },
};

export interface DeviceProfile {
  reducedMotion: boolean;
  quality: QualitySettings;
  prefer2d: boolean;
  timeScale: number;
}

export function readDeviceProfile(): DeviceProfile {
  const params = new URLSearchParams(window.location.search);
  const reducedMotion =
    window.matchMedia('(prefers-reduced-motion: reduce)').matches ||
    params.get('motion') === 'reduce';

  const coarse = window.matchMedia('(pointer: coarse)').matches;
  const cores = navigator.hardwareConcurrency ?? 8;
  const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8;
  const narrow = Math.min(window.innerWidth, window.innerHeight) < 600;
  const shortSide = Math.min(window.innerWidth, window.innerHeight);

  let tier: QualityTier = 'high';
  if (coarse || narrow || shortSide < 700) {
    tier = cores >= 8 && memory >= 6 && !narrow ? 'medium' : 'low';
  } else if (cores <= 4 || memory <= 4) {
    tier = 'medium';
  }

  const override = params.get('quality');
  if (override === 'low' || override === 'medium' || override === 'high') {
    tier = override;
  }
  if (reducedMotion && !override) {
    tier = tier === 'high' ? 'medium' : tier;
  }

  const quality: QualitySettings = { tier, ...PRESETS[tier] };
  const prefer2d = params.get('renderer') === '2d';
  const requestedSpeed = Number(params.get('speed'));
  const timeScale =
    import.meta.env.DEV && Number.isFinite(requestedSpeed) && requestedSpeed > 0
      ? Math.min(16, Math.max(0.25, requestedSpeed))
      : 1;

  return { reducedMotion, quality, prefer2d, timeScale };
}

export function detectWebGLSupport(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const context =
      canvas.getContext('webgl2', { failIfMajorPerformanceCaveat: false }) ||
      canvas.getContext('webgl', { failIfMajorPerformanceCaveat: false });
    if (!context) return false;
    const lose = context.getExtension('WEBGL_lose_context');
    lose?.loseContext();
    return true;
  } catch {
    return false;
  }
}
