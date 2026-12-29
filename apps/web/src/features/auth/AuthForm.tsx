import { useMutation } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { authApi, type Credentials } from '../../api/taskflow';
import { Button } from '../../components/Button';
import { ErrorMessage } from '../../components/ErrorMessage';
import { field } from '../../components/form-field';
import { withViewTransition } from '../../components/motion';
import './auth.css';
import { FlowArt } from './FlowArt';
import { signIn } from './session';

export function AuthForm({ expired }: { expired: boolean }) {
  const [registering, setRegistering] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const authenticate = useMutation({
    mutationFn: async (credentials: Credentials) => {
      if (registering) await authApi.register(credentials);
      return authApi.login(credentials);
    },
    onSuccess: ({ accessToken }, { email }) =>
      withViewTransition(() => signIn(accessToken, email)),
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
    <div className="auth">
      <section className="auth-hero rise">
        <h2>
          Tus tareas, <em>en calma</em> y en movimiento.
        </h2>
        <p>Anota, avanza y completa. TaskFlow te muestra cómo va tu flujo.</p>
        <FlowArt />
      </section>

      <section className="panel auth-card rise">
        <h2>{registering ? 'Crear cuenta' : 'Iniciar sesión'}</h2>
        {expired && (
          <p role="status" className="notice">
            Tu sesión expiró. Vuelve a entrar.
          </p>
        )}

        <form onSubmit={submit}>
          <label className="field">
            Correo
            <input className="input" name="email" type="email" autoComplete="email" required />
          </label>
          <div className="field">
            <label htmlFor="password">Contraseña</label>
            <div className="password">
              <input
                id="password"
                className="input"
                name="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete={registering ? 'new-password' : 'current-password'}
                minLength={registering ? 8 : undefined}
                required
              />
              <button type="button" onClick={() => setShowPassword(!showPassword)}>
                {showPassword ? 'Ocultar' : 'Mostrar'}
              </button>
            </div>
            {registering && <span className="hint">Mínimo 8 caracteres.</span>}
          </div>
          <Button type="submit" variant="primary" loading={authenticate.isPending}>
            {authenticate.isPending ? 'Enviando…' : registering ? 'Registrarme' : 'Entrar'}
          </Button>
        </form>

        <ErrorMessage error={authenticate.error} />
        <Button
          variant="ghost"
          onClick={() => {
            setRegistering(!registering);
            authenticate.reset();
          }}
        >
          {registering ? 'Ya tengo cuenta' : 'Crear una cuenta'}
        </Button>
      </section>
    </div>
  );
}
