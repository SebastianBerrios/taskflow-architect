/** False where the system asks for reduced motion. */
export function motionAllowed(): boolean {
  return (
    typeof window.matchMedia === 'function' &&
    !window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

/**
 * Animates whatever `update` changes, using the browser's View Transitions:
 * elements with a `view-transition-name` glide from their old place to the new
 * one. Where the browser cannot, the change is simply applied.
 */
export function withViewTransition(update: () => void): void {
  if (!motionAllowed() || !('startViewTransition' in document)) {
    update();
    return;
  }
  document.startViewTransition(
    () =>
      new Promise<void>((resolve) => {
        update();
        // TanStack Query notifies React on the next tick: wait for the render.
        setTimeout(resolve, 0);
      }),
  );
}
