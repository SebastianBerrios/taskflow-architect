import { useIsFetching, useIsMutating } from '@tanstack/react-query';

/** A thin line at the top whenever something is talking to the server. */
export function TopProgress() {
  const busy = useIsFetching() + useIsMutating() > 0;
  return <div className="top-progress" data-busy={busy} aria-hidden="true" />;
}
