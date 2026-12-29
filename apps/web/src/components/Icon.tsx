/** A handful of line icons, so no icon library is needed. */
const PATHS = {
  play: 'M8 5.5v13l10-6.5z',
  pause: 'M9 5v14M15 5v14',
  check: 'M4.5 12.5l5 5 10-11',
  reopen: 'M4 11a8 8 0 1 1 2.5 6M4 5v6h6',
  pencil: 'M4 20l4-1 11-11-3-3L5 16zM13.500 7.500l3 3',
  trash: 'M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13',
  plus: 'M12 5v14M5 12h14',
  close: 'M6 6l12 12M18 6L6 18',
  logout: 'M14 4H6v16h8M10 12h10M17 8.500l3.500 3.500-3.500 3.500',
  download: 'M12 4v11M7.500 11l4.500 4.500L16.500 11M5 20h14',
  chart: 'M5 20v-7M12 20V4M19 20v-10',
  alert: 'M12 4l9 16H3zM12 10v4M12 17v.500',
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({ name }: { name: IconName }) {
  return (
    <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  );
}
