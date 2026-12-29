import { useMutation } from '@tanstack/react-query';
import { useMemo, type CSSProperties } from 'react';
import { reportsApi, type TaskReport } from '../../api/taskflow';
import { AnimatedNumber } from '../../components/AnimatedNumber';
import { Button } from '../../components/Button';
import { ErrorMessage } from '../../components/ErrorMessage';
import { showToast } from '../../components/toast';
import { ProgressRing } from './ProgressRing';
import './report.css';

export function ReportPanel({ token }: { token: string }) {
  const api = useMemo(() => reportsApi(token), [token]);
  const report = useMutation({ mutationFn: api.tasks });
  const download = useMutation({
    mutationFn: api.tasksCsv,
    onSuccess: (file) => {
      saveFile(file, 'task-report.csv');
      showToast('success', 'Reporte descargado');
    },
  });

  return (
    <section className="panel report rise">
      <div className="report-head">
        <h2>Reporte</h2>
        <div className="report-actions">
          <Button
            variant="primary"
            icon="chart"
            loading={report.isPending}
            onClick={() => report.mutate()}
          >
            {report.isPending ? 'Generando…' : 'Generar reporte'}
          </Button>
          <Button icon="download" loading={download.isPending} onClick={() => download.mutate()}>
            Descargar CSV
          </Button>
        </div>
      </div>

      <ErrorMessage error={report.error ?? download.error} />
      {report.isIdle && <p className="hint">Genera el reporte para ver cómo va tu flujo.</p>}
      {report.isPending && <ReportSkeleton />}
      {report.data && <Metrics report={report.data} />}
    </section>
  );
}

function Metrics({ report }: { report: TaskReport }) {
  const { totals, averageResolutionSeconds, lastEventAt } = report;
  const bars = [
    { tone: 'pending', label: 'Pendientes', count: totals.pending },
    { tone: 'in_progress', label: 'En progreso', count: totals.inProgress },
    { tone: 'completed', label: 'Completadas', count: totals.completed },
  ];

  return (
    <>
      <div className="report-grid">
        <ProgressRing value={report.completionRate} />

        <dl className="bars">
          {bars.map(({ tone, label, count }, index) => (
            <div key={tone} className="bar" data-status={tone}>
              <dt>{label}</dt>
              <dd>
                <span className="bar-track">
                  <span
                    className="bar-fill"
                    style={
                      {
                        '--size': totals.all ? count / totals.all : 0,
                        '--delay': `${index * 120}ms`,
                      } as CSSProperties
                    }
                  />
                </span>
                <AnimatedNumber value={count} />
              </dd>
            </div>
          ))}
        </dl>

        <p className="average rise">
          <span>Tiempo promedio de resolución</span>
          <strong>{formatDuration(averageResolutionSeconds)}</strong>
        </p>
      </div>

      {/* The worker is fed by events, so the figures can lag a moment behind. */}
      <p className="hint">
        {lastEventAt
          ? `Datos hasta el ${new Date(lastEventAt).toLocaleString()}. Un cambio recién hecho puede tardar un instante en aparecer.`
          : 'Todavía no hay eventos procesados.'}
      </p>
    </>
  );
}

function ReportSkeleton() {
  return (
    <div role="status" className="report-grid">
      <span className="sr-only">Generando reporte…</span>
      <span className="skeleton ring-skeleton" aria-hidden="true" />
      <div className="bars" aria-hidden="true">
        <span className="skeleton" style={{ width: '90%' }} />
        <span className="skeleton" style={{ width: '65%' }} />
        <span className="skeleton" style={{ width: '80%' }} />
      </div>
    </div>
  );
}

function formatDuration(seconds: number | null): string {
  if (seconds === null) return '—';
  if (seconds < 60) return `${Math.round(seconds)} s`;
  if (seconds < 3600) return `${Math.round(seconds / 60)} min`;
  return `${(seconds / 3600).toFixed(1)} h`;
}

function saveFile(file: Blob, name: string): void {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(file);
  link.download = name;
  link.click();
  URL.revokeObjectURL(link.href);
}
