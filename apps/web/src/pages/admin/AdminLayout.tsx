import { NavLink, Navigate, Outlet } from 'react-router-dom';
import { BookOpen, LayoutDashboard } from 'lucide-react';
import { Spinner } from '../../components/ui';
import { useAuth } from '../../lib/auth';

/** Admin UI is pt-BR only (mission §11). Visibility is a hint; the API enforces permissions. */
export function AdminLayout() {
  const { session, loading, isStaff } = useAuth();
  if (loading) return <Spinner label="Carregando…" />;
  if (!session) return <Navigate to="/login?next=/admin" replace />;
  if (!isStaff) return <p className="text-white/70">Você não tem acesso à administração.</p>;

  const item = ({ isActive }: { isActive: boolean }) =>
    `flex min-h-11 items-center gap-2 rounded-lg px-3 text-sm ${isActive ? 'bg-lime-brand/10 text-lime-brand' : 'text-white/75 hover:bg-white/5'}`;

  return (
    <div lang="pt-BR" className="grid gap-6 md:grid-cols-[220px_1fr]">
      <nav aria-label="Administração" className="flex gap-1 md:flex-col">
        <NavLink to="/admin" end className={item}>
          <LayoutDashboard className="h-4 w-4" /> Painel
        </NavLink>
        <NavLink to="/admin/courses" className={item}>
          <BookOpen className="h-4 w-4" /> Cursos
        </NavLink>
      </nav>
      <div className="min-w-0">
        <Outlet />
      </div>
    </div>
  );
}
