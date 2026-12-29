import type { TaskProps } from '../domain/task.js';
import { findOwnedTask } from './find-owned-task.js';
import type { TaskReader } from './ports/task.repository.js';

export class GetTask {
  constructor(private readonly tasks: TaskReader) {}

  async execute(query: { id: string; ownerId: string }): Promise<TaskProps> {
    const task = await findOwnedTask(this.tasks, query.id, query.ownerId);
    return task.toSnapshot();
  }
}
