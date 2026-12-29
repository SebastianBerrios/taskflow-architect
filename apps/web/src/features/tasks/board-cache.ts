/**
 * Pure edits of a column's cached pages, used to show a change before the API
 * confirms it.
 */
import type { InfiniteData } from '@tanstack/react-query';
import type { Task, TaskPage } from '../../api/taskflow';

export type ColumnData = InfiniteData<TaskPage, number>;

export function withoutTask(column: ColumnData | undefined, id: string): ColumnData | undefined {
  const holdsIt = column?.pages.some((page) => page.items.some((task) => task.id === id));
  if (!column || !holdsIt) return column;

  return {
    ...column,
    pages: column.pages.map((page) => ({
      ...page,
      total: page.total - 1,
      items: page.items.filter((task) => task.id !== id),
    })),
  };
}

export function withTask(column: ColumnData | undefined, added: Task): ColumnData | undefined {
  if (!column) return column;

  return {
    ...column,
    pages: column.pages.map((page, index) => ({
      ...page,
      total: page.total + 1,
      // Same order as the API (newest first), so it does not jump on reload.
      items:
        index === 0
          ? [added, ...page.items].sort((a, b) => b.createdAt.localeCompare(a.createdAt))
          : page.items,
    })),
  };
}
