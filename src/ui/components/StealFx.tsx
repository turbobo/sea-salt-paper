import { useLayoutEffect, useRef } from 'react';
import { CardView } from './CardView';
import type { CardRef } from '../../core/cards';
import { buildFlightFrames, planFlight, type Point } from '../motion';

export interface StealFxSpec {
  card: CardRef;
  from: Point;
  to: Point;
  width?: number;
  height?: number;
}

export function StealFx({ spec, onDone }: { spec: StealFxSpec; onDone: () => void }) {
  const fanRef = useRef<HTMLDivElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const flipRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const fan = fanRef.current;
    const card = cardRef.current;
    const flip = flipRef.current;
    if (!fan || !card || !flip) {
      return undefined;
    }
    const width = spec.width ?? 56;
    const height = spec.height ?? 78;
    const from = spec.from;
    const to = spec.to;
    const startX = Math.round(from.x - width / 2);
    const startY = Math.round(from.y - height / 2);
    const flight = buildFlightFrames({ from, to, width, height });
    const flightMs = planFlight(from, to).durationMs;
    const drawMs = 260;
    const total = drawMs + flightMs;

    fan.style.left = `${from.x}px`;
    fan.style.top = `${from.y}px`;
    const fanIn = fan.animate(
      [
        { opacity: 0, transform: 'translate(-50%, -58%) scale(.9)' },
        { opacity: 1, transform: 'translate(-50%, -72%) scale(1)' },
      ],
      { duration: 240, easing: 'cubic-bezier(.34,1.56,.64,1)', fill: 'forwards' },
    );

    card.style.left = '0';
    card.style.top = '0';
    const cardAnim = card.animate(
      [
        { transform: flight[0]?.transform ?? `translate(${startX}px, ${startY}px)`, opacity: 0, offset: 0 },
        { transform: flight[0]?.transform ?? `translate(${startX}px, ${startY}px)`, opacity: 1, offset: 0.08 },
        {
          transform: `translate(${startX}px, ${Math.round(startY - 26)}px) rotate(-8deg) scale(1.03)`,
          opacity: 1,
          offset: 0.2,
        },
        { ...flight[1], opacity: 1, offset: 0.5 },
        { ...flight[2], opacity: 1, offset: 0.9 },
        { ...flight[3], opacity: 1, offset: 1 },
      ],
      { duration: total, easing: 'cubic-bezier(.25,.7,.3,1)', fill: 'forwards' },
    );
    const flipAnim = flip.animate(
      [{ transform: 'rotateY(180deg)' }, { transform: 'rotateY(360deg)' }],
      { duration: 260, delay: 280, easing: 'cubic-bezier(.3,.7,.3,1)', fill: 'forwards' },
    );
    const fanOut = window.setTimeout(() => {
      fan.animate([{ opacity: 1 }, { opacity: 0 }], {
        duration: 160,
        easing: 'ease-out',
        fill: 'forwards',
      });
    }, 360);
    let cancelled = false;
    void cardAnim.finished
      .then(() => {
        if (!cancelled) {
          onDone();
        }
      })
      .catch(() => {
        // 动画被取消时无需回调
      });

    return () => {
      cancelled = true;
      window.clearTimeout(fanOut);
      fanIn.cancel();
      cardAnim.cancel();
      flipAnim.cancel();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="steal-fx" aria-hidden="true">
      <div ref={fanRef} className="steal-fx__fan">
        {[0, 1, 2].map((index) => (
          <div key={index} className="steal-fx__fan-card">
            <CardView type={spec.card.type} color={spec.card.color} size="hand" compact back />
          </div>
        ))}
      </div>
      <div ref={cardRef} className="steal-fx__card">
        <div ref={flipRef} className="steal-fx__flip">
          <div className="steal-fx__face steal-fx__face--front">
            <CardView type={spec.card.type} color={spec.card.color} size="hand" compact rule="short" num="" />
          </div>
          <div className="steal-fx__face steal-fx__face--back">
            <CardView type={spec.card.type} color={spec.card.color} size="hand" compact back />
          </div>
        </div>
      </div>
    </div>
  );
}
