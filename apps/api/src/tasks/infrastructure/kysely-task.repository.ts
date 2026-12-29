import type { Kysely, Selectable } from 'kysely';
import type { Database, TasksTable } from '../../shared/infrastructure/database/database.js';
import type { Page, TaskQuery, TaskRepository } from '../application/ports/task.repository.js';
import { Task } from '../domain/task.js';
import { TaskModifiedConcurrentlyError } from '../domain/task.errors.js';

export class KyselyTaskRepository implements TaskRepository {
  constructor(private readonly db: Kysely<Database>) {}

  async findById(id: string, ownerId: string): Promise<Task | null> {
    const row = await this.db
      .selectFrom('tasks')
      .selectAll()
      .where('id', '=', id)
      .where('owner_id', '=', ownerId)
      .executeTakeFirst();
    return row ? toDomain(row) : null;
  }

  async list({ ownerId, status, page, pageSize }: TaskQuery): Promise<Page<Task>> {
    let query = this.db.selectFrom('tasks').where('owner_id', '=', ownerId);
    if (status) query = query.where('status', '=', status);

    const [rows, count] = await Promise.all([
      query
        .selectAll()
        .orderBy('created_at', 'desc')
        .orderBy('id', 'desc')
        .limit(pageSize)
        .offset((page - 1) * pageSize)
        .execute(),
      query.select((eb) => eb.fn.countAll<string>().as('total')).executeTakeFirstOrThrow(),
    ]);

    return { items: rows.map(toDomain), total: Number(count.total), page, pageSize };
  }

  async add(task: Task): Promise<void> {
    await this.db.insertInto('tasks').values(toRow(task)).execute();
  }

  async update(task: Task): Promise<void> {
    const result = await this.db
      .updateTable('tasks')
      .set(toRow(task))
      .where('id', '=', task.id)
      .where('version', '=', task.persistedVersion)
      .executeTakeFirst();
    if (result.numUpdatedRows === 0n) throw new TaskModifiedConcurrentlyError(task.id);
  }

  async remove(task: Task): Promise<void> {
    const result = await this.db
      .deleteFrom('tasks')
      .where('id', '=', task.id)
      .where('version', '=', task.persistedVersion)
      .executeTakeFirst();
    if (result.numDeletedRows === 0n) throw new TaskModifiedConcurrentlyError(task.id);
  }
}

function toRow(task: Task): TasksTable {
  const props = task.toSnapshot();
  return {
    id: props.id,
    owner_id: props.ownerId,
    title: props.title,
    description: props.description,
    status: props.status,
    version: props.version,
    created_at: props.createdAt,
    updated_at: props.updatedAt,
    completed_at: props.completedAt,
  };
}

function toDomain(row: Selectable<TasksTable>): Task {
  return Task.rehydrate({
    id: row.id,
    ownerId: row.owner_id,
    title: row.title,
    description: row.description,
    status: row.status,
    version: row.version,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    completedAt: row.completed_at,
  });
}
