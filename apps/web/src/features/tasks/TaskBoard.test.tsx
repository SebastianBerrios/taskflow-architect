import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Task, TaskStatus } from '../../api/taskflow';
import { Toaster } from '../../components/Toaster';
import { TaskBoard } from './TaskBoard';

const task = (title: string, status: TaskStatus): Task => ({
  id: `id-${title}`,
  title,
  description: null,
  status,
  version: 1,
  createdAt: '2026-12-29T10:00:00.000Z',
  updatedAt: '2026-12-29T10:00:00.000Z',
  completedAt: null,
});

/** A fake API: lists by status; `patch` decides what a change answers. */
function renderBoard(tasks: Task[], patch: () => Promise<Response>) {
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  const fetch = vi.fn(async (url: string, init?: RequestInit) => {
    if (init?.method === 'PATCH') return patch();
    const status = new URL(url, 'http://test').searchParams.get('status');
    const items = tasks.filter((item) => item.status === status);
    return new Response(JSON.stringify({ items, total: items.length, page: 1, pageSize: 10 }));
  });
  vi.stubGlobal('fetch', fetch);
  render(
    <QueryClientProvider client={new QueryClient()}>
      <TaskBoard token="t" />
      <Toaster />
    </QueryClientProvider>,
  );
  return fetch;
}

const column = (name: string) => within(screen.getByRole('region', { name }));
const patches = (fetch: ReturnType<typeof renderBoard>) =>
  fetch.mock.calls.filter(([, init]) => init?.method === 'PATCH');

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('TaskBoard', () => {
  it('offers only the moves each status allows', async () => {
    renderBoard([task('done', 'completed')], async () => new Response('{}'));

    await screen.findByText('done');
    const completed = column('Completada');
    expect(completed.getByRole('button', { name: 'Reabrir' })).toBeTruthy();
    expect(completed.queryByRole('button', { name: 'Completar' })).toBeNull();
  });

  it('moves a card at once and puts it back if the API rejects it', async () => {
    let answer: (response: Response) => void = () => {};
    renderBoard([task('write', 'pending')], () => new Promise((resolve) => (answer = resolve)));

    await screen.findByText('write');
    fireEvent.click(column('Pendiente').getByRole('button', { name: 'Empezar' }));

    // Before the API has said anything.
    await waitFor(() => expect(column('En progreso').getByText('write')).toBeTruthy());

    answer(
      new Response(JSON.stringify({ type: 'urn:taskflow:problem:concurrent_modification' }), {
        status: 409,
      }),
    );

    await waitFor(() => expect(column('Pendiente').getByText('write')).toBeTruthy());
    expect((await screen.findByRole('alert')).textContent).toContain('cambió en otra sesión');
  });

  it('accepts a dragged card only where that move is allowed', async () => {
    const fetch = renderBoard([task('done', 'completed')], async () => new Response('{}'));
    const card = (await screen.findByText('done')).closest('li')!;
    const dataTransfer = { setData: vi.fn(), effectAllowed: '' };

    fireEvent.dragStart(card, { dataTransfer });
    fireEvent.drop(screen.getByRole('region', { name: 'En progreso' }));
    expect(patches(fetch)).toHaveLength(0);

    fireEvent.dragStart(card, { dataTransfer });
    fireEvent.drop(screen.getByRole('region', { name: 'Pendiente' }));

    await waitFor(() => expect(patches(fetch)).toHaveLength(1));
    expect(patches(fetch)[0]?.[1]?.body).toBe('{"status":"pending","version":1}');
  });
});
