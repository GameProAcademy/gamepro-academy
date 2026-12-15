import { useQuery } from '@tanstack/react-query';
import { Card, Spinner } from '../../components/ui';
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
    </div>
  );
}
