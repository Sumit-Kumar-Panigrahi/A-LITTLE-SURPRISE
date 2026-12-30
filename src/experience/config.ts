import type { FireworkSpec, PaletteName, PatternName } from './types';

export const PHOTO_COUNT = 5;

export const PHOTO_PATHS = Array.from(
  { length: PHOTO_COUNT },
  (_, index) => `/photos/photo-0${index + 1}.jpg`,
);

export const AUDIO_PATHS = {
  ambience: '/audio/night-ambience.wav',
  launch: '/audio/rocket-launch.wav',
  boom: '/audio/explosion-boom.wav',
  boomLarge: '/audio/explosion-large.wav',
  crackle: '/audio/crackle-glitter.wav',
  sizzle: '/audio/willow-sizzle.wav',
} as const;

export type AudioKey = keyof typeof AUDIO_PATHS;

export const DEFAULT_CRACKLE_DELAY = 0.82;

/** Gentle, art-directed variation so two shells of the same pattern never feel identical. */
export const PATTERN_DEFAULTS: Record<
  PatternName,
  { palette: PaletteName; scale: number; sizzle: boolean }
> = {
  dahlia: { palette: 'gold', scale: 1.08, sizzle: false },
  chrysanthemum: { palette: 'gold', scale: 1.0, sizzle: false },
  peony: { palette: 'champagne', scale: 1.0, sizzle: false },
  willow: { palette: 'amber', scale: 1.0, sizzle: true },
  crossette: { palette: 'amber', scale: 1.0, sizzle: false },
  ring: { palette: 'gold', scale: 1.0, sizzle: false },
  doubleRing: { palette: 'rose', scale: 1.04, sizzle: false },
  palm: { palette: 'gold', scale: 1.05, sizzle: true },
  strobe: { palette: 'champagne', scale: 1.0, sizzle: true },
};

const BASE_SPEC: Omit<FireworkSpec, 'target' | 'riseTime' | 'pattern'> = {};

/** The complete show, in order. All coordinates are normalised (-1..1). */
export const SHOW_SPECS = {
  happyBirthday: {
    ...BASE_SPEC,
    id: 'happy-birthday',
    target: { x: 0.0, y: 0.3 },
    riseTime: 1.86,
    pattern: 'dahlia',
    palette: 'gold',
    scale: 1.13,
    crackle: true,
    crackleDelay: 0.95,
    gain: 1.0,
  },
  sup: {
    ...BASE_SPEC,
    id: 'sup',
    target: { x: 0.0, y: 0.34 },
    riseTime: 1.9,
    pattern: 'chrysanthemum',
    palette: 'gold',
    scale: 1.2,
    crackle: true,
    crackleDelay: 0.9,
    gain: 1.0,
  },
  photos: [
    {
      ...BASE_SPEC,
      id: 'photo-1',
      target: { x: -0.13, y: 0.45 },
      riseTime: 1.72,
      pattern: 'chrysanthemum',
      palette: 'gold',
      scale: 1.06,
      crackle: false,
      gain: 0.94,
    },
    {
      ...BASE_SPEC,
      id: 'photo-2',
      target: { x: 0.14, y: 0.48 },
      riseTime: 1.68,
      pattern: 'peony',
      palette: 'champagne',
      scale: 1.12,
      crackle: true,
      crackleDelay: 0.78,
      gain: 0.94,
    },
    {
      ...BASE_SPEC,
      id: 'photo-3',
      target: { x: -0.11, y: 0.47 },
      riseTime: 1.76,
      pattern: 'crossette',
      palette: 'amber',
      scale: 1.08,
      crackle: true,
      crackleDelay: 0.66,
      gain: 0.94,
    },
    {
      ...BASE_SPEC,
      id: 'photo-4',
      target: { x: 0.12, y: 0.5 },
      riseTime: 1.74,
      pattern: 'willow',
      palette: 'amber',
      scale: 1.08,
      crackle: false,
      sizzle: true,
      gain: 0.94,
    },
    {
      ...BASE_SPEC,
      id: 'photo-5',
      target: { x: -0.03, y: 0.48 },
      riseTime: 1.7,
      pattern: 'doubleRing',
      palette: 'rose',
      scale: 1.08,
      crackle: true,
      crackleDelay: 0.92,
      gain: 0.96,
    },
  ] satisfies FireworkSpec[],
} as const;

