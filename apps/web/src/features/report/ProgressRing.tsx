import type { CSSProperties } from 'react';
import { AnimatedNumber } from '../../components/AnimatedNumber';

const RADIUS = 52;
const LENGTH = 2 * Math.PI * RADIUS;

/** `value` goes from 0 to 1. The arc is a dashed circle with one long dash. */
export function ProgressRing({ value }: { value: number }) {
  return (
    <div className="ring">
      <svg viewBox="0 0 120 120" aria-hidden="true">
        <circle className="ring-track" cx="60" cy="60" r={RADIUS} />
        {value > 0 && (
          <circle
            className="ring-value"
            cx="60"
            cy="60"
            r={RADIUS}
            strokeDasharray={LENGTH}
            strokeDashoffset={LENGTH * (1 - value)}
            style={{ '--length': `${LENGTH}px` } as CSSProperties}
          />
        )}
      </svg>
      <div className="ring-label">
        <strong>
          <AnimatedNumber value={Math.round(value * 100)} format={(n) => `${n} %`} />
        </strong>
        <span>completado</span>
      </div>
    </div>
  );
}
