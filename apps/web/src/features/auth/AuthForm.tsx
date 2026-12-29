import { useMutation } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { authApi, type Credentials } from '../../api/taskflow';
import { ErrorMessage } from '../../components/ErrorMessage';
import { field } from '../../components/form-field';
import { signIn } from './session';

export function AuthForm({ expired }: { expired: boolean }) {
  const [registering, setRegistering] = useState(false);

  const authenticate = useMutation({
    mutationFn: async (credentials: Credentials) => {
      if (registering) await authApi.register(credentials);
      return authApi.login(credentials);
    },
    onSuccess: ({ accessToken }, { email }) => signIn(accessToken, email),
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    authenticate.mutate({
      email: field(form, 'email'),
      password: field(form, 'password'),
    });
  }

  return (
    <section className="card auth">
      <h2>{registering ? 'Crear cuenta' : 'Iniciar sesión'}</h2>
      {expired && <p role="status">Tu sesión expiró. Vuelve a entrar.</p>}

      <form onSubmit={submit}>
        <label>
          Correo
          <input name="email" type="email" autoComplete="email" required />
        </label>
        <label>
          Contraseña
          <input
            name="password"
            type="password"
            autoComplete={registering ? 'new-password' : 'current-password'}
            minLength={registering ? 8 : undefined}
            required
          />
        </label>
        <button type="submit" disabled={authenticate.isPending}>
          {authenticate.isPending ? 'Enviando…' : registering ? 'Registrarme' : 'Entrar'}
        </button>
      </form>

      <ErrorMessage error={authenticate.error} />
      <button
        type="button"
        className="link"
        onClick={() => {
          setRegistering(!registering);
          authenticate.reset();
        }}
      >
        {registering ? 'Ya tengo cuenta' : 'Crear una cuenta'}
      </button>
    </section>
  );
}
