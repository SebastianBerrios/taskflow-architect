import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ReportPanel } from './ReportPanel';

function renderPanel(status: number, body: unknown) {
  // Reduced motion: numbers are final at once instead of counting up.
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response(JSON.stringify(body), { status })),
  );
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ReportPanel token="t" />
    </QueryClientProvider>,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Generar reporte' }));
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('ReportPanel', () => {
  it('shows the metrics', async () => {
    renderPanel(200, {
      totals: { all: 4, pending: 1, inProgress: 0, completed: 3 },
      completionRate: 0.75,
      averageResolutionSeconds: 7200,
      lastEventAt: null,
    });

    expect(await screen.findByText('75 %')).toBeTruthy();
    expect(screen.getByText('2.0 h')).toBeTruthy();
  });

  it('explains that the report service is down', async () => {
    renderPanel(503, { type: 'urn:taskflow:problem:service_unavailable' });

    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('no está disponible');
  });
});
