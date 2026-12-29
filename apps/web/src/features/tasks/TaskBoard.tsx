import { useMemo, useState, type CSSProperties } from 'react';
import { tasksApi, type Task, type TaskStatus } from '../../api/taskflow';
import './board.css';
import { NewTaskForm } from './NewTaskForm';
import { canMove, STATUS_LABELS, STATUSES } from './status';
import { TaskCard } from './TaskCard';
import { TaskColumn, type DropState } from './TaskColumn';
import { useColumn, useTaskActions } from './useTasks';

/** Tabs on a phone, three columns side by side on a wide screen. */
export function TaskBoard({ token }: { token: string }) {
  const api = useMemo(() => tasksApi(token), [token]);
  const columns = {
    pending: useColumn(api, 'pending'),
    in_progress: useColumn(api, 'in_progress'),
    completed: useColumn(api, 'completed'),
  };
  const { create, move, edit, remove, busyIds } = useTaskActions(api);

  const [tab, setTab] = useState<TaskStatus>('pending');
  const [dragging, setDragging] = useState<Task | null>(null);
  const [over, setOver] = useState<TaskStatus | null>(null);

  function endDrag() {
    setDragging(null);
    setOver(null);
  }

  function dropState(status: TaskStatus): DropState {
    if (!dragging) return undefined;
    if (dragging.status === status) return 'source';
    if (!canMove(dragging.status, status)) return 'invalid';
    return over === status ? 'over' : 'valid';
  }

  return (
    <section className="board-area" aria-label="Tareas">
      <NewTaskForm
        pending={create.isPending}
        error={create.error}
        onCreate={(task, done) =>
          create.mutate(task, {
            onSuccess: () => {
              done();
              setTab('pending'); // where the new task shows up
            },
          })
        }
      />

      <div
        className="tabs"
        role="tablist"
        aria-label="Estado"
        style={{ '--index': STATUSES.indexOf(tab) } as CSSProperties}
      >
        <span className="tab-indicator" aria-hidden="true" />
        {STATUSES.map((status) => (
          <button
            key={status}
            type="button"
            role="tab"
            aria-selected={tab === status}
            onClick={() => setTab(status)}
          >
            <span>{STATUS_LABELS[status]}</span>
            <span className="count">{columns[status].data?.pages[0]?.total ?? '…'}</span>
          </button>
        ))}
      </div>

      <div className="board">
        {STATUSES.map((status, order) => (
          <TaskColumn
            key={status}
            status={status}
            column={columns[status]}
            order={order}
            active={tab === status}
            drop={dropState(status)}
            onDragOverColumn={(isOver) => setOver(isOver ? status : null)}
            onDropCard={() => {
              if (dragging && canMove(dragging.status, status)) {
                move.mutate({ task: dragging, status });
              }
              endDrag();
            }}
            renderTask={(task) => (
              <TaskCard
                key={task.id}
                task={task}
                busy={busyIds.includes(task.id)}
                isNew={create.data?.id === task.id}
                onMove={(next) => move.mutate({ task, status: next })}
                onEdit={(changes, done) =>
                  edit.mutate({ task, ...changes }, { onSuccess: done })
                }
                onDelete={() => remove.mutate({ task })}
                onDragStart={() => setDragging(task)}
                onDragEnd={endDrag}
              />
            )}
          />
        ))}
      </div>
      <p className="hint board-hint">Arrastra las tarjetas entre columnas o usa sus botones.</p>
    </section>
  );
}
