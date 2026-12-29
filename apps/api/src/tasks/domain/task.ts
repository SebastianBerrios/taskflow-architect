import { ValidationError } from '../../shared/domain/errors.js';
import type { TaskEvent, TaskEventType } from './task-events.js';
import { canTransition, type TaskStatus } from './task-status.js';
import {
  InvalidStatusTransitionError,
  TaskModifiedConcurrentlyError,
} from './task.errors.js';

export const TITLE_MAX_LENGTH = 120;
export const DESCRIPTION_MAX_LENGTH = 2000;

export interface TaskProps {
  readonly id: string;
  readonly ownerId: string;
  readonly title: string;
  readonly description: string | null;
  readonly status: TaskStatus;
  readonly version: number;
  readonly createdAt: Date;
  readonly updatedAt: Date;
  readonly completedAt: Date | null;
}

export interface NewTask {
  id: string;
  ownerId: string;
  title: string;
  description?: string | null;
}

/**
 * The aggregate. It is only built through `create` (new, validated) or
 * `rehydrate` (already persisted), and every change records its own event.
 */
export class Task {
  private events: TaskEvent[] = [];

  private constructor(
    private props: TaskProps,
    /** Version stored in the database; 0 while the task is not persisted. */
    readonly persistedVersion: number,
  ) {}

  static create(input: NewTask, now: Date): Task {
    const task = new Task(
      {
        id: input.id,
        ownerId: input.ownerId,
        title: normalizeTitle(input.title),
        description: normalizeDescription(input.description),
        status: 'pending',
        version: 1,
        createdAt: now,
        updatedAt: now,
        completedAt: null,
      },
      0,
    );
    task.record('task.created', now);
    return task;
  }

  static rehydrate(props: TaskProps): Task {
    return new Task({ ...props }, props.version);
  }

  get id(): string {
    return this.props.id;
  }

  get hasChanges(): boolean {
    return this.props.version !== this.persistedVersion;
  }

  toSnapshot(): TaskProps {
    return { ...this.props };
  }

  /** Optimistic locking: the caller states which version it was looking at. */
  assertVersion(expected: number | undefined): void {
    if (expected !== undefined && expected !== this.props.version) {
      throw new TaskModifiedConcurrentlyError(this.props.id);
    }
  }

  edit(changes: { title?: string; description?: string | null }, now: Date): void {
    const title =
      changes.title === undefined ? this.props.title : normalizeTitle(changes.title);
    const description =
      changes.description === undefined
        ? this.props.description
        : normalizeDescription(changes.description);

    if (title === this.props.title && description === this.props.description) return;
    this.apply({ title, description }, now);
  }

  changeStatus(next: TaskStatus, now: Date): void {
    if (!canTransition(this.props.status, next)) {
      throw new InvalidStatusTransitionError(this.props.status, next);
    }
    const completed = next === 'completed';
    this.apply({ status: next, completedAt: completed ? now : null }, now);
    this.record(completed ? 'task.completed' : 'task.status_changed', now);
  }

  delete(now: Date): void {
    this.apply({}, now);
    this.record('task.deleted', now);
  }

  /** Returns the pending events and forgets them, so they are stored once. */
  pullEvents(): TaskEvent[] {
    const events = this.events;
    this.events = [];
    return events;
  }

  private apply(changes: Partial<TaskProps>, now: Date): void {
    this.props = {
      ...this.props,
      ...changes,
      updatedAt: now,
      version: this.props.version + 1,
    };
  }

  private record(type: TaskEventType, now: Date): void {
    const { id, ownerId, title, status, version, createdAt, completedAt } = this.props;
    this.events.push({
      type,
      occurredAt: now,
      data: {
        taskId: id,
        ownerId,
        title,
        status,
        version,
        createdAt: createdAt.toISOString(),
        completedAt: completedAt?.toISOString() ?? null,
      },
    });
  }
}

function normalizeTitle(raw: string): string {
  const title = raw.trim();
  if (title.length === 0) throw new ValidationError('Title is required');
  if (title.length > TITLE_MAX_LENGTH) {
    throw new ValidationError(`Title cannot exceed ${TITLE_MAX_LENGTH} characters`);
  }
  return title;
}

function normalizeDescription(raw: string | null | undefined): string | null {
  const description = raw?.trim();
  if (!description) return null;
  if (description.length > DESCRIPTION_MAX_LENGTH) {
    throw new ValidationError(
      `Description cannot exceed ${DESCRIPTION_MAX_LENGTH} characters`,
    );
  }
  return description;
}
