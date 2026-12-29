import { withViewTransition } from './motion';
import { toggleTheme, useTheme } from './theme';

export function ThemeToggle() {
  const dark = useTheme() === 'dark';
  return (
    <button
      type="button"
      className="theme-toggle"
      aria-pressed={dark}
      aria-label="Modo oscuro"
      onClick={() => withViewTransition(toggleTheme)}
    >
      {/* A sun whose rays retract while a shadow turns it into a moon. */}
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <mask id="moon-mask">
          <rect width="24" height="24" fill="white" />
          <circle className="moon-shadow" cx="17" cy="7" r="6" fill="black" />
        </mask>
        <circle className="sun-core" cx="12" cy="12" r="5" mask="url(#moon-mask)" />
        <path
          className="sun-rays"
          d="M12 2v2.500M12 19.500V22M2 12h2.500M19.500 12H22M5 5l1.800 1.800M17.200 17.200L19 19M19 5l-1.800 1.800M6.800 17.200L5 19"
        />
      </svg>
    </button>
  );
}
