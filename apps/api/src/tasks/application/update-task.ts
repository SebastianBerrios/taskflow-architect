import type { Clock } from '../../shared/application/ports.js';
import type { TaskProps } from '../domain/task.js';
import { findOwnedTask } from './find-owned-task.js';
import type { TaskUnitOfWork } from './ports/task.unit-of-work.js';

export interface UpdateTaskCommand {
  id: string;
  ownerId: string;
  title?: string;
  description?: string | null;
  expectedVersion?: number;
}

export class UpdateTask {
  constructor(
    private readonly unitOfWork: TaskUnitOfWork,
    private readonly clock: Clock,
  ) {}

  execute(command: UpdateTaskCommand): Promise<TaskProps> {
    return this.unitOfWork.run(async ({ tasks }) => {
      const task = await findOwnedTask(tasks, command.id, command.ownerId);
      task.assertVersion(command.expectedVersion);
      task.edit(command, this.clock.now());
      if (task.hasChanges) await tasks.update(task);
      return task.toSnapshot();
    });
  }
}
