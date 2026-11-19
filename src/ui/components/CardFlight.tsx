import { useLayoutEffect, useRef } from 'react';
import { CardView } from './CardView';
import type { CardRef } from '../../core/cards';
import { buildFlightFrames, planFlight, type Point } from '../motion';

export interface CardFlightSpec {
  card: CardRef;
  from: Point;
  to: Point;
  width: number;
  height: number;
  back?: boolean;
  durationMs?: number;
  arc?: number;
}

export function CardFlight({ spec, onDone }: { spec: CardFlightSpec; onDone: () => void }) {
  const hostRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const host = hostRef.current;
    if (!host) {
      return undefined;
    }
    const card = host.querySelector<HTMLElement>('.card');
    card?.style.setProperty('--w', `${spec.width}px`);
    const plan = planFlight(spec.from, spec.to);
    const frames = buildFlightFrames({ ...spec, arc: spec.arc ?? plan.arc });
    host.style.transform = frames[0]?.transform as string;
    const animation = host.animate(frames, {
      duration: spec.durationMs ?? plan.durationMs,
      easing: 'cubic-bezier(.25,.7,.3,1)',
      fill: 'forwards',
    });
    animation.onfinish = onDone;
    return () => animation.cancel();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div ref={hostRef} className="gt-flyer" aria-hidden="true">
      <CardView
        type={spec.card.type}
        color={spec.card.color}
        size="hand"
        compact
        rule="short"
        num=""
        back={spec.back}
      />
    </div>
  );
}