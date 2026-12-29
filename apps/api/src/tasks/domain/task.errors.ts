import { ConflictError, NotFoundError } from '../../shared/domain/errors.js';
import type { TaskStatus } from './task-status.js';

export class TaskNotFoundError extends NotFoundError {
  constructor(id: string) {
    super(`Task ${id} not found`);
  }
}

export class InvalidStatusTransitionError extends ConflictError {
  override readonly code = 'invalid_status_transition';

  constructor(from: TaskStatus, to: TaskStatus) {
    super(`A task cannot go from "${from}" to "${to}"`);
  }
}

export class TaskModifiedConcurrentlyError extends ConflictError {
  override readonly code = 'concurrent_modification';

  constructor(id: string) {
    super(`Task ${id} was modified by another request; reload it and try again`);
  }
}
