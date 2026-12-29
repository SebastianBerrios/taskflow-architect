import type { Task } from '../domain/task.js';
import { TaskNotFoundError } from '../domain/task.errors.js';
import type { TaskReader } from './ports/task.repository.js';

export async function findOwnedTask(
  tasks: TaskReader,
  id: string,
  ownerId: string,
): Promise<Task> {
  const task = await tasks.findById(id, ownerId);
  if (!task) throw new TaskNotFoundError(id);
  return task;
}
