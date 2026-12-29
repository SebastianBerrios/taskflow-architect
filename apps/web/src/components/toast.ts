/**
 * Floating confirmations. A tiny store, like the session: any module can call
 * `showToast` and only `<Toaster />` re-renders.
 */
import { useSyncExternalStore } from 'react';

export type ToastKind = 'success' | 'celebrate' | 'error';

export interface Toast {
  id: number;
  kind: ToastKind;
  message: string;
}

let toasts: Toast[] = [];
let nextId = 1;
const listeners = new Set<() => void>();

function set(next: Toast[]): void {
  toasts = next;
  listeners.forEach((listener) => listener());
}

export function showToast(kind: ToastKind, message: string): void {
  // Only the latest few: older ones make room.
  set([...toasts.slice(-2), { id: nextId++, kind, message }]);
}

export function dismissToast(id: number): void {
  set(toasts.filter((toast) => toast.id !== id));
}

export function useToasts(): Toast[] {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => toasts,
  );
}
