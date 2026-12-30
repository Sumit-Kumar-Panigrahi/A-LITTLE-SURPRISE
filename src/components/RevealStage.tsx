import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import gsap from 'gsap';
import { PHOTO_PATHS } from '../experience/config';
import type { StagePhase } from '../experience/types';
import { StarDiamond } from './Icons';

interface RevealStageProps {
  phase: StagePhase;
  active: boolean;
  photoIndex: number;
  reducedMotion: boolean;
}

interface Sparkle {
  x: number;
  y: number;
  size: number;
  duration: number;
  delay: number;
  drift: number;
  star?: boolean;
  dim?: boolean;
}

const SPARKLES: Sparkle[] = [
  { x: 7, y: 34, size: 5, duration: 3.2, delay: 0.1, drift: -12, star: true },
  { x: 15, y: 18, size: 3, duration: 2.8, delay: 0.9, drift: -9, dim: true },
  { x: 23, y: 8, size: 4, duration: 3.8, delay: 0.4, drift: -10, star: true },
  { x: 34, y: 76, size: 3.4, duration: 3.1, delay: 1.2, drift: -8, dim: true },
  { x: 43, y: 90, size: 4.6, duration: 4.2, delay: 0.2, drift: -11, star: true },
  { x: 55, y: 94, size: 3, duration: 2.9, delay: 1.5, drift: -9, dim: true },
  { x: 66, y: 84, size: 5, duration: 3.6, delay: 0.7, drift: -12, star: true },
  { x: 77, y: 70, size: 3, duration: 2.7, delay: 0.0, drift: -8, dim: true },
  { x: 89, y: 52, size: 4, duration: 3.4, delay: 1.1, drift: -10, star: true },
  { x: 94, y: 36, size: 2.8, duration: 3.0, delay: 0.55, drift: -7, dim: true },
  { x: 84, y: 20, size: 4.6, duration: 3.9, delay: 0.3, drift: -11, star: true },
  { x: 70, y: 8, size: 3.2, duration: 2.9, delay: 1.4, drift: -9, dim: true },
  { x: 52, y: 4, size: 4, duration: 3.5, delay: 0.85, drift: -10, star: true },
  { x: 36, y: 6, size: 2.6, duration: 3.0, delay: 0.15, drift: -8, dim: true },
  { x: 18, y: 54, size: 2.6, duration: 2.8, delay: 1.8, drift: -7, dim: true },
  { x: 82, y: 44, size: 2.4, duration: 3.2, delay: 2.1, drift: -6, dim: true },
  { x: 31, y: 30, size: 2.4, duration: 3.4, delay: 1.6, drift: -6, dim: true },
  { x: 63, y: 64, size: 2.6, duration: 3.1, delay: 2.3, drift: -7, dim: true },
];

function styleForSparkle(sparkle: Sparkle): CSSProperties {
  return {
    '--x': `${sparkle.x}%`,
    '--y': `${sparkle.y}%`,
    '--size': `${sparkle.size}px`,
    '--duration': `${sparkle.duration}s`,
    '--delay': `${sparkle.delay}s`,
    '--drift': `${sparkle.drift}px`,
  } as CSSProperties;
}

