import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
// Global styles first: feature styles (imported by their components) build on them.
import './styles/tokens.css';
import './styles/base.css';
import './components/ui.css';

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { ApiError, setUnauthorizedHandler } from './api/http';
import { App } from './App';
import { expireSession } from './features/auth/session';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // A 4xx will fail again; only transient failures are worth one retry.
      retry: (failures, error) =>
        failures < 1 && !(error instanceof ApiError && error.status >= 400 && error.status < 500),
    },
  },
});

setUnauthorizedHandler(() => {
  // Drop the cache so the next user never sees this one's tasks.
  queryClient.clear();
  expireSession();
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <App />
    </QueryClientProvider>
  </StrictMode>,
);
