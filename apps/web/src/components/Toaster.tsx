import { useEffect, type CSSProperties } from 'react';
import { Icon } from './Icon';
import { dismissToast, useToasts, type Toast } from './toast';

const DURATION_MS = 4000;

export function Toaster() {
  const toasts = useToasts();
  return (
    <div className="toaster">
      {toasts.map((toast) => (
        <ToastItem key={toast.id} toast={toast} />
      ))}
    </div>
  );
}

function ToastItem({ toast }: { toast: Toast }) {
  useEffect(() => {
    const timer = setTimeout(() => dismissToast(toast.id), DURATION_MS);
    return () => clearTimeout(timer);
  }, [toast.id]);

  return (
    <div
      role={toast.kind === 'error' ? 'alert' : 'status'}
      className={`toast ${toast.kind}`}
      style={{ '--duration': `${DURATION_MS}ms` } as CSSProperties}
    >
      <span className="toast-icon">
        <Icon name={toast.kind === 'error' ? 'alert' : 'check'} />
        {toast.kind === 'celebrate' && <Burst />}
      </span>
      <span>{toast.message}</span>
      <button type="button" aria-label="Cerrar aviso" onClick={() => dismissToast(toast.id)}>
        <Icon name="close" />
      </button>
    </div>
  );
}

/** Petals flying out of the check mark when a task is completed. */
function Burst() {
  return (
    <span className="burst" aria-hidden="true">
      {Array.from({ length: 10 }, (_, index) => (
        <i key={index} style={{ '--angle': `${index * 36}deg` } as CSSProperties} />
      ))}
    </span>
  );
}
