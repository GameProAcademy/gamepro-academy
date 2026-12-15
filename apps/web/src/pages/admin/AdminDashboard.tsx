import { useMutation, useQuery } from '@tanstack/react-query';
import { Button, Card, Spinner } from '../../components/ui';
import { api } from '../../lib/api';

const LABELS: Record<string, string> = {
  students: 'Contas',
  courses: 'Cursos',
  published: 'Cursos publicados',
  drafts: 'Cursos em rascunho',
  lessons: 'Aulas',
  enrollments: 'Matrículas',
  completedLessons: 'Aulas concluídas',
};

export function AdminDashboard() {
  const stats = useQuery({
    queryKey: ['admin-stats'],
    queryFn: () => api<Record<string, number>>('/v1/admin/stats'),
  });
  return (
    <div>
      <h1 className="mb-6 text-2xl font-bold">Painel</h1>
      {stats.isLoading && <Spinner label="Carregando…" />}
      {stats.isError && (
        <p className="text-red-300">Não foi possível carregar as métricas da API.</p>
      )}
      {stats.data && (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {Object.entries(LABELS).map(([k, label]) => (
            <Card key={k}>
              <p className="text-sm text-white/60">{label}</p>
              <p className="mt-1 text-3xl font-bold text-lime-brand">{stats.data[k] ?? 0}</p>
            </Card>
          ))}
        </div>
      )}
      <p className="mt-6 text-xs text-white/40">
        Dados lidos do banco em tempo real; nenhuma métrica é estimada.
      </p>
      <StorageSelftest />
    </div>
  );
}

function StorageSelftest() {
  const run = useMutation({
    mutationFn: () =>
      api<{ ok: boolean; at: string; steps: Record<string, Record<string, unknown>> }>(
        '/v1/admin/storage/selftest',
        { method: 'POST' },
      ),
  });
  return (
    <Card className="mt-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-semibold">Diagnóstico de armazenamento (R2)</h2>
          <p className="text-xs text-white/50">
            Envia, valida, lê e apaga arquivos de teste no bucket privado.
          </p>
        </div>
        <Button variant="outline" disabled={run.isPending} onClick={() => run.mutate()}>
          Executar diagnóstico
        </Button>
      </div>
      {run.isError && (
        <p role="alert" className="mt-3 text-sm text-red-300">
          Falha ao executar o diagnóstico.
        </p>
      )}
      {run.data && (
        <div role="status" className="mt-4 text-sm">
          <p
            className={run.data.ok ? 'font-semibold text-lime-brand' : 'font-semibold text-red-300'}
          >
            {run.data.ok ? 'APROVADO' : 'REPROVADO'} · {run.data.at}
          </p>
          <pre className="mt-2 overflow-x-auto rounded-lg bg-ink p-3 text-xs">
            {JSON.stringify(run.data.steps, null, 2)}
          </pre>
        </div>
      )}
    </Card>
  );
}
