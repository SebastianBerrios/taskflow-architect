import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { KyselyUserRepository } from '../../src/auth/infrastructure/kysely-user.repository.js';
import { EmailAlreadyRegisteredError } from '../../src/auth/domain/user.js';
import { loadDatabaseConfig } from '../../src/shared/infrastructure/config.js';
import { createDatabase } from '../../src/shared/infrastructure/database/database.js';
import { migrateToLatest } from '../../src/shared/infrastructure/database/migrations.js';
import type { EventMessage } from '../../src/shared/infrastructure/messaging/event-message.js';
import { OutboxRelay } from '../../src/shared/infrastructure/outbox/outbox-relay.js';
import { CreateTask } from '../../src/tasks/application/create-task.js';
import { KyselyTaskRepository } from '../../src/tasks/infrastructure/kysely-task.repository.js';
import { KyselyTaskUnitOfWork } from '../../src/tasks/infrastructure/kysely-task.unit-of-work.js';
import { describeTaskRepository } from '../contracts/task-repository.contract.js';
import { FakeClock, randomIds } from '../fakes/deterministic.js';

const db = createDatabase(loadDatabaseConfig());
const users = new KyselyUserRepository(db);

async function createOwner(): Promise<string> {
  const id = randomUUID();
  await users.add({
    id,
    email: `${id}@test.local`,
    passwordHash: 'x',
    createdAt: new Date(),
  });
  return id;
}

beforeAll(async () => {
  await migrateToLatest(db);
});

afterAll(() => db.destroy());

describeTaskRepository('Postgres', async () => ({
  repository: new KyselyTaskRepository(db),
  createOwner,
}));

describe('user repository', () => {
  it('turns a duplicated email into a domain error', async () => {
    const user = {
      id: randomUUID(),
      email: `${randomUUID()}@test.local`,
      passwordHash: 'x',
      createdAt: new Date(),
    };
    await users.add(user);

    await expect(users.add({ ...user, id: randomUUID() })).rejects.toThrow(
      EmailAlreadyRegisteredError,
    );
  });
});

describe('transactional outbox', () => {
  const clock = new FakeClock();
  const createTask = new CreateTask(new KyselyTaskUnitOfWork(db), randomIds, clock);

  beforeEach(async () => {
    await db.deleteFrom('outbox').execute();
  });

  const pending = () =>
    db.selectFrom('outbox').selectAll().where('published_at', 'is', null).execute();

  it('commits the task and its event together', async () => {
    await createTask.execute({ ownerId: await createOwner(), title: 'atomic' });

    expect(await pending()).toHaveLength(1);
  });

  it('rolls both back when anything fails', async () => {
    const ownerId = await createOwner();
    const id = randomUUID();

    await expect(
      new KyselyTaskUnitOfWork(db).run(async ({ tasks, outbox }) => {
        const task = (await import('../../src/tasks/domain/task.js')).Task.create(
          { id, ownerId, title: 'never stored' },
          clock.now(),
        );
        await tasks.add(task);
        await outbox.append(task.pullEvents());
        throw new Error('boom');
      }),
    ).rejects.toThrow('boom');

    expect(await new KyselyTaskRepository(db).findById(id, ownerId)).toBeNull();
    expect(await pending()).toHaveLength(0);
  });

  it('publishes in order, and only what the broker accepted is marked', async () => {
    const ownerId = await createOwner();
    for (const title of ['a', 'b', 'c']) await createTask.execute({ ownerId, title });
    const sent: EventMessage[] = [];
    let accept = 2;
    const relay = new OutboxRelay(
      db,
      {
        publish: async (message) => {
          if (accept-- <= 0) throw new Error('broker down');
          sent.push(message);
        },
      },
      10,
    );

    const first = await relay.flush();
    expect(first.published).toBe(2);
    expect(first.error).toBeInstanceOf(Error);
    expect(await pending()).toHaveLength(1);

    accept = 10;
    expect((await relay.flush()).published).toBe(1);
    expect(sent.map((message) => message.data.title)).toEqual(['a', 'b', 'c']);
    expect(await pending()).toHaveLength(0);
  });

  it('never gives the same event to two relays running at once', async () => {
    const ownerId = await createOwner();
    for (let i = 0; i < 6; i++) await createTask.execute({ ownerId, title: `t${i}` });
    const sent: string[] = [];
    const slow = new OutboxRelay(
      db,
      {
        publish: async (message) => {
          await new Promise((resolve) => setTimeout(resolve, 20));
          sent.push(message.eventId);
        },
      },
      3,
    );

    await Promise.all([slow.flush(), slow.flush()]);

    expect(sent).toHaveLength(6);
    expect(new Set(sent).size).toBe(6);
  });
});
