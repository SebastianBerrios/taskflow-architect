import { useState, type FormEvent } from 'react';
import type { Task, TaskStatus } from '../../api/taskflow';
import { Button } from '../../components/Button';
import { field } from '../../components/form-field';
import { ACTIONS } from './status';

interface Props {
  task: Task;
  busy: boolean;
  isNew: boolean;
  onMove: (status: TaskStatus) => void;
  onEdit: (changes: { title: string; description: string }, done: () => void) => void;
  onDelete: () => void;
  onDragStart: () => void;
  onDragEnd: () => void;
}

export function TaskCard({ task, busy, isNew, onMove, onEdit, onDelete, ...drag }: Props) {
  const [editing, setEditing] = useState(false);
  const [confirming, setConfirming] = useState(false);

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    onEdit(
      { title: field(form, 'title'), description: field(form, 'description') },
      () => setEditing(false),
    );
  }

  return (
    <li
      className={isNew ? 'task is-new' : 'task'}
      aria-busy={busy || undefined}
      // Lets the browser animate this card from one column to another.
      style={{ viewTransitionName: `task-${task.id}` }}
      draggable={!editing && !busy}
      onDragStart={(event) => {
        event.dataTransfer.effectAllowed = 'move';
        event.dataTransfer.setData('text/plain', task.title); // Firefox needs data
        drag.onDragStart();
      }}
      onDragEnd={drag.onDragEnd}
    >
      {editing ? (
        // A new version resets the form, so it never shows old values.
        <form key={task.version} onSubmit={save} className="task-edit">
          <input
            name="title"
            className="input"
            aria-label="Título"
            defaultValue={task.title}
            maxLength={120}
            required
          />
          <textarea
            name="description"
            className="input"
            aria-label="Descripción"
            defaultValue={task.description ?? ''}
            maxLength={2000}
          />
          <div className="task-actions">
            <Button type="submit" variant="primary" icon="check" loading={busy}>
              Guardar
            </Button>
            <Button variant="ghost" onClick={() => setEditing(false)}>
              Cancelar
            </Button>
          </div>
        </form>
      ) : (
        <>
          <div className="task-head">
            <h4>{task.title}</h4>
            <Button
              variant="ghost"
              icon="pencil"
              className="icon-only"
              aria-label="Editar"
              disabled={busy}
              onClick={() => setEditing(true)}
            />
            <Button
              variant={confirming ? 'danger' : 'ghost'}
              icon="trash"
              className={confirming ? undefined : 'icon-only'}
              aria-label={confirming ? undefined : 'Eliminar'}
              disabled={busy}
              onClick={() => (confirming ? onDelete() : setConfirming(true))}
              onBlur={() => setConfirming(false)}
            >
              {confirming ? '¿Confirmar?' : null}
            </Button>
          </div>
          {task.description && <p>{task.description}</p>}
          <div className="task-actions">
            {ACTIONS[task.status].map(({ to, label, icon }) => (
              <Button key={to} icon={icon} disabled={busy} onClick={() => onMove(to)}>
                {label}
              </Button>
            ))}
          </div>
        </>
      )}
    </li>
  );
}
