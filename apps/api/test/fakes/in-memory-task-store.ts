import type {
  Page,
  TaskQuery,
  TaskRepository,
} from '../../src/tasks/application/ports/task.repository.js';
import type {
  TaskTransaction,
  TaskUnitOfWork,
} from '../../src/tasks/application/ports/task.unit-of-work.js';
import type { TaskEvent } from '../../src/tasks/domain/task-events.js';
import { Task, type TaskProps } from '../../src/tasks/domain/task.js';
import { TaskModifiedConcurrentlyError } from '../../src/tasks/domain/task.errors.js';

export class InMemoryTaskRepository implements TaskRepository {
  constructor(readonly rows = new Map<string, TaskProps>()) {}

  async findById(id: string, ownerId: string): Promise<Task | null> {
    const row = this.rows.get(id);
    return row && row.ownerId === ownerId ? Task.rehydrate(row) : null;
  }

  async list({ ownerId, status, page, pageSize }: TaskQuery): Promise<Page<Task>> {
    const matches = [...this.rows.values()]
      .filter((row) => row.ownerId === ownerId && (!status || row.status === status))
      .sort(
        (a, b) =>
          b.createdAt.getTime() - a.createdAt.getTime() || b.id.localeCompare(a.id),
      );
    const items = matches
      .slice((page - 1) * pageSize, page * pageSize)
      .map((row) => Task.rehydrate(row));
    return { items, total: matches.length, page, pageSize };
  }

  async add(task: Task): Promise<void> {
    this.rows.set(task.id, task.toSnapshot());
  }

  async update(task: Task): Promise<void> {
    this.assertUnchanged(task);
    this.rows.set(task.id, task.toSnapshot());
  }

  async remove(task: Task): Promise<void> {
    this.assertUnchanged(task);
    this.rows.delete(task.id);
  }

  private assertUnchanged(task: Task): void {
    if (this.rows.get(task.id)?.version !== task.persistedVersion) {
      throw new TaskModifiedConcurrentlyError(task.id);
    }
  }
}

/** Atomic like the real one: work happens on a copy that is kept only on success. */
export class InMemoryTaskUnitOfWork implements TaskUnitOfWork {
  readonly tasks = new InMemoryTaskRepository();
  readonly events: TaskEvent[] = [];
  failOutbox = false;

  async run<T>(work: (transaction: TaskTransaction) => Promise<T>): Promise<T> {
    const draft = new InMemoryTaskRepository(new Map(this.tasks.rows));
    const appended: TaskEvent[] = [];

    const result = await work({
      tasks: draft,
      outbox: {
        append: async (events) => {
          if (this.failOutbox) throw new Error('outbox unavailable');
          appended.push(...events);
        },
      },
    });

    this.tasks.rows.clear();
    draft.rows.forEach((row, id) => this.tasks.rows.set(id, row));
    this.events.push(...appended);
    return result;
  }
}
