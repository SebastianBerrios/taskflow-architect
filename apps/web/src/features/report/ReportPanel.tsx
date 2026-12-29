import { useMutation } from '@tanstack/react-query';
import { useMemo } from 'react';
import { reportsApi, type TaskReport } from '../../api/taskflow';
import { ErrorMessage } from '../../components/ErrorMessage';

export function ReportPanel({ token }: { token: string }) {
  const api = useMemo(() => reportsApi(token), [token]);
  const report = useMutation({ mutationFn: api.tasks });
  const download = useMutation({
    mutationFn: api.tasksCsv,
    onSuccess: (file) => saveFile(file, 'task-report.csv'),
  });

  return (
    <section className="card">
      <h2>Reporte</h2>
      <div className="actions">
        <button type="button" disabled={report.isPending} onClick={() => report.mutate()}>
          {report.isPending ? 'Generando…' : 'Generar reporte'}
        </button>
        <button type="button" disabled={download.isPending} onClick={() => download.mutate()}>
          Descargar CSV
        </button>
      </div>

      <ErrorMessage error={report.error ?? download.error} />
      {report.data && <Metrics report={report.data} />}
    </section>
  );
}

function Metrics({ report }: { report: TaskReport }) {
  const { totals, averageResolutionSeconds, lastEventAt } = report;
  const metrics: [string, string | number][] = [
    ['Pendientes', totals.pending],
    ['En progreso', totals.inProgress],
    ['Completadas', totals.completed],
    ['Avance', `${Math.round(report.completionRate * 100)} %`],
    ['Tiempo promedio de resolución', formatDuration(averageResolutionSeconds)],
  ];

  return (
    <>
      <dl className="metrics">
        {metrics.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
      {/* The worker is fed by events, so the figures can lag a moment behind. */}
      <p className="hint">
        {lastEventAt
          ? `Datos hasta el ${new Date(lastEventAt).toLocaleString()}. Un cambio recién hecho puede tardar un instante en aparecer.`
          : 'Todavía no hay eventos procesados.'}
      </p>
    </>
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
