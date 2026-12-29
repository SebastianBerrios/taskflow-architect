import { describe, expect, it } from 'vitest';
import { ValidationError } from '../../shared/domain/errors.js';
import { Task, TITLE_MAX_LENGTH } from './task.js';
import {
  InvalidStatusTransitionError,
  TaskModifiedConcurrentlyError,
} from './task.errors.js';

const now = new Date('2026-01-01T10:00:00.000Z');
const later = new Date('2026-01-01T11:00:00.000Z');
const newTask = () => Task.create({ id: 't1', ownerId: 'u1', title: '  Write docs  ' }, now);

describe('Task', () => {
  it('starts pending, trimmed, and records task.created', () => {
    const task = newTask();

    expect(task.toSnapshot()).toMatchObject({
      title: 'Write docs',
      description: null,
      status: 'pending',
      version: 1,
    });
    expect(task.pullEvents().map((event) => event.type)).toEqual(['task.created']);
  });

  it('hands out each event only once', () => {
    const task = newTask();
    task.pullEvents();

    expect(task.pullEvents()).toEqual([]);
  });

  it.each(['', '   ', 'x'.repeat(TITLE_MAX_LENGTH + 1)])(
    'cannot exist with an invalid title (%j)',
    (title) => {
      expect(() => Task.create({ id: 't1', ownerId: 'u1', title }, now)).toThrow(
        ValidationError,
      );
    },
  );

  it('sets completedAt when completed and clears it when reopened', () => {
    const task = newTask();

    task.changeStatus('completed', later);
    expect(task.toSnapshot().completedAt).toEqual(later);

    task.changeStatus('pending', later);
    expect(task.toSnapshot().completedAt).toBeNull();
    expect(task.pullEvents().map((event) => event.type)).toEqual([
      'task.created',
      'task.completed',
      'task.status_changed',
    ]);
  });

  it.each([
    ['pending', 'pending'],
    ['completed', 'in_progress'],
    ['completed', 'completed'],
  ] as const)('rejects going from %s to %s', (from, to) => {
    const task = newTask();
    if (from !== 'pending') task.changeStatus(from, now);

    expect(() => task.changeStatus(to, later)).toThrow(InvalidStatusTransitionError);
  });

  it('bumps the version on every change, but not when nothing changes', () => {
    const task = Task.rehydrate(newTask().toSnapshot());

    task.edit({ title: 'Write docs' }, later);
    expect(task.hasChanges).toBe(false);

    task.edit({ description: 'With diagrams' }, later);
    expect(task.hasChanges).toBe(true);
    expect(task.toSnapshot().version).toBe(2);
  });

  it('rejects a change based on a stale version', () => {
    expect(() => newTask().assertVersion(7)).toThrow(TaskModifiedConcurrentlyError);
  });
});
