import type { CSSProperties } from 'react';
import { ReplayIcon, StarDiamond } from './Icons';

interface FinalWishesProps {
  wishStage: 0 | 1 | 2 | 3 | 4;
  onReplay: () => void;
}

interface Mote {
  x: number;
  y: number;
  size: number;
  duration: number;
  delay: number;
  drift: number;
  dim?: boolean;
}

const MOTES: Mote[] = [
  { x: 8, y: 68, size: 4, duration: 11, delay: 0, drift: -38 },
  { x: 17, y: 34, size: 2.6, duration: 13, delay: 2.4, drift: -28, dim: true },
  { x: 25, y: 82, size: 3.2, duration: 12, delay: 4.1, drift: -46, dim: true },
  { x: 34, y: 18, size: 3.8, duration: 10.5, delay: 1.2, drift: -32 },
  { x: 44, y: 90, size: 2.6, duration: 14, delay: 5.6, drift: -42, dim: true },
  { x: 56, y: 12, size: 3.4, duration: 12.4, delay: 3.3, drift: -30 },
  { x: 65, y: 78, size: 4.4, duration: 11.6, delay: 0.8, drift: -48 },
  { x: 73, y: 28, size: 2.8, duration: 13.4, delay: 4.8, drift: -34, dim: true },
  { x: 82, y: 64, size: 3.8, duration: 12.8, delay: 2.0, drift: -40 },
  { x: 91, y: 22, size: 3, duration: 14.2, delay: 6.2, drift: -26, dim: true },
  { x: 13, y: 56, size: 2.4, duration: 15, delay: 7.4, drift: -22, dim: true },
  { x: 89, y: 84, size: 2.6, duration: 13.8, delay: 1.9, drift: -30, dim: true },
];

function moteStyle(mote: Mote): CSSProperties {
  return {
    '--x': `${mote.x}%`,
    '--y': `${mote.y}%`,
    '--size': `${mote.size}px`,
    '--duration': `${mote.duration}s`,
    '--delay': `${mote.delay}s`,
    '--drift': `${mote.drift}px`,
  } as CSSProperties;
}

export function FinalWishes({ wishStage, onReplay }: FinalWishesProps) {
  const shown = (stage: number) => (wishStage >= stage ? ' is-visible' : '');
  const replayReady = wishStage >= 4;

  return (
    <section className="wishes" aria-label="Birthday wishes" data-wish-stage={wishStage}>
      <div className="wishes__motes" aria-hidden="true">
        {MOTES.map((mote, index) => (
          <i
            key={index}
            className={`wishes__mote${mote.dim ? ' wishes__mote--dim' : ''}`}
            style={moteStyle(mote)}
          />
        ))}
      </div>

      <div className="wishes__content">
        <div className={`wishes__mark${shown(1)}`} aria-hidden="true">
          <span />
          <StarDiamond size={11} />
          <span />
        </div>

        <p className={`wishes__line wishes__line--one${shown(1)}`}>
          Keep a little <em>wonder</em> in your heart, a little <em>sparkle</em> in your eyes, and never stop
          being you.
        </p>

        <p className={`wishes__line wishes__line--two${shown(2)}`}>
          The fireworks may fade, but may the happiness of today stay with you <em>long after</em>.
        </p>

        <p className={`wishes__greeting${shown(3)}`}>
          <span className="wishes__happy">Happy Birthday,</span>{' '}
          <span className="wishes__name">SUP</span>
          <span className="wishes__dot">.</span>
        </p>

        <button
          type="button"
          className={`replay-button${shown(4)}`}
          onClick={onReplay}
          disabled={!replayReady}
          tabIndex={replayReady ? 0 : -1}
          aria-label="Replay the birthday surprise from the beginning"
          data-testid="replay-button"
        >
          <ReplayIcon size={17} />
          <span>Replay the surprise</span>
        </button>
      </div>
    </section>
  );
}
