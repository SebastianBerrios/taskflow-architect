import type { Clock } from '../../shared/application/ports.js';
import { findOwnedTask } from './find-owned-task.js';
import type { TaskUnitOfWork } from './ports/task.unit-of-work.js';

export class DeleteTask {
  constructor(
    private readonly unitOfWork: TaskUnitOfWork,
    private readonly clock: Clock,
  ) {}

  execute(command: { id: string; ownerId: string }): Promise<void> {
    return this.unitOfWork.run(async ({ tasks, outbox }) => {
      const task = await findOwnedTask(tasks, command.id, command.ownerId);
      task.delete(this.clock.now());
      await tasks.remove(task);
      await outbox.append(task.pullEvents());
    });
  }
}
