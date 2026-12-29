import type { CSSProperties, ReactNode } from 'react';
import type { Task, TaskStatus } from '../../api/taskflow';
import { Button } from '../../components/Button';
import { ErrorMessage } from '../../components/ErrorMessage';
import { STATUS_LABELS } from './status';
import type { useColumn } from './useTasks';

/** How the column looks while a card is being dragged. */
export type DropState = 'source' | 'valid' | 'over' | 'invalid' | undefined;

const EMPTY: Record<TaskStatus, string> = {
  pending: 'Nada pendiente. Qué calma.',
  in_progress: 'Nada en marcha. Elige una tarea y empieza.',
  completed: 'Aquí aparecerán tus logros.',
};

interface Props {
  status: TaskStatus;
  column: ReturnType<typeof useColumn>;
  order: number;
  active: boolean;
  drop: DropState;
  onDragOverColumn: (over: boolean) => void;
  onDropCard: () => void;
  renderTask: (task: Task) => ReactNode;
}

export function TaskColumn({ status, column, order, active, drop, ...props }: Props) {
  const tasks = column.data?.pages.flatMap((page) => page.items) ?? [];
  // Unknown until the first page arrives: showing 0 would be a lie.
  const total = column.data?.pages[0]?.total ?? '…';
  const accepts = drop === 'valid' || drop === 'over';

  return (
    <section
      className="column rise"
      data-status={status}
      data-active={active}
      data-drop={drop}
      aria-labelledby={`column-${status}`}
      style={{ '--order': order } as CSSProperties}
      onDragOver={(event) => {
        if (!accepts) return;
        event.preventDefault(); // without this the browser rejects the drop
        props.onDragOverColumn(true);
      }}
      onDragLeave={(event) => {
        // Moving over a child also fires this: only react when really leaving.
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
          props.onDragOverColumn(false);
        }
      }}
      onDrop={(event) => {
        event.preventDefault();
        props.onDropCard();
      }}
    >
      <header className="column-head">
        <h3 id={`column-${status}`}>{STATUS_LABELS[status]}</h3>
        <span className="count">{total}</span>
      </header>

      <ErrorMessage error={column.error} onRetry={() => void column.refetch()} />
      {column.isPending && <CardSkeletons />}

      <ul className="tasks">{tasks.map(props.renderTask)}</ul>

      {column.isSuccess && tasks.length === 0 && (
        <div className="empty">
          <EmptyArt />
          <p>{EMPTY[status]}</p>
        </div>
      )}

      {column.hasNextPage && (
        <Button
          variant="ghost"
          loading={column.isFetchingNextPage}
          onClick={() => void column.fetchNextPage()}
        >
          Ver más
        </Button>
      )}
    </section>
  );
}

function CardSkeletons() {
  return (
    <div role="status" className="tasks">
      <span className="sr-only">Cargando tareas…</span>
      {[70, 55, 80].map((width) => (
        <div className="task" key={width} aria-hidden="true">
          <span className="skeleton" style={{ width: `${width}%` }} />
          <span className="skeleton" style={{ width: '40%' }} />
        </div>
      ))}
    </div>
  );
}

/** A floating card with a few sparkles around it. */
function EmptyArt() {
  return (
    <svg className="empty-art" viewBox="0 0 120 90" aria-hidden="true">
      <ellipse className="ground" cx="60" cy="80" rx="30" ry="4" />
      <g className="floating">
        <rect x="32" y="18" width="56" height="46" rx="10" />
        <path d="M44 34h32M44 45h20" />
      </g>
      <circle className="spark" cx="20" cy="30" r="3" />
      <circle className="spark" cx="101" cy="22" r="4" />
      <circle className="spark" cx="98" cy="62" r="2.5" />
    </svg>
  );
}
