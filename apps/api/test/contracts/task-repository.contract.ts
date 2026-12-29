import { randomUUID } from 'node:crypto';
import { beforeEach, describe, expect, it } from 'vitest';
import type { TaskRepository } from '../../src/tasks/application/ports/task.repository.js';
import { Task } from '../../src/tasks/domain/task.js';
import { TaskModifiedConcurrentlyError } from '../../src/tasks/domain/task.errors.js';

export interface RepositoryHarness {
  repository: TaskRepository;
  createOwner: () => Promise<string>;
}

/**
 * Behaviour every TaskRepository must honour. Running the same suite against the
 * in-memory double and Postgres is what makes them truly interchangeable
 * (Liskov substitution), and what makes the unit tests trustworthy.
 */
export function describeTaskRepository(
  name: string,
  setup: () => Promise<RepositoryHarness>,
): void {
  describe(`TaskRepository contract: ${name}`, () => {
    let repository: TaskRepository;
    let ownerId: string;
    let createOwner: RepositoryHarness['createOwner'];

    beforeEach(async () => {
      ({ repository, createOwner } = await setup());
      ownerId = await createOwner();
    });

    const at = (second: number) => new Date(Date.UTC(2026, 0, 1, 10, 0, second));
    async function add(title: string, second = 0): Promise<Task> {
      const task = Task.create({ id: randomUUID(), ownerId, title }, at(second));
      await repository.add(task);
      return task;
    }
    const load = async (id: string) => (await repository.findById(id, ownerId))!;

    it('returns exactly what was stored', async () => {
      const task = await add('stored');

      expect((await load(task.id)).toSnapshot()).toEqual(task.toSnapshot());
    });

    it('does not show a task to another owner', async () => {
      const task = await add('private');

      expect(await repository.findById(task.id, await createOwner())).toBeNull();
    });

    it('lists newest first, with filter, pagination and total', async () => {
      await add('one', 1);
      await add('two', 2);
      const done = await load((await add('three', 3)).id);
      done.changeStatus('completed', at(4));
      await repository.update(done);

      const page = await repository.list({
        ownerId,
        status: 'pending',
        page: 2,
        pageSize: 1,
      });

      expect(page.total).toBe(2);
      expect(page.items.map((task) => task.toSnapshot().title)).toEqual(['one']);
    });

    it('rejects writing over a newer version', async () => {
      const { id } = await add('contested');
      const first = await load(id);
      const second = await load(id);
      first.edit({ title: 'first wins' }, at(1));
      second.edit({ title: 'second loses' }, at(1));

      await repository.update(first);

      await expect(repository.update(second)).rejects.toThrow(TaskModifiedConcurrentlyError);
      await expect(repository.remove(second)).rejects.toThrow(TaskModifiedConcurrentlyError);
      expect((await load(id)).toSnapshot().title).toBe('first wins');
    });

    it('removes a task', async () => {
      const task = await load((await add('temporary')).id);

      await repository.remove(task);

      expect(await repository.findById(task.id, ownerId)).toBeNull();
    });
  });
}
