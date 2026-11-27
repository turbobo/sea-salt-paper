import { useEffect, useState } from 'react';
import { countUpValue, prefersReducedMotion } from '../motion';

export function AnimatedScore({
  from,
  to,
  duration = 520,
}: {
  from: number;
  to: number;
  duration?: number;
}) {
  const reduced = prefersReducedMotion();
  const [value, setValue] = useState(() => (reduced ? to : from));

  useEffect(() => {
    if (reduced) {
      setValue(to);
      return undefined;
    }
    setValue(from);
    let frame = 0;
    const startedAt = performance.now();
    const tick = (now: number) => {
      const progress = Math.min(1, (now - startedAt) / duration);
      setValue(countUpValue(from, to, progress));
      if (progress < 1) {
        frame = requestAnimationFrame(tick);
      }
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [from, to, duration, reduced]);

  return <>{value}</>;
}
