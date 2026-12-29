import { Button } from './components/Button';
import { Logo } from './components/Logo';
import { withViewTransition } from './components/motion';
import { ThemeToggle } from './components/ThemeToggle';
import { Toaster } from './components/Toaster';
import { TopProgress } from './components/TopProgress';
import { AuthForm } from './features/auth/AuthForm';
import { signOut, useSession } from './features/auth/session';
import { ReportPanel } from './features/report/ReportPanel';
import { TaskBoard } from './features/tasks/TaskBoard';

export function App() {
  const { token, email, expired } = useSession();

  return (
    <div className="shell">
      <TopProgress />

      <header className="topbar">
        <h1>
          <Logo />
        </h1>
        <div className="topbar-actions">
          {token && <span className="user-email">{email}</span>}
          <ThemeToggle />
          {token && (
            <Button variant="ghost" icon="logout" onClick={() => withViewTransition(signOut)}>
              Salir
            </Button>
          )}
        </div>
      </header>

      <main>
        {token ? (
          <div className="stack">
            <TaskBoard token={token} />
            <ReportPanel token={token} />
          </div>
        ) : (
          <AuthForm expired={expired} />
        )}
      </main>

      <Toaster />
    </div>
  );
}
