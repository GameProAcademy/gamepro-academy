import { NavLink, Navigate, Outlet } from 'react-router-dom';
import { BookOpen, FileText, LayoutDashboard, ListChecks, Route, Users } from 'lucide-react';
import { Spinner } from '../../components/ui';
import { useAuth } from '../../lib/auth';

/** Admin UI is pt-BR only (mission §11). Visibility is a hint; the API enforces permissions. */
export function AdminLayout() {
  const { session, loading, isStaff, rolesLoading } = useAuth();
  if (loading || rolesLoading) return <Spinner label="Carregando…" />;
  if (!session) return <Navigate to="/login?next=/admin" replace />;
  if (!isStaff)
    return (
      <p role="alert" className="rounded-md border border-danger/30 bg-danger/10 px-3 py-2 text-sm">
        Você não tem acesso à administração.
      </p>
    );

  const item = ({ isActive }: { isActive: boolean }) =>
    `flex min-h-11 items-center justify-center gap-1.5 rounded-md border px-1 text-sm font-medium transition-colors lg:min-h-10 lg:justify-start lg:gap-2 lg:px-3 ${isActive ? 'border-lime-brand/30 bg-lime-brand/10 text-lime-brand' : 'border-transparent text-muted-fg hover:bg-slate-panel hover:text-white'}`;

  return (
    <div
      lang="pt-BR"
      className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[220px_minmax(0,1fr)]"
    >
      <nav
        aria-label="Administração"
        className="surface-panel grid h-fit grid-cols-3 gap-1 sm:grid-cols-6 rounded-xl border border-line p-2 lg:sticky lg:top-20 lg:flex lg:flex-col"
      >
        <p className="hud-label hidden px-2 pt-1 pb-2 text-lime-brand lg:block">Command Center</p>
        <NavLink to="/admin" end className={item}>
          <LayoutDashboard className="h-4 w-4" /> Painel
        </NavLink>
        <NavLink to="/admin/courses" end className={item}>
          <BookOpen className="h-4 w-4" /> Cursos
        </NavLink>
        <NavLink to="/admin/tracks" className={(s) => `${item(s)} lg:ml-4`}>
          <Route className="h-4 w-4" /> Trilhas
        </NavLink>
        <NavLink to="/admin/quizzes" className={(s) => `${item(s)} lg:ml-4`}>
          <ListChecks className="h-4 w-4" /> Quizzes
        </NavLink>
        <NavLink to="/admin/students" className={item}>
          <Users className="h-4 w-4" /> Alunos
        </NavLink>
        <NavLink to="/admin/pages" className={item}>
          <FileText className="h-4 w-4" /> Páginas
        </NavLink>
      </nav>
      <div className="min-w-0">
        <Outlet />
      </div>
    </div>
  );
}
