import { useCallback, useRef, useState } from 'react';
import { ArrowIcon, StarDiamond } from './Icons';

interface StartOverlayProps {
  started: boolean;
  reducedMotion: boolean;
  onBegin: () => void;
}

export function StartOverlay({ started, reducedMotion, onBegin }: StartOverlayProps) {
  const [launching, setLaunching] = useState(false);
  const buttonRef = useRef<HTMLButtonElement>(null);

  const handleClick = useCallback(() => {
    if (launching) return;
    setLaunching(true);
    onBegin();
  }, [launching, onBegin]);

  return (
    <section
      className={`start-overlay${started ? ' is-leaving' : ''}`}
      aria-label="A little birthday surprise"
      aria-hidden={started}
      data-testid="start-overlay"
    >
      <div className="start-overlay__veil" aria-hidden="true" />
      <div className="start-overlay__content">
        <p className="start-overlay__eyebrow">
          <span className="start-overlay__line" aria-hidden="true" />
          <StarDiamond size={9} />
          <span>A little birthday surprise</span>
          <StarDiamond size={9} />
          <span className="start-overlay__line" aria-hidden="true" />
        </p>

        <h1 className="start-overlay__title">
          <span className="start-overlay__for">for</span>
          <span className="start-overlay__name">SUP</span>
        </h1>

        <p className="start-overlay__lede">
          A quiet sky, a few fireworks, and a little something made only for you.
        </p>

        <button
          ref={buttonRef}
          type="button"
          className="start-button"
          onClick={handleClick}
          disabled={launching || started}
          tabIndex={started ? -1 : 0}
          data-testid="start-button"
        >
          <span className="start-button__glow" aria-hidden="true" />
          <span className="start-button__label">{launching ? 'Lighting the fuse' : 'Begin the surprise'}</span>
          <ArrowIcon size={17} className="start-button__arrow" />
        </button>

        <p className="start-overlay__note">Best with sound on · turn the lights down · headphones welcome</p>
        {reducedMotion ? (
          <p className="start-overlay__note start-overlay__note--motion">
            Reduced motion is on, so the show will unfold more gently.
          </p>
        ) : null}
      </div>
    </section>
  );
}
