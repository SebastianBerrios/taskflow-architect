import { messageFor } from '../api/error-messages';
import { Button } from './Button';
import { Icon } from './Icon';

export function ErrorMessage({
  error,
  onRetry,
}: {
  error: unknown;
  onRetry?: () => void;
}) {
  if (!error) return null;
  return (
    <div role="alert" className="error">
      <Icon name="alert" />
      <span>{messageFor(error)}</span>
      {onRetry && (
        <Button variant="ghost" icon="reopen" onClick={onRetry}>
          Reintentar
        </Button>
      )}
    </div>
  );
}