export const TIMING = {
  openingPause: 2.45,
  happyHold: 4.75,
  supHold: 4.95,
  photoHold: 5.15,
  textExit: 0.85,
  sceneGap: 0.62,
  photoFadeOut: 0.86,
  photoGap: 0.28,
  postFinalePhotoGap: 0.85,
  finaleLeadIn: 0.25,
  finaleVisibleTail: 4.9,
  finaleTotal: 23.8,
  wishesLineDelay: 1.15,
  wishesLineGap: 3.1,
  wishesGreetingGap: 2.9,
  wishesReplayGap: 1.35,
  replayHold: 1.6,
} as const;

export const PALETTE_HEX: Record<PaletteName, string[]> = {
  gold: ['#ffc56a', '#ffe0a3', '#fff1d6', '#ffae52'],
  champagne: ['#ffe8c2', '#fff5e4', '#f7d59a', '#ffd27a'],
  amber: ['#ffb04d', '#ff9138', '#ffd187', '#ffe1ae'],
  rose: ['#e8a38f', '#f3c1a9', '#ffe4c4', '#ffc16d'],
  silver: ['#fff3dc', '#e9ebf2', '#ffe0a8', '#ffd592'],
  mixed: ['#ffc56a', '#ffe8c2', '#ffad4d', '#e8a38f', '#fff3df'],
};

type FinaleInput = Omit<FireworkSpec, 'id' | 'isFinale'>;

export interface FinaleShot {
  at: number;
  spec: FireworkSpec;
}

function finaleShot(at: number, id: string, input: FinaleInput): FinaleShot {
  return {
    at,
    spec: {
      ...input,
      id: `finale-${id}`,
      isFinale: true,
      gain: 1,
    },
  };
}

/**
 * Grand finale choreography (25 shells, five visual crescendos).
 * `at` is the ignition time in seconds from the start of the finale.
 */
