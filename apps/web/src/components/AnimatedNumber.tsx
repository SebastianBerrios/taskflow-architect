import { useEffect, useState } from 'react';
import { motionAllowed } from './motion';

const DURATION_MS = 800;

/** Counts up to `value`; shows it directly when motion is not wanted. */
export function AnimatedNumber({
  value,
  format = String,
}: {
  value: number;
  format?: (value: number) => string;
}) {
  const [animate] = useState(motionAllowed);
  const [shown, setShown] = useState(0);

  useEffect(() => {
    if (!animate) return;
    let start: number | undefined;
    let frame = requestAnimationFrame(function step(now) {
      start ??= now; // the first frame marks the beginning
      const progress = Math.min(1, (now - start) / DURATION_MS);
      // Ease out: fast at first, gentle at the end.
      setShown(Math.round(value * (1 - (1 - progress) ** 3)));
      if (progress < 1) frame = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(frame);
  }, [animate, value]);

  return <>{format(animate ? shown : value)}</>;
}
