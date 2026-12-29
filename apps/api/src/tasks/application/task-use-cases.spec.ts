import { beforeEach, describe, expect, it } from 'vitest';
import { FakeClock, randomIds } from '../../../test/fakes/deterministic.js';
import { InMemoryTaskUnitOfWork } from '../../../test/fakes/in-memory-task-store.js';
import {
  TaskModifiedConcurrentlyError,
  TaskNotFoundError,
} from '../domain/task.errors.js';
import { ChangeTaskStatus } from './change-task-status.js';
import { CreateTask } from './create-task.js';
import { DeleteTask } from './delete-task.js';
import { GetTask } from './get-task.js';
import { ListTasks } from './list-tasks.js';
import { UpdateTask } from './update-task.js';

describe('task use cases', () => {
  let store: InMemoryTaskUnitOfWork;
  let clock: FakeClock;
  let create: CreateTask;

  beforeEach(() => {
    store = new InMemoryTaskUnitOfWork();
    clock = new FakeClock();
    create = new CreateTask(store, randomIds, clock);
  });

  const eventTypes = () => store.events.map((event) => event.type);

  it('stores the task and its event together', async () => {
    const task = await create.execute({ ownerId: 'ana', title: 'First' });

    expect(store.tasks.rows.get(task.id)?.title).toBe('First');
    expect(eventTypes()).toEqual(['task.created']);
  });

  it('stores neither if the event cannot be saved', async () => {
    store.failOutbox = true;

    await expect(create.execute({ ownerId: 'ana', title: 'First' })).rejects.toThrow();
    expect(store.tasks.rows.size).toBe(0);
  });

  it('completes a task and emits task.completed with its timestamps', async () => {
    const { id } = await create.execute({ ownerId: 'ana', title: 'First' });
    clock.advance(90);

    await new ChangeTaskStatus(store, clock).execute({
      id,
      ownerId: 'ana',
      status: 'completed',
    });

    expect(eventTypes()).toEqual(['task.created', 'task.completed']);
    expect(store.events[1].data).toMatchObject({
      version: 2,
      createdAt: '2026-01-01T10:00:00.000Z',
      completedAt: '2026-01-01T10:01:30.000Z',
    });
  });

  it('edits without emitting an event, because metrics do not change', async () => {
    const { id } = await create.execute({ ownerId: 'ana', title: 'First' });

    const updated = await new UpdateTask(store, clock).execute({
      id,
      ownerId: 'ana',
      title: 'Renamed',
    });

    expect(updated.title).toBe('Renamed');
    expect(eventTypes()).toEqual(['task.created']);
  });

  it('refuses to overwrite a newer version', async () => {
    const { id } = await create.execute({ ownerId: 'ana', title: 'First' });
    const update = new UpdateTask(store, clock);
    await update.execute({ id, ownerId: 'ana', title: 'Second', expectedVersion: 1 });

    await expect(
      update.execute({ id, ownerId: 'ana', title: 'Third', expectedVersion: 1 }),
    ).rejects.toThrow(TaskModifiedConcurrentlyError);
  });

  it('deletes the task and announces it', async () => {
    const { id } = await create.execute({ ownerId: 'ana', title: 'First' });

    await new DeleteTask(store, clock).execute({ id, ownerId: 'ana' });

    expect(store.tasks.rows.has(id)).toBe(false);
    expect(eventTypes()).toEqual(['task.created', 'task.deleted']);
  });

  it("treats another user's task as missing", async () => {
    const { id } = await create.execute({ ownerId: 'ana', title: 'Private' });
    const intruder = { id, ownerId: 'eve' };

    await expect(new GetTask(store.tasks).execute(intruder)).rejects.toThrow(
      TaskNotFoundError,
    );
    await expect(new DeleteTask(store, clock).execute(intruder)).rejects.toThrow(
      TaskNotFoundError,
    );
    await expect(
      new ChangeTaskStatus(store, clock).execute({ ...intruder, status: 'completed' }),
    ).rejects.toThrow(TaskNotFoundError);
  });

  it('lists only my tasks, newest first, filtered and paginated', async () => {
    for (const title of ['one', 'two', 'three']) {
      await create.execute({ ownerId: 'ana', title });
      clock.advance(1);
    }
    await create.execute({ ownerId: 'eve', title: 'not mine' });

    const page = await new ListTasks(store.tasks).execute({
      ownerId: 'ana',
      status: 'pending',
      page: 1,
      pageSize: 2,
    });

    expect(page.total).toBe(3);
    expect(page.items.map((task) => task.title)).toEqual(['three', 'two']);
  });
});
