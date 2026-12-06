import { useLayoutEffect, useRef } from 'react';
import { CardView } from './CardView';
import type { CardRef } from '../../core/cards';
import { buildFlightFrames, planFlight, type Point } from '../motion';

export interface CardFlightSpec {
  card: CardRef | null;
  from: Point;
  to: Point;
  width: number;
  height: number;
  back?: boolean;
  flip?: boolean;
  durationMs?: number;
  delayMs?: number;
  arc?: number;
}

export function CardFlight({ spec, onDone }: { spec: CardFlightSpec; onDone: () => void }) {
  const hostRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const host = hostRef.current;
    if (!host) {
      return undefined;
    }
    host.querySelectorAll<HTMLElement>('.card').forEach((card) => {
      card.style.setProperty('--w', `${spec.width}px`);
    });
    const plan = planFlight(spec.from, spec.to);
    const frames = buildFlightFrames({ ...spec, arc: spec.arc ?? plan.arc });
    if (spec.delayMs && frames[0]) {
      const start = frames[0];
      frames[0] = { ...start, opacity: 0 };
      frames.splice(1, 0, { ...start, opacity: 1, offset: 0.03 });
    }
    host.style.transform = frames[0]?.transform as string;
    const duration = spec.durationMs ?? plan.durationMs;
    const animation = host.animate(frames, {
      delay: spec.delayMs,
      duration,
      easing: 'cubic-bezier(.25,.7,.3,1)',
      fill: 'both',
    });
    const flip = host.querySelector('.gt-flyer__flip')?.animate(
      [
        { transform: 'rotateY(0deg)', offset: 0 },
        { transform: 'rotateY(0deg)', offset: 0.24 },
        { transform: 'rotateY(180deg)', offset: 0.87 },
        { transform: 'rotateY(180deg)', offset: 1 },
      ],
      { delay: spec.delayMs, duration, fill: 'both', easing: 'ease-in-out' },
    );
    animation.onfinish = onDone;
    return () => {
      animation.cancel();
      flip?.cancel();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const face = (back: boolean) => (
    <CardView
      type={spec.card?.type ?? 'crab'}
      color={spec.card?.color ?? 'deepBlue'}
      size="hand"
      compact
      rule="short"
      num=""
      back={back}
    />
  );
  return (
    <div ref={hostRef} className="gt-flyer" aria-hidden="true">
      {spec.flip ? (
        <div className="gt-flyer__flip">
          <div className="gt-flyer__back">{face(true)}</div>
          <div className="gt-flyer__front">{face(false)}</div>
        </div>
      ) : face(Boolean(spec.back || !spec.card))}
    </div>
  );
}