export const FINALE_SHOTS: FinaleShot[] = [
  // Opening pair — two shells rise from opposite sides and unfold together.
  finaleShot(0.0, 'open-left', {
    target: { x: -0.31, y: 0.3 },
    riseTime: 1.55,
    pattern: 'chrysanthemum',
    palette: 'gold',
    scale: 1.08,
    crackle: true,
    crackleDelay: 0.86,
  }),
  finaleShot(0.12, 'open-right', {
    target: { x: 0.31, y: 0.26 },
    riseTime: 1.68,
    pattern: 'peony',
    palette: 'champagne',
    scale: 1.08,
  }),
  // First crescendo — a huge golden dahlia in the centre.
  finaleShot(2.05, 'first-dahlia', {
    target: { x: 0.0, y: 0.5 },
    riseTime: 1.52,
    pattern: 'dahlia',
    palette: 'mixed',
    scale: 1.12,
    crackle: true,
    crackleDelay: 0.95,
  }),
  // Twin palms fan the width of the sky.
  finaleShot(2.9, 'palm-left', {
    target: { x: -0.56, y: 0.22 },
    riseTime: 1.56,
    pattern: 'palm',
    palette: 'amber',
    scale: 1.0,
  }),
  finaleShot(2.96, 'palm-right', {
    target: { x: 0.56, y: 0.22 },
    riseTime: 1.62,
    pattern: 'palm',
    palette: 'gold',
    scale: 1.0,
  }),
  // Rose-gold double ring, then amber crossettes.
  finaleShot(4.3, 'rose-rings', {
    target: { x: -0.1, y: 0.24 },
    riseTime: 1.44,
    pattern: 'doubleRing',
    palette: 'rose',
    scale: 1.06,
    crackle: true,
    crackleDelay: 0.9,
  }),
  finaleShot(5.05, 'crossette', {
    target: { x: 0.2, y: 0.45 },
    riseTime: 1.46,
    pattern: 'crossette',
    palette: 'amber',
    scale: 1.05,
    crackle: true,
    crackleDelay: 0.68,
  }),
  // Second wave — peony, willow and amber chrysanthemum.
  finaleShot(6.2, 'wave-peony', {
    target: { x: -0.43, y: 0.48 },
    riseTime: 1.56,
    pattern: 'peony',
    palette: 'champagne',
    scale: 1.1,
  }),
  finaleShot(6.2, 'wave-willow', {
    target: { x: 0.02, y: 0.55 },
    riseTime: 1.64,
    pattern: 'willow',
    palette: 'gold',
    scale: 1.06,
    sizzle: true,
  }),
  finaleShot(6.2, 'wave-amber', {
    target: { x: 0.45, y: 0.4 },
    riseTime: 1.5,
    pattern: 'chrysanthemum',
    palette: 'amber',
    scale: 1.06,
  }),
  // Low strobe pair.
  finaleShot(8.15, 'strobe-left', {
    target: { x: -0.58, y: 0.2 },
    riseTime: 1.5,
    pattern: 'strobe',
    palette: 'champagne',
    scale: 1.02,
    sizzle: true,
  }),
  finaleShot(8.15, 'strobe-right', {
    target: { x: 0.58, y: 0.2 },
    riseTime: 1.56,
    pattern: 'strobe',
    palette: 'silver',
    scale: 1.02,
    sizzle: true,
  }),
  // Third crescendo — giant centre dahlia.
  finaleShot(9.15, 'centre-dahlia', {
    target: { x: 0.02, y: 0.43 },
    riseTime: 1.46,
    pattern: 'dahlia',
    palette: 'gold',
    scale: 1.16,
    crackle: true,
    crackleDelay: 1.0,
  }),
  // Twin cascading willows.
  finaleShot(10.45, 'willow-left', {
    target: { x: -0.31, y: 0.55 },
    riseTime: 1.68,
    pattern: 'willow',
    palette: 'amber',
    scale: 1.1,
    sizzle: true,
  }),
  finaleShot(10.45, 'willow-right', {
    target: { x: 0.32, y: 0.52 },
    riseTime: 1.74,
    pattern: 'willow',
    palette: 'gold',
    scale: 1.1,
    sizzle: true,
  }),
  // High trio.
  finaleShot(12.2, 'trio-crossette', {
    target: { x: -0.37, y: 0.32 },
    riseTime: 1.46,
    pattern: 'crossette',
    palette: 'mixed',
    scale: 1.0,
    crackle: true,
    crackleDelay: 0.68,
  }),
  finaleShot(12.2, 'trio-peony', {
    target: { x: 0.0, y: 0.58 },
    riseTime: 1.5,
    pattern: 'peony',
    palette: 'champagne',
    scale: 1.14,
    crackle: true,
    crackleDelay: 0.8,
  }),
  finaleShot(12.2, 'trio-dahlia', {
    target: { x: 0.37, y: 0.32 },
    riseTime: 1.46,
    pattern: 'dahlia',
    palette: 'gold',
    scale: 1.02,
  }),
  // Fourth crescendo — five-shell fan across the whole sky.
  finaleShot(13.95, 'volley-willow-l', {
    target: { x: -0.58, y: 0.46 },
    riseTime: 1.52,
    pattern: 'willow',
    palette: 'amber',
    scale: 1.12,
    sizzle: true,
  }),
  finaleShot(13.95, 'volley-chrys', {
    target: { x: -0.29, y: 0.56 },
    riseTime: 1.44,
    pattern: 'chrysanthemum',
    palette: 'champagne',
    scale: 1.1,
    crackle: true,
    crackleDelay: 0.8,
  }),
  finaleShot(13.95, 'volley-dahlia', {
    target: { x: 0.0, y: 0.44 },
    riseTime: 1.48,
    pattern: 'dahlia',
    palette: 'gold',
    scale: 1.22,
    crackle: true,
    crackleDelay: 0.95,
  }),
  finaleShot(13.95, 'volley-peony', {
    target: { x: 0.29, y: 0.56 },
    riseTime: 1.44,
    pattern: 'peony',
    palette: 'amber',
    scale: 1.12,
  }),
  finaleShot(13.95, 'volley-rings', {
    target: { x: 0.58, y: 0.46 },
    riseTime: 1.56,
    pattern: 'doubleRing',
    palette: 'rose',
    scale: 1.12,
    crackle: true,
    crackleDelay: 0.9,
  }),
  // Final farewell pair.
  finaleShot(16.05, 'farewell-palm', {
    target: { x: -0.17, y: 0.34 },
    riseTime: 1.38,
    pattern: 'palm',
    palette: 'mixed',
    scale: 1.02,
    crackle: true,
    crackleDelay: 0.72,
  }),
  finaleShot(16.05, 'farewell-crossette', {
    target: { x: 0.19, y: 0.38 },
    riseTime: 1.42,
    pattern: 'crossette',
    palette: 'gold',
    scale: 1.0,
    crackle: true,
    crackleDelay: 0.66,
  }),
];
