/** Typed client of the API: components never build URLs or read responses. */
import { send, sendJson } from './http';

export type TaskStatus = 'pending' | 'in_progress' | 'completed';

export interface Task {
  id: string;
  title: string;
  description: string | null;
  status: TaskStatus;
  version: number;
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
}

export interface TaskPage {
  items: Task[];
  total: number;
  page: number;
  pageSize: number;
}

export interface TaskReport {
  generatedAt: string;
  totals: { all: number; pending: number; inProgress: number; completed: number };
  completionRate: number;
  averageResolutionSeconds: number | null;
  lastEventAt: string | null;
}

export interface Credentials {
  email: string;
  password: string;
}

export const authApi = {
  register: (credentials: Credentials) =>
    sendJson<{ id: string }>('/auth/register', { method: 'POST', body: credentials }),
  login: (credentials: Credentials) =>
    sendJson<{ accessToken: string }>('/auth/login', {
      method: 'POST',
      body: credentials,
    }),
};

export function tasksApi(token: string) {
  return {
    list({ status, page }: { status?: TaskStatus; page: number }) {
      const query = new URLSearchParams({ page: String(page), pageSize: '10' });
      if (status) query.set('status', status);
      return sendJson<TaskPage>(`/tasks?${query}`, { token });
    },
    create: (body: { title: string; description?: string }) =>
      sendJson<Task>('/tasks', { method: 'POST', body, token }),
    update: (id: string, body: { title: string; description: string; version: number }) =>
      sendJson<Task>(`/tasks/${id}`, { method: 'PATCH', body, token }),
    changeStatus: (id: string, body: { status: TaskStatus; version: number }) =>
      sendJson<Task>(`/tasks/${id}/status`, { method: 'PATCH', body, token }),
    remove: (id: string) => sendJson<void>(`/tasks/${id}`, { method: 'DELETE', token }),
  };
}

export function reportsApi(token: string) {
  return {
    tasks: () => sendJson<TaskReport>('/reports/tasks', { token }),
    tasksCsv: async () => (await send('/reports/tasks?format=csv', { token })).blob(),
  };
}