export function RevealStage({ phase, active, photoIndex, reducedMotion }: RevealStageProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const [imageFailed, setImageFailed] = useState(false);

  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const q = gsap.utils.selector(root);
    const timeline = gsap.timeline({ defaults: { ease: 'power3.out' } });

    if (active) {
      gsap.set(root, { autoAlpha: 1, y: 0, scale: 1, filter: 'blur(0px)' });

      if (phase === 'happy-birthday') {
        const star = q('.birthday__star');
        const starLine = q('.birthday__star-line');
        const happy = q('.birthday__word--happy');
        const birthday = q('.birthday__word--birthday');

        if (reducedMotion) {
          gsap.set([star, starLine, happy, birthday], { autoAlpha: 0, clearProps: 'transform,filter' });
          timeline
            .to(happy, { autoAlpha: 1, duration: 0.5, ease: 'power2.out' }, 0.1)
            .to(birthday, { autoAlpha: 1, duration: 0.7, ease: 'power2.out' }, 0.25)
            .to([star, starLine], { autoAlpha: 1, duration: 0.5, ease: 'power2.out' }, 0);
        } else {
          gsap.set(star, { autoAlpha: 0, scale: 0.35, rotation: -40 });
          gsap.set(starLine, { autoAlpha: 0, scaleX: 0.25 });
          gsap.set(happy, { autoAlpha: 0, letterSpacing: '0.9em', y: 8, filter: 'blur(10px)' });
          gsap.set(birthday, { autoAlpha: 0, y: 30, scale: 1.06, filter: 'blur(16px)' });

          timeline
            .to(star, { autoAlpha: 1, scale: 1, rotation: 0, duration: 1.0 }, 0)
            .to(starLine, { autoAlpha: 1, scaleX: 1, duration: 1.0 }, 0.1)
            .to(happy, { autoAlpha: 1, letterSpacing: '0.62em', y: 0, filter: 'blur(0px)', duration: 1.35 }, 0.08)
            .to(
              birthday,
              { autoAlpha: 1, y: 0, scale: 1, filter: 'blur(0px)', duration: 1.55 },
              0.2,
            );
        }
      } else if (phase === 'sup') {
        const name = q('.sup__name');
        const field = q('.sup__sparkle-field');
        const halo = q('.sup__halo');

        if (reducedMotion) {
          gsap.set([name, field, halo], { autoAlpha: 0 });
          timeline
            .to(name, { autoAlpha: 1, duration: 0.6, ease: 'power2.out' }, 0.1)
            .to(halo, { autoAlpha: 0.8, duration: 0.8, ease: 'power2.out' }, 0.1)
            .to(field, { autoAlpha: 0.7, duration: 0.8, ease: 'power2.out' }, 0.5);
        } else {
          gsap.set(name, { autoAlpha: 0, y: 24, scale: 1.1, rotation: -1.6, filter: 'blur(20px)' });
          gsap.set(field, { autoAlpha: 0 });
          gsap.set(halo, { autoAlpha: 0, scale: 0.7 });

          timeline
            .to(halo, { autoAlpha: 1, scale: 1, duration: 2.2, ease: 'power2.out' }, 0)
            .to(
              name,
              { autoAlpha: 1, y: 0, scale: 1, rotation: 0, filter: 'blur(0px)', duration: 1.8 },
              0.06,
            )
            .to(field, { autoAlpha: 1, duration: 1.4, ease: 'power2.out' }, 0.45);
        }
      } else {
        const frame = q('.photo-frame');
        const caption = q('.photo-frame__caption');
        if (reducedMotion) {
          gsap.set(root, { autoAlpha: 0 });
          gsap.set(frame, { y: 0, scale: 1, filter: 'blur(0px)' });
          gsap.set(caption, { autoAlpha: 0 });
          timeline
            .to(root, { autoAlpha: 1, duration: 0.6, ease: 'power2.out' }, 0.02)
            .to(caption, { autoAlpha: 1, duration: 0.5, ease: 'power2.out' }, 0.3);
        } else {
          gsap.set(frame, {
            autoAlpha: 0,
            y: 28,
            scale: 1.045,
            filter: 'blur(14px)',
            transformOrigin: '50% 50%',
          });
          gsap.set(caption, { autoAlpha: 0, y: 5 });
          timeline
            .to(
              frame,
              { autoAlpha: 1, y: 0, scale: 1, filter: 'blur(0px)', duration: 1.12, ease: 'power3.out' },
              0.02,
            )
            .to(caption, { autoAlpha: 1, y: 0, duration: 0.7, ease: 'power2.out' }, 0.48);
        }
      }
    } else if (reducedMotion) {
      timeline.to(root, { autoAlpha: 0, duration: 0.4, ease: 'power2.in' });
    } else {
      const distance = phase === 'photo' ? -12 : -10;
      timeline.to(root, {
        autoAlpha: 0,
        y: distance,
        scale: phase === 'photo' ? 0.985 : 0.992,
        filter: 'blur(8px)',
        duration: phase === 'photo' ? 0.86 : 0.85,
        ease: 'power2.in',
      });
    }

    return () => {
      timeline.kill();
    };
  }, [phase, active, photoIndex, reducedMotion]);

  return (
    <div
      ref={rootRef}
      className={`reveal-layer reveal-layer--${phase}`}
      data-reveal-phase={phase}
      data-reveal-active={active ? 'true' : 'false'}
    >
      {phase === 'happy-birthday' && (
        <h2 className="birthday" aria-label="Happy Birthday">
          <span className="birthday__halo" aria-hidden="true" />
          <span className="birthday__star" aria-hidden="true">
            <svg viewBox="0 0 40 40" focusable="false">
              <path d="M20 1.5c1.3 10.4 7.1 16.2 18.5 18.5C27.1 21.3 21.3 27.1 20 38.5 18.7 27.1 12.9 21.3 1.5 20 12.9 18.7 18.7 12.9 20 1.5Z" />
            </svg>
          </span>
          <span className="birthday__star-line" aria-hidden="true" />
          <span className="birthday__word birthday__word--happy" aria-hidden="true">
            HAPPY
          </span>
          <span className="birthday__word birthday__word--birthday" aria-hidden="true">
            BIRTHDAY
          </span>
          <span className="birthday__rule" aria-hidden="true">
            <i />
          </span>
        </h2>
      )}

      {phase === 'sup' && (
        <div className="sup" role="heading" aria-level={2} aria-label="SUP">
          <span className="sup__halo" aria-hidden="true" />
          <span className="sup__name" aria-hidden="true">
            SUP
          </span>
          <span className="sup__sparkle-field" aria-hidden="true">
            {SPARKLES.map((sparkle, index) => (
              <i
                key={index}
                className={`sup__sparkle${sparkle.star ? ' sup__sparkle--star' : ''}${sparkle.dim ? ' sup__sparkle--dim' : ''}`}
                style={styleForSparkle(sparkle)}
              />
            ))}
          </span>
        </div>
      )}

      {phase === 'photo' && (
        <figure className="photo-reveal" aria-label={`A birthday memory, number ${photoIndex} of 5`}>
          <div className="photo-frame">
            <div className="photo-frame__mat">
              <span className="photo-frame__corner photo-frame__corner--tl" aria-hidden="true" />
              <span className="photo-frame__corner photo-frame__corner--tr" aria-hidden="true" />
              <span className="photo-frame__corner photo-frame__corner--bl" aria-hidden="true" />
              <span className="photo-frame__corner photo-frame__corner--br" aria-hidden="true" />
              <div className="photo-frame__window">
                {imageFailed ? (
                  <div className="photo-frame__fallback" role="img" aria-label={`Placeholder frame for memory ${photoIndex} of 5`}>
                    <StarDiamond size={12} className="photo-frame__fallback-star" />
                    <span className="photo-frame__fallback-label">
                      Memory {String(photoIndex).padStart(2, '0')}
                    </span>
                    <span className="photo-frame__fallback-note">A treasured moment lives here</span>
                  </div>
                ) : (
                  <img
                    className="photo-frame__image"
                    src={PHOTO_PATHS[photoIndex - 1]}
                    alt={`A favourite memory for this birthday, photograph ${photoIndex}`}
                    draggable={false}
                    decoding="async"
                    onError={() => setImageFailed(true)}
                  />
                )}
              </div>
              <figcaption className="photo-frame__caption" aria-hidden="true">
                <span className="photo-frame__tick" />
                <span>
                  Memory {String(photoIndex).padStart(2, '0')} <i>/</i> 05
                </span>
                <span className="photo-frame__tick" />
              </figcaption>
            </div>
          </div>
        </figure>
      )}
    </div>
  );
}
