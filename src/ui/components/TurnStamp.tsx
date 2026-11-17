import { useEffect, useRef, useState } from 'react';
import type { PublicPlayer } from '../../core/types';
import { getStampCopy } from '../turn-actions';

const SHOW_MS = 1800;

export function TurnStamp({
  players,
  round,
  currentSeat,
  phase,
  viewSeat,
}: {
  players: readonly PublicPlayer[];
  round: number;
  currentSeat: number;
  phase: string;
  viewSeat: number;
}) {
  const [visible, setVisible] = useState(false);
  const prevKeyRef = useRef<string | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (phase !== 'turn-draw' && phase !== 'round-end') {
      setVisible(false);
      return undefined;
    }
    const key = `${round}:${currentSeat}:${phase}`;
    if (prevKeyRef.current !== key) {
      prevKeyRef.current = key;
      setVisible(true);
    }
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
    }
    timerRef.current = setTimeout(() => setVisible(false), SHOW_MS);
    return () => {
      if (timerRef.current !== null) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [round, currentSeat, phase]);

  if (!visible) {
    return null;
  }
  const copy = getStampCopy(players, currentSeat, viewSeat);

  return (
    <div className="gt-turnstamp" role="status" aria-live="assertive" aria-atomic="true">
      <div className="gt-turnstamp__seal" aria-label={copy.main}>
        {copy.main}
        <small>{copy.sub}</small>
      </div>
    </div>
  );
}
