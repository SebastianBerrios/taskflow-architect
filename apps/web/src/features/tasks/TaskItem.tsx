import { useState, type FormEvent } from 'react';
import type { Task, TaskStatus } from '../../api/taskflow';
import { field } from '../../components/form-field';

export const STATUS_LABELS: Record<TaskStatus, string> = {
  pending: 'Pendiente',
  in_progress: 'En progreso',
  completed: 'Completada',
};

/** Mirrors the domain rule to offer only valid moves; the API still enforces it. */
const ACTIONS: Record<TaskStatus, [TaskStatus, string][]> = {
  pending: [
    ['in_progress', 'Empezar'],
    ['completed', 'Completar'],
  ],
  in_progress: [
    ['completed', 'Completar'],
    ['pending', 'Pausar'],
  ],
  completed: [['pending', 'Reabrir']],
};

interface Props {
  task: Task;
  busy: boolean;
  onStatus: (status: TaskStatus) => void;
  onEdit: (changes: { title: string; description: string }, done: () => void) => void;
  onDelete: () => void;
}

export function TaskItem({ task, busy, onStatus, onEdit, onDelete }: Props) {
  const [editing, setEditing] = useState(false);
  const [confirming, setConfirming] = useState(false);

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    onEdit(
      {
        title: field(form, 'title'),
        description: field(form, 'description'),
      },
      () => setEditing(false),
    );
  }

  if (editing) {
    return (
      <li className="task">
        <form onSubmit={save}>
          <input
            name="title"
            aria-label="Título"
            defaultValue={task.title}
            maxLength={120}
            required
          />
          <textarea
            name="description"
            aria-label="Descripción"
            defaultValue={task.description ?? ''}
            maxLength={2000}
          />
          <div className="actions">
            <button type="submit" disabled={busy}>
              Guardar
            </button>
            <button type="button" onClick={() => setEditing(false)}>
              Cancelar
            </button>
          </div>
        </form>
      </li>
    );
  }

  return (
    <li className="task">
      <div>
        <strong>{task.title}</strong>
        <span className={`badge ${task.status}`}>{STATUS_LABELS[task.status]}</span>
        {task.description && <p>{task.description}</p>}
      </div>
      <div className="actions">
        {ACTIONS[task.status].map(([status, label]) => (
          <button key={status} type="button" disabled={busy} onClick={() => onStatus(status)}>
            {label}
          </button>
        ))}
        <button type="button" disabled={busy} onClick={() => setEditing(true)}>
          Editar
        </button>
        <button
          type="button"
          className="danger"
          disabled={busy}
          onClick={() => (confirming ? onDelete() : setConfirming(true))}
          onBlur={() => setConfirming(false)}
        >
          {confirming ? '¿Confirmar?' : 'Eliminar'}
        </button>
      </div>
    </li>
  );
}
