import { AuthForm } from './features/auth/AuthForm';
import { signOut, useSession } from './features/auth/session';
import { ReportPanel } from './features/report/ReportPanel';
import { TasksPanel } from './features/tasks/TasksPanel';

export function App() {
  const { token, email, expired } = useSession();

  return (
    <main>
      <header>
        <h1>TaskFlow</h1>
        {token && (
          <div>
            <span>{email}</span>
            <button type="button" onClick={signOut}>
              Salir
            </button>
          </div>
        )}
      </header>

      {token ? (
        <>
          <TasksPanel token={token} />
          <ReportPanel token={token} />
        </>
      ) : (
        <AuthForm expired={expired} />
      )}
    </main>
  );
}
