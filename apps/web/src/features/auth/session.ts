/**
 * The session lives in sessionStorage: it survives a reload and ends with the
 * tab. An httpOnly cookie would also keep the token away from scripts.
 */
import { useSyncExternalStore } from 'react';

export interface Session {
  token: string | null;
  email: string;
  expired: boolean;
}

const KEY = 'taskflow.session';

function restore(): Session {
  const saved = sessionStorage.getItem(KEY);
  return saved ? (JSON.parse(saved) as Session) : { token: null, email: '', expired: false };
}

let current = restore();
const listeners = new Set<() => void>();

function set(next: Session): void {
  current = next;
  if (next.token) sessionStorage.setItem(KEY, JSON.stringify(next));
  else sessionStorage.removeItem(KEY);
  listeners.forEach((listener) => listener());
}

export const signIn = (token: string, email: string) =>
  set({ token, email, expired: false });

export const signOut = () => set({ token: null, email: '', expired: false });

export const expireSession = () => set({ token: null, email: '', expired: true });

export function useSession(): Session {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => current,
  );
}
