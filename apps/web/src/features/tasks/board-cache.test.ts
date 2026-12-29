import { describe, expect, it } from 'vitest';
import type { Task } from '../../api/taskflow';
import { withoutTask, withTask, type ColumnData } from './board-cache';

const task = (id: string, createdAt: string): Task => ({
  id,
  title: id,
  description: null,
  status: 'pending',
  version: 1,
  createdAt,
  updatedAt: createdAt,
  completedAt: null,
});

const column = (...items: Task[]): ColumnData => ({
  pageParams: [1],
  pages: [{ items, total: items.length, page: 1, pageSize: 10 }],
});

const ids = (data: ColumnData | undefined) => data?.pages[0]?.items.map((item) => item.id);

describe('board cache', () => {
  const older = task('older', '2026-12-01T00:00:00.000Z');
  const newer = task('newer', '2026-12-02T00:00:00.000Z');

  it('removes a task and lowers the total', () => {
    const result = withoutTask(column(newer, older), 'newer');

    expect(ids(result)).toEqual(['older']);
    expect(result?.pages[0]?.total).toBe(1);
  });

  it('adds a task keeping the newest first, as the API orders them', () => {
    const result = withTask(column(older), newer);

    expect(ids(result)).toEqual(['newer', 'older']);
    expect(result?.pages[0]?.total).toBe(2);
  });

  it('leaves a column alone when it does not hold the task or is not loaded', () => {
    const original = column(older);

    expect(withoutTask(original, 'missing')).toBe(original);
    expect(withTask(undefined, newer)).toBeUndefined();
  });
});
