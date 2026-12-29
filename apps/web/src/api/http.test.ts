import { afterEach, describe, expect, it, vi } from 'vitest';
import { messageFor } from './error-messages';
import { ApiError, sendJson, setUnauthorizedHandler } from './http';

const respond = (status: number, body: string, type = 'application/problem+json') =>
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response(body, { status, headers: { 'content-type': type } })),
  );

afterEach(() => vi.unstubAllGlobals());

describe('API client', () => {
  it('turns problem details into a typed error', async () => {
    respond(409, JSON.stringify({ type: 'urn:taskflow:problem:concurrent_modification' }));

    const error = await sendJson('/tasks').catch((e: unknown) => e);

    expect(error).toMatchObject({ status: 409, code: 'concurrent_modification' });
    expect(messageFor(error)).toContain('cambió en otra sesión');
  });

  it('copes with a proxy error page that is not JSON', async () => {
    respond(502, '<html>Bad Gateway</html>', 'text/html');

    await expect(sendJson('/tasks')).rejects.toMatchObject({ status: 502, code: 'unknown' });
  });

  it('reports a network failure as such', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Promise.reject(new TypeError('offline'))));

    await expect(sendJson('/tasks')).rejects.toEqual(
      new ApiError(0, 'network', 'The server could not be reached'),
    );
  });

  it('ends the session only when an authenticated request is rejected', async () => {
    const onUnauthorized = vi.fn();
    setUnauthorizedHandler(onUnauthorized);
    respond(401, '{}');

    await expect(sendJson('/auth/login', { method: 'POST' })).rejects.toThrow();
    expect(onUnauthorized).not.toHaveBeenCalled();

    await expect(sendJson('/tasks', { token: 'expired' })).rejects.toThrow();
    expect(onUnauthorized).toHaveBeenCalledOnce();
  });
});
