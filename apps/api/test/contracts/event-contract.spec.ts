import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Ajv2020 } from 'ajv/dist/2020.js';
import addFormatsModule from 'ajv-formats';
import { describe, expect, it } from 'vitest';
import { toEventMessage } from '../../src/shared/infrastructure/outbox/outbox-relay.js';
import { Task } from '../../src/tasks/domain/task.js';

const contracts = process.env.CONTRACTS_DIR ?? join(import.meta.dirname, '../../../../contracts');
const readJson = (path: string) =>
  JSON.parse(readFileSync(join(contracts, path), 'utf8')) as Record<string, unknown>;

const ajv = new Ajv2020({ allErrors: true });
// ajv-formats is CommonJS: its typings do not match its ESM default export.
(addFormatsModule as unknown as (instance: Ajv2020) => void)(ajv);
const validate = ajv.compile(readJson('events/task-event.schema.json'));

/** The producer side of the contract; the worker tests the consumer side. */
describe('task event contract', () => {
  it('accepts every event the domain can emit', () => {
    const now = new Date();
    const task = Task.create({ id: randomUUID(), ownerId: randomUUID(), title: 'x' }, now);
    task.changeStatus('in_progress', now);
    task.changeStatus('completed', now);
    task.delete(now);
    const events = task.pullEvents();

    expect(events).toHaveLength(4);
    for (const event of events) {
      const message = toEventMessage({
        id: randomUUID(),
        seq: '1',
        event_type: event.type,
        payload: event.data,
        occurred_at: event.occurredAt,
        published_at: null,
      });
      expect(validate(message), ajv.errorsText(validate.errors)).toBe(true);
    }
  });

  it('accepts the shared example', () => {
    expect(validate(readJson('events/examples/task-completed.json'))).toBe(true);
  });
});
