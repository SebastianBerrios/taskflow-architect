import type { Clock, IdGenerator } from '../../shared/application/ports.js';
import { Task, type TaskProps } from '../domain/task.js';
import type { TaskUnitOfWork } from './ports/task.unit-of-work.js';

export interface CreateTaskCommand {
  ownerId: string;
  title: string;
  description?: string | null;
}

export class CreateTask {
  constructor(
    private readonly unitOfWork: TaskUnitOfWork,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
  ) {}

  async execute(command: CreateTaskCommand): Promise<TaskProps> {
    const task = Task.create({ id: this.ids.next(), ...command }, this.clock.now());

    await this.unitOfWork.run(async ({ tasks, outbox }) => {
      await tasks.add(task);
      await outbox.append(task.pullEvents());
    });

    return task.toSnapshot();
  }
}
