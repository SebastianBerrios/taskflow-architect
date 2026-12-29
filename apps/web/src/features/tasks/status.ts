import type { TaskStatus } from '../../api/taskflow';

export const STATUSES: readonly TaskStatus[] = ['pending', 'in_progress', 'completed'];

export const STATUS_LABELS: Record<TaskStatus, string> = {
  pending: 'Pendiente',
  in_progress: 'En progreso',
  completed: 'Completada',
};

interface Action {
  to: TaskStatus;
  label: string;
  icon: 'play' | 'pause' | 'check' | 'reopen';
}

/** Mirrors the domain rule to offer only valid moves; the API still enforces it. */
export const ACTIONS: Record<TaskStatus, Action[]> = {
  pending: [
    { to: 'in_progress', label: 'Empezar', icon: 'play' },
    { to: 'completed', label: 'Completar', icon: 'check' },
  ],
  in_progress: [
    { to: 'completed', label: 'Completar', icon: 'check' },
    { to: 'pending', label: 'Pausar', icon: 'pause' },
  ],
  completed: [{ to: 'pending', label: 'Reabrir', icon: 'reopen' }],
};

export const canMove = (from: TaskStatus, to: TaskStatus): boolean =>
  ACTIONS[from].some((action) => action.to === to);
