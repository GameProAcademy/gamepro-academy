import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Button, Card, PageHeader, Spinner, StatTile } from '../../components/ui';
import { HUD, weaponIcon } from '../../lib/cs2/assets';
import { api } from '../../lib/api';

const LABELS: Record<string, { label: string; icon: string }> = {
  students: { label: 'Contas', icon: HUD.ct },
  courses: { label: 'Cursos', icon: weaponIcon('ak47') },
  published: { label: 'Cursos publicados', icon: weaponIcon('m4a1_silencer') },
  drafts: { label: 'Cursos em rascunho', icon: weaponIcon('smokegrenade') },
  lessons: { label: 'Aulas', icon: weaponIcon('awp') },
  enrollments: { label: 'Matrículas', icon: weaponIcon('deagle') },
  completedLessons: { label: 'Aulas concluídas', icon: HUD.headshot },
};

export function AdminDashboard() {
  const stats = useQuery({
    queryKey: ['admin-stats'],
    queryFn: () => api<Record<string, number>>('/v1/admin/stats'),
  });
  return (
    <div>
      <PageHeader
        eyebrow="Administração"
        title="Painel"
        subtitle="Visão geral da Academy em tempo real."
        map="de_nuke"
      />
      {stats.isLoading && <Spinner label="Carregando…" />}
      {stats.isError && (
        <p className="text-red-300">Não foi possível carregar as métricas da API.</p>
      )}
      {stats.data && (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {Object.entries(LABELS).map(([k, { label, icon }]) => (
            <StatTile key={k} label={label} value={stats.data[k] ?? 0} icon={icon} />
          ))}
        </div>
      )}
      <p className="mt-6 text-xs text-white/40">
        Dados lidos do banco em tempo real; nenhuma métrica é estimada.
      </p>
      <StorageSelftest />
      <WpCoverImport />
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
          <h2 className="font-display font-bold uppercase tracking-tight">
            Diagnóstico de armazenamento (R2)
          </h2>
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

/** Migration helper: copies the original WordPress covers of migrated courses into R2 (idempotent). */
function WpCoverImport() {
  const qc = useQueryClient();
  const run = useMutation({
    mutationFn: () =>
      api<{
        total: number;
        imported: number;
        results: { id: string; locale?: string; ok: boolean; error?: string }[];
      }>('/v1/admin/import/wp-covers', { method: 'POST' }),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['catalog'] }),
  });
  return (
    <Card className="mt-6" data-wp-covers>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display font-bold uppercase tracking-tight">Capas do WordPress</h2>
          <p className="text-xs text-muted-fg">
            Copia para o armazenamento da Academy as capas originais dos cursos migrados, a geral e
            a de cada idioma, quando ainda faltam. Pode ser executado de novo sem duplicar.
          </p>
        </div>
        <Button variant="outline" disabled={run.isPending} onClick={() => run.mutate()}>
          {run.isPending ? 'Importando…' : 'Importar capas'}
        </Button>
      </div>
      {run.isError && (
        <p role="alert" className="mt-3 text-sm text-danger">
          Falha ao importar as capas.
        </p>
      )}
      {run.data && (
        <p role="status" className="mt-3 text-sm">
          <span className="font-semibold text-lime-brand">
            {run.data.imported} de {run.data.total} capas importadas.
          </span>
          {run.data.results
            .filter((r) => !r.ok)
            .map((r) => (
              <span key={`${r.id}-${r.locale ?? ''}`} className="block text-xs text-danger">
                {r.id} {r.locale}: {r.error}
              </span>
            ))}
        </p>
      )}
    </Card>
  );
}
