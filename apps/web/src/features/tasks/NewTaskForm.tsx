import type { FormEvent } from 'react';
import { Button } from '../../components/Button';
import { ErrorMessage } from '../../components/ErrorMessage';
import { field } from '../../components/form-field';

interface Props {
  pending: boolean;
  error: unknown;
  onCreate: (task: { title: string; description?: string }, done: () => void) => void;
}

/** The description appears once you start writing (CSS only, see board.css). */
export function NewTaskForm({ pending, error, onCreate }: Props) {
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    onCreate(
      {
        title: field(data, 'title'),
        description: field(data, 'description') || undefined,
      },
      () => form.reset(),
    );
  }

  return (
    <form onSubmit={submit} className="composer panel rise">
      <div className="composer-row">
        <input
          name="title"
          className="input"
          placeholder="¿Qué quieres hacer?"
          aria-label="Título"
          maxLength={120}
          required
        />
        <Button type="submit" variant="primary" icon="plus" loading={pending}>
          {pending ? 'Creando…' : 'Crear'}
        </Button>
      </div>
      <div className="composer-extra">
        <div>
          <textarea
            name="description"
            className="input"
            placeholder="Descripción (opcional)"
            aria-label="Descripción"
            rows={2}
            maxLength={2000}
          />
        </div>
      </div>
      <ErrorMessage error={error} />
    </form>
  );
}
