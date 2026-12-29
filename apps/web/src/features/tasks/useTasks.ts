/** Server state of the board: one paginated query per column and the actions. */
import {
  useInfiniteQuery,
  useMutation,
  useMutationState,
  useQueryClient,
} from '@tanstack/react-query';
import { messageFor } from '../../api/error-messages';
import type { Task, TaskStatus, tasksApi } from '../../api/taskflow';
import { withViewTransition } from '../../components/motion';
import { showToast } from '../../components/toast';
import { withoutTask, withTask, type ColumnData } from './board-cache';
import { STATUS_LABELS } from './status';

export type TasksApi = ReturnType<typeof tasksApi>;

const CHANGE = ['task-change'];

export function useColumn(api: TasksApi, status: TaskStatus) {
  return useInfiniteQuery({
    queryKey: ['tasks', status],
    queryFn: ({ pageParam }) => api.list({ status, page: pageParam }),
    initialPageParam: 1,
    getNextPageParam: ({ page, pageSize, total }) =>
      page * pageSize < total ? page + 1 : undefined,
  });
}

export function useTaskActions(api: TasksApi) {
  const queryClient = useQueryClient();
  // Reload after success and after failure: a 409 means our copy is outdated.
  const reload = () => queryClient.invalidateQueries({ queryKey: ['tasks'] });

  const patch = (status: TaskStatus, change: (column?: ColumnData) => ColumnData | undefined) =>
    queryClient.setQueryData<ColumnData>(['tasks', status], change);

  /** Shows the result at once and returns how to undo it if the API says no. */
  async function optimistically(change: () => void): Promise<() => void> {
    // A reload in flight would overwrite the new state with old data.
    await queryClient.cancelQueries({ queryKey: ['tasks'] });
    const before = queryClient.getQueriesData<ColumnData>({ queryKey: ['tasks'] });
    withViewTransition(change);
    return () =>
      withViewTransition(() =>
        before.forEach(([key, data]) => queryClient.setQueryData(key, data)),
      );
  }

  function fail(error: unknown, _input: unknown, undo?: () => void) {
    undo?.();
    showToast('error', messageFor(error));
  }

  // Its errors are shown next to the form, not as a toast.
  const create = useMutation({
    mutationFn: api.create,
    onSuccess: () => showToast('success', 'Tarea creada'),
    onSettled: reload,
  });

  const move = useMutation({
    mutationKey: CHANGE,
    mutationFn: ({ task, status }: { task: Task; status: TaskStatus }) =>
      api.changeStatus(task.id, { status, version: task.version }),
    onMutate: ({ task, status }) =>
      optimistically(() => {
        patch(task.status, (column) => withoutTask(column, task.id));
        patch(status, (column) =>
          withTask(column, { ...task, status, version: task.version + 1 }),
        );
      }),
    onSuccess: (_task, { status }) =>
      status === 'completed'
        ? showToast('celebrate', '¡Tarea completada!')
        : showToast('success', `Movida a ${STATUS_LABELS[status]}`),
    onError: fail,
    onSettled: reload,
  });

  const edit = useMutation({
    mutationKey: CHANGE,
    mutationFn: ({ task, ...changes }: { task: Task; title: string; description: string }) =>
      api.update(task.id, { ...changes, version: task.version }),
    onSuccess: () => showToast('success', 'Cambios guardados'),
    onError: (error) => showToast('error', messageFor(error)),
    onSettled: reload,
  });

  const remove = useMutation({
    mutationKey: CHANGE,
    mutationFn: ({ task }: { task: Task }) => api.remove(task.id),
    onMutate: ({ task }) =>
      optimistically(() => patch(task.status, (column) => withoutTask(column, task.id))),
    onSuccess: () => showToast('success', 'Tarea eliminada'),
    onError: fail,
    onSettled: reload,
  });

  /** Tasks with a change on its way: their buttons wait. */
  const busyIds = useMutationState({
    filters: { mutationKey: CHANGE, status: 'pending' },
    select: (mutation) => (mutation.state.variables as { task: Task }).task.id,
  });

  return { create, move, edit, remove, busyIds };
}
