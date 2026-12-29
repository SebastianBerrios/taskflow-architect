import { ApiError } from './http';

const MESSAGES: Record<string, string> = {
  network: 'No se pudo conectar con el servidor.',
  invalid_credentials: 'Correo o contraseña incorrectos.',
  email_already_registered: 'Ese correo ya está registrado.',
  concurrent_modification:
    'La tarea cambió en otra sesión. Se recargó la lista: revisa e inténtalo otra vez.',
  invalid_status_transition: 'La tarea no puede pasar a ese estado.',
  service_unavailable: 'El servicio de reportes no está disponible. Inténtalo en un momento.',
  too_many_requests: 'Demasiados intentos. Espera un minuto.',
  not_found: 'La tarea ya no existe.',
};

export function messageFor(error: unknown): string {
  if (!(error instanceof ApiError)) return 'Ocurrió un error inesperado.';
  if (error.code === 'validation_error') return `Revisa los datos: ${error.message}`;
  return MESSAGES[error.code] ?? `El servidor respondió con un error (${error.status}).`;
}
