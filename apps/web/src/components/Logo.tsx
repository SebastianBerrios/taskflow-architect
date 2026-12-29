/** The mark draws itself once when the page loads. */
export function Logo() {
  return (
    <span className="logo">
      <svg viewBox="0 0 40 40" aria-hidden="true">
        <rect width="40" height="40" rx="12" />
        <path pathLength="1" d="M8 25c4-9 9-9 12-4s7 5 12-7" />
      </svg>
      <span>TaskFlow</span>
    </span>
  );
}
