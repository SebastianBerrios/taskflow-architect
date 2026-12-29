import { motionAllowed } from '../../components/motion';

/** The route the cards follow, from "to do" down, up and into the check mark. */
const FLOW = 'M0 172 C 56 172 62 62 132 68 S 214 176 270 134 S 318 48 368 48';

/** Where each card rests when motion is turned off. */
const RESTING = ['translate(48 138)', 'translate(160 92)', 'translate(264 138)'];

/** Motion graphic: tasks flowing until they are done. Pure SVG animation. */
export function FlowArt() {
  const moving = motionAllowed();

  return (
    <svg className="flow-art" viewBox="0 0 400 220" aria-hidden="true">
      <path className="flow-trail" d={FLOW} />

      {['peach', 'butter', 'sage'].map((tone, index) => (
        <g key={tone} className={`flow-card ${tone}`} transform={moving ? undefined : RESTING[index]}>
          <rect x="-27" y="-18" width="54" height="36" rx="10" />
          <circle cx="-14" cy="0" r="5" />
          <path d="M-3 -5h20M-3 5h13" />
          {moving && (
            // A negative start spreads the cards along the route from the outset.
            <animateMotion path={FLOW} dur="10s" begin={`-${index * 3.3}s`} repeatCount="indefinite" />
          )}
        </g>
      ))}

      <g className="flow-goal" transform="translate(372 48)">
        <circle className="pulse" r="22" />
        <circle r="22" />
        <path pathLength="1" d="M-9 0l6 7 12-13" />
      </g>
    </svg>
  );
}
