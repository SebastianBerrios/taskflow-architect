import type { TaskEvent } from '../../domain/task-events.js';
import type { TaskRepository } from './task.repository.js';

export interface EventOutbox {
  append(events: readonly TaskEvent[]): Promise<void>;
}

export interface TaskTransaction {
  tasks: TaskRepository;
  outbox: EventOutbox;
}

/**
 * Everything done inside `run` is committed together or not at all. That is
 * what guarantees a saved task never loses its event.
 */
export interface TaskUnitOfWork {
  run<T>(work: (transaction: TaskTransaction) => Promise<T>): Promise<T>;
}
