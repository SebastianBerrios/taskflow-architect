import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { useMemo, useState, type FormEvent } from 'react';
import { tasksApi, type Task, type TaskStatus } from '../../api/taskflow';
import { ErrorMessage } from '../../components/ErrorMessage';
import { field } from '../../components/form-field';
import { STATUS_LABELS, TaskItem } from './TaskItem';

type Change =
  | { kind: 'status'; task: Task; status: TaskStatus }
  | { kind: 'edit'; task: Task; title: string; description: string }
  | { kind: 'delete'; task: Task };

export function TasksPanel({ token }: { token: string }) {
  const api = useMemo(() => tasksApi(token), [token]);
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<TaskStatus | undefined>();
  const [page, setPage] = useState(1);

  const tasks = useQuery({
    queryKey: ['tasks', status, page],
    queryFn: () => api.list({ status, page }),
    // Keeps the current page on screen while the next one loads.
    placeholderData: keepPreviousData,
  });

  // Reload after success and after failure: a 409 means our copy is outdated.
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['tasks'] });

  const create = useMutation({ mutationFn: api.create, onSettled: refresh });

  const change = useMutation({
    mutationFn: async (input: Change): Promise<void> => {
      const { id, version } = input.task;
      if (input.kind === 'delete') return api.remove(id);
      if (input.kind === 'status') {
        await api.changeStatus(id, { status: input.status, version });
        return;
      }
      await api.update(id, {
        title: input.title,
        description: input.description,
        version,
      });
    },
    onSettled: refresh,
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    create.mutate(
      {
        title: field(data, 'title'),
        description: field(data, 'description') || undefined,
      },
      { onSuccess: () => form.reset() },
    );
  }

  const pages = tasks.data ? Math.max(1, Math.ceil(tasks.data.total / 10)) : 1;
  // Deleting the last task of a page must not leave the user on an empty one.
  if (tasks.data && !tasks.isPlaceholderData && page > pages) setPage(pages);

  return (
    <section className="card">
      <h2>Tareas</h2>

      <form onSubmit={submit} className="new-task">
        <input name="title" placeholder="Nueva tarea" aria-label="Título" maxLength={120} required />
        <input
          name="description"
          placeholder="Descripción (opcional)"
          aria-label="Descripción"
          maxLength={2000}
        />
        <button type="submit" disabled={create.isPending}>
          {create.isPending ? 'Creando…' : 'Crear'}
        </button>
      </form>
      <ErrorMessage error={create.error} />

      <label className="filter">
        Estado
        <select
          value={status ?? ''}
          onChange={(event) => {
            setStatus((event.target.value || undefined) as TaskStatus | undefined);
            setPage(1);
          }}
        >
          <option value="">Todas</option>
          {Object.entries(STATUS_LABELS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </label>

      <ErrorMessage error={change.error} />
      <ErrorMessage error={tasks.error} onRetry={() => void tasks.refetch()} />

      {tasks.isPending && <p role="status">Cargando tareas…</p>}
      {tasks.data?.items.length === 0 && <p>No hay tareas todavía.</p>}

      <ul className="tasks">
        {tasks.data?.items.map((task) => (
          <TaskItem
            // A new version resets the item, so the edit form never shows old values.
            key={`${task.id}:${task.version}`}
            task={task}
            busy={change.isPending && change.variables.task.id === task.id}
            onStatus={(next) => change.mutate({ kind: 'status', task, status: next })}
            onEdit={(changes, done) =>
              change.mutate({ kind: 'edit', task, ...changes }, { onSuccess: done })
            }
            onDelete={() => change.mutate({ kind: 'delete', task })}
          />
        ))}
      </ul>

      {pages > 1 && (
        <nav className="pages">
          <button type="button" disabled={page === 1} onClick={() => setPage(page - 1)}>
            Anterior
          </button>
          <span>
            Página {page} de {pages}
          </span>
          <button type="button" disabled={page >= pages} onClick={() => setPage(page + 1)}>
            Siguiente
          </button>
        </nav>
      )}
    </section>
  );
}
