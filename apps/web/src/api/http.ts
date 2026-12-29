/** Every failure the UI can see, whether it came from the API or the network. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  body?: unknown;
  token?: string;
}

let onUnauthorized = (): void => {};

/** Called when a request sent with a token is rejected: the session is over. */
export function setUnauthorizedHandler(handler: () => void): void {
  onUnauthorized = handler;
}

export async function send(path: string, options: RequestOptions = {}): Promise<Response> {
  const { method = 'GET', body, token } = options;
  const headers = new Headers();
  if (body !== undefined) headers.set('Content-Type', 'application/json');
  if (token) headers.set('Authorization', `Bearer ${token}`);

  let response: Response;
  try {
    response = await fetch(`/api${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(10_000),
    });
  } catch {
    throw new ApiError(0, 'network', 'The server could not be reached');
  }

  if (response.ok) return response;
  if (response.status === 401 && token) onUnauthorized();
  throw await toApiError(response);
}

export async function sendJson<T>(path: string, options?: RequestOptions): Promise<T> {
  const response = await send(path, options);
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

/** Reads `application/problem+json`; anything else (a proxy page) stays generic. */
async function toApiError(response: Response): Promise<ApiError> {
  const problem = (await response.json().catch(() => ({}))) as {
    type?: string;
    detail?: string;
    errors?: string[];
  };
  return new ApiError(
    response.status,
    problem.type?.split(':').pop() ?? 'unknown',
    problem.errors?.join('. ') ?? problem.detail ?? response.statusText,
  );
}
