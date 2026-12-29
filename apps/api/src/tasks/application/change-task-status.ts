import type { Clock } from '../../shared/application/ports.js';
import type { TaskProps } from '../domain/task.js';
import type { TaskStatus } from '../domain/task-status.js';
import { findOwnedTask } from './find-owned-task.js';
import type { TaskUnitOfWork } from './ports/task.unit-of-work.js';

export interface ChangeTaskStatusCommand {
  id: string;
  ownerId: string;
  status: TaskStatus;
  expectedVersion?: number;
}

export class ChangeTaskStatus {
  constructor(
    private readonly unitOfWork: TaskUnitOfWork,
    private readonly clock: Clock,
  ) {}

  execute(command: ChangeTaskStatusCommand): Promise<TaskProps> {
    return this.unitOfWork.run(async ({ tasks, outbox }) => {
      const task = await findOwnedTask(tasks, command.id, command.ownerId);
      task.assertVersion(command.expectedVersion);
      task.changeStatus(command.status, this.clock.now());
      await tasks.update(task);
      await outbox.append(task.pullEvents());
      return task.toSnapshot();
    });
  }
}
