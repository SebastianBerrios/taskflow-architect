import type { TaskStatus } from './task-status.js';

export const TASK_EVENT_TYPES = [
  'task.created',
  'task.status_changed',
  'task.completed',
  'task.deleted',
] as const;

export type TaskEventType = (typeof TASK_EVENT_TYPES)[number];

/**
 * Every event carries the whole state of the task (not just what changed), so
 * a consumer can apply them in any order by keeping the highest version.
 */
export interface TaskEventData {
  taskId: string;
  ownerId: string;
  title: string;
  status: TaskStatus;
  version: number;
  createdAt: string;
  completedAt: string | null;
}

export interface TaskEvent {
  type: TaskEventType;
  occurredAt: Date;
  data: TaskEventData;
}
