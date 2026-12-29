import type { Task } from '../../domain/task.js';
import type { TaskStatus } from '../../domain/task-status.js';

export interface TaskQuery {
  ownerId: string;
  status?: TaskStatus;
  page: number;
  pageSize: number;
}

export interface Page<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

/** Split in two so read use cases cannot write (interface segregation). */
export interface TaskReader {
  /** Returns null both when the task does not exist and when it is not yours. */
  findById(id: string, ownerId: string): Promise<Task | null>;
  /** Newest first. */
  list(query: TaskQuery): Promise<Page<Task>>;
}

export interface TaskWriter {
  add(task: Task): Promise<void>;
  /** @throws TaskModifiedConcurrentlyError if the stored version moved on. */
  update(task: Task): Promise<void>;
  /** @throws TaskModifiedConcurrentlyError if the stored version moved on. */
  remove(task: Task): Promise<void>;
}

export interface TaskRepository extends TaskReader, TaskWriter {}
