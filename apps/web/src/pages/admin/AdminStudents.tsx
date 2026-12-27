import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  Ban,
  ChevronLeft,
  ChevronRight,
  Download,
  Mail,
  Plus,
  RotateCcw,
  Save,
  Search,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { LOCALES, type Locale } from '@gamepro/shared';
import { Flag, LOCALE_LABEL } from '../../components/LanguageSelector';
import {
  Badge,
  Button,
  Card,
  PageHeader,
  Select,
  Spinner,
  StatTile,
  cx,
} from '../../components/ui';
import { Meter } from '../../components/lms/LibraryParts';
import { api, ApiError } from '../../lib/api';
import { env } from '../../lib/env';
import { db } from '../../lib/supabase';
import { input, textarea } from './AdminCourseEditor';
import { RTABLE, RTBODY, RTD, RTD_MAIN, RTHEAD, RTR } from './responsive';

/* ------------------------------------------------------------------------------------ types */

interface StudentRow {
  id: string;
  email: string;
  display_name: string | null;
  preferred_locale: string | null;
  created_at: string;
  email_confirmed_at: string | null;
  last_login_at: string | null;
  last_login_ip: string | null;
  signup_ip: string | null;
  login_count: number;
  status: 'active' | 'inactive';
  roles: string[];
  courses: number;
  completed_courses: number;
  avg_percent: number;
  last_activity_at: string | null;
}

interface StudentDetail {
  id: string;
  email: string;
  created_at: string;
  email_confirmed_at: string | null;
  last_sign_in_at: string | null;
  banned_until: string | null;
  profile: { display_name: string | null; preferred_locale: Locale | null } | null;
  admin: {
    status: 'active' | 'inactive';
    status_reason: string | null;
    status_changed_at: string | null;
    note: string | null;
    signup_ip: string | null;
    signup_user_agent: string | null;
    signup_ip_source: 'signup' | 'first_login' | 'admin' | null;
    last_login_at: string | null;
    last_login_ip: string | null;
    last_login_user_agent: string | null;
    login_count: number;
  } | null;
  roles: string[];
  enrollments: {
    course_id: string;
    slug: string;
    title: string;
    course_status: string;
    status: 'active' | 'revoked' | 'completed';
    enrolled_at: string;
    completed_at: string | null;
    last_accessed_at: string | null;
    total_lessons: number;
    completed_lessons: number;
    percent: number;
    certificate_code: string | null;
  }[];
  quizzes: {
    lesson_id: string;
    lesson: string;
    course: string;
    attempts: number;
    best_percent: number;
    passed: boolean;
    last_at: string;
  }[];
  access_log: {
    event: 'signup' | 'login';
    ip: string | null;
    user_agent: string | null;
    created_at: string;
  }[];
}

interface CourseRow {
  id: string;
  slug: string;
  status: string;
  course_translations: { locale: Locale; title: string }[];
}

/* ---------------------------------------------------------------------------------- helpers */

const ROLE_PT: Record<string, string> = {
  admin: 'Admin',
  instructor: 'Instrutor',
  editor: 'Editor',
  student: 'Aluno',
};

function fmtDate(v: string | null | undefined, withTime = false): string {
  if (!v) return '—';
  return new Date(v).toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    ...(withTime ? { hour: '2-digit', minute: '2-digit' } : {}),
  });
}

function ago(v: string | null | undefined): string {
  if (!v) return 'nunca';
  const s = (Date.now() - new Date(v).getTime()) / 1000;
  if (s < 60) return 'agora';
  if (s < 3600) return `há ${Math.floor(s / 60)} min`;
  if (s < 86400) return `há ${Math.floor(s / 3600)} h`;
  const d = Math.floor(s / 86400);
  if (d < 30) return `há ${d} ${d === 1 ? 'dia' : 'dias'}`;
  return fmtDate(v);
}

/** "Chrome · Windows" from a user agent (best effort, display only). */
export function shortAgent(ua: string | null | undefined): string {
  if (!ua) return '—';
  const browser = /Edg\//.test(ua)
    ? 'Edge'
    : /OPR\//.test(ua)
      ? 'Opera'
      : /Firefox\//.test(ua)
        ? 'Firefox'
        : /Chrome\//.test(ua)
          ? 'Chrome'
          : /Safari\//.test(ua)
            ? 'Safari'
            : /node|undici|curl|python/i.test(ua)
              ? 'Script'
              : 'Navegador';
  const os = /Windows/.test(ua)
    ? 'Windows'
    : /Android/.test(ua)
      ? 'Android'
      : /iPhone|iPad/.test(ua)
        ? 'iOS'
        : /Mac OS X/.test(ua)
          ? 'macOS'
          : /Linux/.test(ua)
            ? 'Linux'
            : '';
  return os ? `${browser} · ${os}` : browser;
}

const SOURCE_PT = {
  signup: 'registrado no cadastro',
  first_login: 'primeiro acesso (cadastro anterior a este registro)',
  admin: 'conta criada pelo admin',
} as const;

function errorText(e: unknown): string {
  if (e instanceof ApiError) {
    if (e.code === 'email_exists') return 'Já existe uma conta com esse e-mail.';
    if (e.code === 'invalid_input') return e.fields?.[0]?.message ?? 'Confira os campos.';
    if (e.code === 'cannot_deactivate_self') return 'Você não pode desativar a própria conta.';
    if (e.code === 'forbidden') return 'Sua conta não tem permissão para gerenciar alunos.';
    if (e.code === 'rate_limited') return 'Muitas tentativas. Aguarde um minuto.';
  }
  return 'Não foi possível concluir. Tente novamente.';
}

const courseTitle = (c: CourseRow) =>
  c.course_translations.find((t) => t.locale === 'pt-BR')?.title ?? c.slug;

function useCourses() {
  return useQuery({
    queryKey: ['admin-courses'],
    queryFn: () => api<{ courses: CourseRow[] }>('/v1/admin/courses').then((r) => r.courses),
  });
}

function StatusBadge({ status }: { status: 'active' | 'inactive' }) {
  return status === 'inactive' ? (
    <Badge tone="danger">Inativo</Badge>
  ) : (
    <Badge tone="lime">Ativo</Badge>
  );
}

/* ------------------------------------------------------------------------------------- list */

/** Admin › Alunos: stats, search/filter/sort, pagination, CSV export and new student. */
export function AdminStudents() {
  const [params, setParams] = useSearchParams();
  const q = params.get('q') ?? '';
  const status = params.get('status') ?? '';
  const sort = params.get('sort') ?? 'created_desc';
  const page = Math.max(1, Number(params.get('page') ?? 1) || 1);
  const perPage = 50;
  const [search, setSearch] = useState(q);
  const [creating, setCreating] = useState(false);

  const set = (patch: Record<string, string>) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(patch)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    if (!('page' in patch)) next.delete('page');
    setParams(next, { replace: true });
  };

  // Debounced search into the URL.
  useEffect(() => {
    if (search === q) return;
    const t = window.setTimeout(() => {
      const next = new URLSearchParams(params);
      if (search.trim()) next.set('q', search.trim());
      else next.delete('q');
      next.delete('page');
      setParams(next, { replace: true });
    }, 300);
    return () => window.clearTimeout(t);
  }, [search, q, params, setParams]);

  const query = new URLSearchParams({ sort, page: String(page), per_page: String(perPage) });
  if (q) query.set('q', q);
  if (status) query.set('status', status);

  const stats = useQuery({
    queryKey: ['admin-student-stats'],
    queryFn: () =>
      api<{ stats: Record<string, number> }>('/v1/admin/students/stats').then((r) => r.stats),
  });
  const list = useQuery({
    queryKey: ['admin-students', query.toString()],
    queryFn: () =>
      api<{ students: StudentRow[]; total: number }>(`/v1/admin/students?${query.toString()}`),
    placeholderData: (prev) => prev,
  });

  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState(false);
  async function exportCsv() {
    setExporting(true);
    setExportError(false);
    try {
      const { data } = await db().auth.getSession();
      const params2 = new URLSearchParams({ sort });
      if (q) params2.set('q', q);
      if (status) params2.set('status', status);
      const res = await fetch(`${env.apiUrl}/v1/admin/students/export.csv?${params2.toString()}`, {
        headers: { Authorization: `Bearer ${data.session?.access_token ?? ''}` },
      });
      if (!res.ok) throw new Error(String(res.status));
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `alunos-${new Date().toISOString().slice(0, 10)}.csv`;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      setExportError(true);
    } finally {
      setExporting(false);
    }
  }

  const total = list.data?.total ?? 0;
  const pages = Math.max(1, Math.ceil(total / perPage));
  const s = stats.data ?? {};

  return (
    <div className="space-y-6" data-admin-students>
      <PageHeader
        eyebrow="Administração"
        title="Alunos"
        subtitle="Acompanhe o progresso, gerencie acessos e matrículas e veja o histórico de login de cada aluno."
        actions={
          <>
            <Button variant="outline" onClick={() => void exportCsv()} disabled={exporting}>
              <Download /> {exporting ? 'Exportando…' : 'Exportar CSV'}
            </Button>
            <Button onClick={() => setCreating(true)} data-new-student>
              <UserPlus /> Novo aluno
            </Button>
          </>
        }
      />
      {exportError ? (
        <p role="alert" className="text-sm text-danger">
          Não foi possível exportar. Tente novamente.
        </p>
      ) : null}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <StatTile label="Total" value={s.total ?? '—'} />
        <StatTile label="Ativos (7 dias)" value={s.active_7d ?? '—'} />
        <StatTile label="Ativos (30 dias)" value={s.active_30d ?? '—'} />
        <StatTile label="Novos (30 dias)" value={s.new_30d ?? '—'} />
        <StatTile label="Nunca acessaram" value={s.never_logged_in ?? '—'} accent="text-warning" />
        <StatTile label="Inativos" value={s.inactive ?? '—'} accent="text-danger" />
      </div>

      {creating ? <NewStudent onClose={() => setCreating(false)} /> : null}

      <Card className="p-0">
        <div className="flex flex-wrap items-end gap-3 border-b border-line/70 p-4">
          <label className="min-w-0 flex-1 text-sm max-sm:basis-full sm:min-w-60">
            <span className="mb-1 block text-muted-fg">Buscar (nome, e-mail ou IP)</span>
            <span className="relative block">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-fg"
                aria-hidden="true"
              />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className={cx(input, 'pl-9')}
                placeholder="ex.: ana, @gmail.com, 189.10.20.30"
                data-student-search
              />
            </span>
          </label>
          <label className="text-sm">
            <span className="mb-1 block text-muted-fg">Status</span>
            <Select value={status} onChange={(e) => set({ status: e.target.value })}>
              <option value="">Todos</option>
              <option value="active">Ativos</option>
              <option value="inactive">Inativos</option>
            </Select>
          </label>
          <label className="text-sm">
            <span className="mb-1 block text-muted-fg">Ordenar por</span>
            <Select value={sort} onChange={(e) => set({ sort: e.target.value })}>
              <option value="created_desc">Cadastro mais recente</option>
              <option value="created_asc">Cadastro mais antigo</option>
              <option value="login_desc">Último login</option>
              <option value="name_asc">Nome (A–Z)</option>
              <option value="progress_desc">Maior progresso</option>
            </Select>
          </label>
        </div>

        {list.isLoading ? (
          <div className="p-6">
            <Spinner label="Carregando alunos…" />
          </div>
        ) : list.isError ? (
          <p role="alert" className="p-6 text-danger">
            {errorText(list.error)}
          </p>
        ) : (list.data?.students.length ?? 0) === 0 ? (
          <p className="p-6 text-muted-fg">Nenhum aluno encontrado.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className={`${RTABLE} lg:min-w-[860px]`} data-students-table>
              <thead
                className={`font-mono text-[11px] uppercase tracking-[0.12em] text-muted-fg ${RTHEAD}`}
              >
                <tr className="border-b border-line/70">
                  <th className="px-4 py-3 font-normal">Aluno</th>
                  <th className="px-4 py-3 font-normal">Status</th>
                  <th className="px-4 py-3 font-normal">Cadastro</th>
                  <th className="px-4 py-3 font-normal">Último login</th>
                  <th className="px-4 py-3 font-normal">Cursos</th>
                  <th className="px-4 py-3 font-normal">Progresso médio</th>
                </tr>
              </thead>
              <tbody className={RTBODY}>
                {list.data?.students.map((st) => (
                  <tr
                    key={st.id}
                    className={`border-b border-line/40 last:border-0 hover:bg-white/[0.02] max-lg:px-4 ${RTR}`}
                    data-student-row={st.id}
                  >
                    <td className={`px-4 py-3 ${RTD_MAIN}`}>
                      <Link
                        to={`/admin/students/${st.id}`}
                        className="block font-semibold text-white hover:text-lime-brand"
                      >
                        {st.display_name || st.email.split('@')[0]}
                      </Link>
                      <span className="block text-xs break-all text-muted-fg">{st.email}</span>
                      {st.roles.some((r) => r !== 'student') ? (
                        <span className="mt-1 flex gap-1">
                          {st.roles
                            .filter((r) => r !== 'student')
                            .map((r) => (
                              <Badge key={r} tone="context">
                                {ROLE_PT[r] ?? r}
                              </Badge>
                            ))}
                        </span>
                      ) : null}
                    </td>
                    <td data-label="Status" className={`px-4 py-3 ${RTD}`}>
                      <StatusBadge status={st.status} />
                      {!st.email_confirmed_at ? (
                        <span className="mt-1 block text-[11px] text-warning">
                          e-mail não confirmado
                        </span>
                      ) : null}
                    </td>
                    <td data-label="Cadastro" className={`px-4 py-3 text-muted-fg ${RTD}`}>
                      {fmtDate(st.created_at)}
                      <span className="block font-mono text-[11px]">{st.signup_ip ?? ''}</span>
                    </td>
                    <td data-label="Último login" className={`px-4 py-3 text-muted-fg ${RTD}`}>
                      <span className="text-white/85">{ago(st.last_login_at)}</span>
                      <span className="block font-mono text-[11px]">{st.last_login_ip ?? ''}</span>
                    </td>
                    <td data-label="Cursos" className={`px-4 py-3 tabular-nums ${RTD}`}>
                      {st.courses}
                      {st.completed_courses ? (
                        <span className="text-muted-fg"> · {st.completed_courses} concl.</span>
                      ) : null}
                    </td>
                    <td data-label="Progresso médio" className={`px-4 py-3 ${RTD}`}>
                      {st.courses ? (
                        <div className="flex items-center gap-2">
                          <Meter
                            percent={st.avg_percent}
                            label={`${st.avg_percent}%`}
                            className="w-24"
                          />
                          <span className="font-mono text-xs tabular-nums">{st.avg_percent}%</span>
                        </div>
                      ) : (
                        <span className="text-muted-fg">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line/70 p-4 text-sm text-muted-fg">
          <span>
            {total} {total === 1 ? 'aluno' : 'alunos'}
            {list.isFetching ? ' · atualizando…' : ''}
          </span>
          <span className="flex items-center gap-2">
            <Button
              variant="ghost"
              aria-label="Página anterior"
              disabled={page <= 1}
              onClick={() => set({ page: String(page - 1) })}
            >
              <ChevronLeft />
            </Button>
            <span className="tabular-nums">
              {page} / {pages}
            </span>
            <Button
              variant="ghost"
              aria-label="Próxima página"
              disabled={page >= pages}
              onClick={() => set({ page: String(page + 1) })}
            >
              <ChevronRight />
            </Button>
          </span>
        </div>
      </Card>
    </div>
  );
}

/* ------------------------------------------------------------------------------- new student */

function NewStudent({ onClose }: { onClose: () => void }) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const courses = useCourses();
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [locale, setLocale] = useState<Locale>('pt-BR');
  const [sendEmail, setSendEmail] = useState(true);
  const [picked, setPicked] = useState<Set<string>>(new Set());

  const create = useMutation({
    mutationFn: () =>
      api<{ id: string; access_email_sent: boolean }>('/v1/admin/students', {
        method: 'POST',
        body: JSON.stringify({
          email,
          display_name: name,
          locale,
          send_access_email: sendEmail,
          course_ids: [...picked],
        }),
      }),
    onSuccess: (r) => {
      void qc.invalidateQueries({ queryKey: ['admin-students'] });
      void qc.invalidateQueries({ queryKey: ['admin-student-stats'] });
      navigate(`/admin/students/${r.id}?created=${r.access_email_sent ? 'sent' : 'nosend'}`);
    },
  });

  function submit(e: FormEvent) {
    e.preventDefault();
    create.mutate();
  }

  const published = (courses.data ?? []).filter((c) => c.status === 'published');

  return (
    <Card>
      <form onSubmit={submit} className="space-y-4" data-new-student-form>
        <div className="flex items-center justify-between gap-3">
          <h2 className="flex items-center gap-2 font-semibold">
            <UserPlus className="h-4 w-4 text-lime-brand" /> Novo aluno
          </h2>
          <Button variant="ghost" aria-label="Fechar" onClick={onClose}>
            <X />
          </Button>
        </div>
        <div className="grid gap-4 md:grid-cols-3">
          <label className="block text-sm">
            <span className="mb-1 block text-muted-fg">E-mail</span>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className={input}
              autoComplete="off"
            />
          </label>
          <label className="block text-sm">
            <span className="mb-1 block text-muted-fg">Nome</span>
            <input
              required
              maxLength={80}
              value={name}
              onChange={(e) => setName(e.target.value)}
              className={input}
              autoComplete="off"
            />
          </label>
          <label className="block text-sm">
            <span className="mb-1 block text-muted-fg">Idioma</span>
            <Select value={locale} onChange={(e) => setLocale(e.target.value as Locale)}>
              {LOCALES.map((l) => (
                <option key={l} value={l}>
                  {LOCALE_LABEL[l]}
                </option>
              ))}
            </Select>
          </label>
        </div>
        {published.length ? (
          <fieldset>
            <legend className="mb-2 text-sm text-muted-fg">Matricular nos cursos (opcional)</legend>
            <div className="grid max-h-52 gap-1 overflow-y-auto rounded-lg border border-line p-2 sm:grid-cols-2">
              {published.map((c) => (
                <label
                  key={c.id}
                  className="flex items-center gap-2 rounded px-2 py-1 text-sm hover:bg-white/[0.03]"
                >
                  <input
                    type="checkbox"
                    checked={picked.has(c.id)}
                    onChange={(e) => {
                      const n = new Set(picked);
                      if (e.target.checked) n.add(c.id);
                      else n.delete(c.id);
                      setPicked(n);
                    }}
                  />
                  {courseTitle(c)}
                </label>
              ))}
            </div>
          </fieldset>
        ) : null}
        <label className="flex items-start gap-2 text-sm">
          <input
            type="checkbox"
            className="mt-1"
            checked={sendEmail}
            onChange={(e) => setSendEmail(e.target.checked)}
          />
          <span>
            Enviar e-mail para o aluno definir a senha
            <span className="block text-xs text-muted-fg">
              Usa o mesmo e-mail de “Esqueci minha senha”. Sem ele, o aluno entra pela página de
              login usando “Esqueci minha senha”.
            </span>
          </span>
        </label>
        {create.isError ? (
          <p role="alert" className="text-sm text-danger">
            {errorText(create.error)}
          </p>
        ) : null}
        <div className="flex gap-2">
          <Button type="submit" disabled={create.isPending || !email || !name}>
            <Plus /> {create.isPending ? 'Criando…' : 'Criar aluno'}
          </Button>
          <Button variant="ghost" onClick={onClose}>
            Cancelar
          </Button>
        </div>
      </form>
    </Card>
  );
}

/* ----------------------------------------------------------------------------------- detail */

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[110px_minmax(0,1fr)] gap-3 sm:grid-cols-[150px_minmax(0,1fr)] border-b border-line/40 py-2 text-sm last:border-0">
      <dt className="text-muted-fg">{label}</dt>
      <dd className="min-w-0 break-words">{children}</dd>
    </div>
  );
}

/** Admin › Alunos › aluno: account, access (IPs), courses, quizzes, history and actions. */
export function AdminStudentDetail() {
  const { id = '' } = useParams();
  const [params] = useSearchParams();
  const qc = useQueryClient();
  const detail = useQuery({
    queryKey: ['admin-student', id],
    queryFn: () =>
      api<{ student: StudentDetail }>(`/v1/admin/students/${id}`).then((r) => r.student),
  });
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ['admin-student', id] });
    void qc.invalidateQueries({ queryKey: ['admin-students'] });
    void qc.invalidateQueries({ queryKey: ['admin-student-stats'] });
  };

  const [message, setMessage] = useState<string | null>(() => {
    const c = params.get('created');
    if (c === 'sent') return 'Aluno criado. O e-mail para definir a senha foi enviado.';
    if (c === 'nosend') return 'Aluno criado (sem e-mail de acesso).';
    return null;
  });

  const accessEmail = useMutation({
    mutationFn: () => api(`/v1/admin/students/${id}/access-email`, { method: 'POST' }),
    onSuccess: () => setMessage('E-mail para definir a senha enviado.'),
  });

  if (detail.isLoading) return <Spinner label="Carregando aluno…" />;
  if (detail.isError || !detail.data) {
    return (
      <div className="space-y-4">
        <BackLink />
        <p role="alert" className="text-danger">
          {detail.error instanceof ApiError && detail.error.status === 404
            ? 'Aluno não encontrado.'
            : errorText(detail.error)}
        </p>
      </div>
    );
  }
  const st = detail.data;
  const a = st.admin;
  const status = a?.status ?? 'active';
  const name = st.profile?.display_name || st.email.split('@')[0] || st.email;

  return (
    <div className="space-y-6" data-admin-student={st.id}>
      <BackLink />
      <PageHeader
        eyebrow="Aluno"
        title={name}
        subtitle={<span className="break-all">{st.email}</span>}
        actions={
          <>
            <Button
              variant="outline"
              onClick={() => accessEmail.mutate()}
              disabled={accessEmail.isPending || status === 'inactive'}
            >
              <Mail /> Enviar e-mail de senha
            </Button>
            <StatusAction id={st.id} status={status} onDone={refresh} />
          </>
        }
      >
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge status={status} />
          {st.roles.map((r) => (
            <Badge key={r} tone={r === 'student' ? 'neutral' : 'context'}>
              {ROLE_PT[r] ?? r}
            </Badge>
          ))}
          {!st.email_confirmed_at ? <Badge tone="warning">E-mail não confirmado</Badge> : null}
        </div>
        {status === 'inactive' && a?.status_reason ? (
          <p className="mt-2 text-sm text-muted-fg">
            Motivo: {a.status_reason} · desde {fmtDate(a.status_changed_at, true)}
          </p>
        ) : null}
      </PageHeader>

      {message ? (
        <p
          role="status"
          className="rounded-lg border border-lime-brand/40 bg-lime-brand/10 px-4 py-2 text-sm"
        >
          {message}
        </p>
      ) : null}
      {accessEmail.isError ? (
        <p role="alert" className="text-sm text-danger">
          {errorText(accessEmail.error)}
        </p>
      ) : null}

      <div className="grid gap-6 xl:grid-cols-2">
        <Card>
          <h2 className="mb-2 font-semibold">Conta e acesso</h2>
          <dl>
            <Row label="Cadastro">{fmtDate(st.created_at, true)}</Row>
            <Row label="E-mail confirmado">{fmtDate(st.email_confirmed_at, true)}</Row>
            <Row label="Último login">
              {fmtDate(a?.last_login_at ?? st.last_sign_in_at, true)}{' '}
              <span className="text-muted-fg">({ago(a?.last_login_at ?? st.last_sign_in_at)})</span>
            </Row>
            <Row label="IP do último login">
              <span className="font-mono">{a?.last_login_ip ?? '—'}</span>{' '}
              <span className="text-muted-fg">{shortAgent(a?.last_login_user_agent)}</span>
            </Row>
            <Row label="IP do cadastro">
              <span className="font-mono">{a?.signup_ip ?? '—'}</span>{' '}
              <span className="text-muted-fg">{shortAgent(a?.signup_user_agent)}</span>
              {a?.signup_ip_source ? (
                <span className="block text-xs text-muted-fg">{SOURCE_PT[a.signup_ip_source]}</span>
              ) : null}
            </Row>
            <Row label="Logins">{a?.login_count ?? 0}</Row>
          </dl>
        </Card>
        <ProfileForm student={st} onSaved={refresh} />
      </div>

      <CoursesCard student={st} onChange={refresh} />

      {st.quizzes.length ? (
        <Card>
          <h2 className="mb-3 font-semibold">Quizzes</h2>
          <div className="overflow-x-auto">
            <table className={`${RTABLE} lg:min-w-[600px]`}>
              <thead
                className={`font-mono text-[11px] uppercase tracking-[0.12em] text-muted-fg ${RTHEAD}`}
              >
                <tr className="border-b border-line/70">
                  <th className="py-2 pr-4 font-normal">Curso › aula</th>
                  <th className="py-2 pr-4 font-normal">Tentativas</th>
                  <th className="py-2 pr-4 font-normal">Melhor nota</th>
                  <th className="py-2 pr-4 font-normal">Resultado</th>
                  <th className="py-2 font-normal">Última</th>
                </tr>
              </thead>
              <tbody className={RTBODY}>
                {st.quizzes.map((qz) => (
                  <tr key={qz.lesson_id} className={`border-b border-line/40 last:border-0 ${RTR}`}>
                    <td className={`py-2 pr-4 ${RTD_MAIN}`}>
                      {qz.course} › {qz.lesson}
                    </td>
                    <td data-label="Tentativas" className={`py-2 pr-4 tabular-nums ${RTD}`}>
                      {qz.attempts}
                    </td>
                    <td data-label="Melhor nota" className={`py-2 pr-4 tabular-nums ${RTD}`}>
                      {qz.best_percent}%
                    </td>
                    <td data-label="Resultado" className={`py-2 pr-4 ${RTD}`}>
                      {qz.passed ? (
                        <Badge tone="lime">Aprovado</Badge>
                      ) : (
                        <Badge tone="warning">Não passou</Badge>
                      )}
                    </td>
                    <td data-label="Última" className={`py-2 text-muted-fg ${RTD}`}>
                      {fmtDate(qz.last_at, true)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      ) : null}

      <Card>
        <h2 className="mb-1 font-semibold">Histórico de acesso</h2>
        <p className="mb-3 text-xs text-muted-fg">
          Últimos 50 eventos. O IP é o que o servidor recebeu (não informado pelo navegador).
        </p>
        {st.access_log.length === 0 ? (
          <p className="text-sm text-muted-fg">Nenhum acesso registrado.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className={`${RTABLE} lg:min-w-[600px]`} data-access-log>
              <thead
                className={`font-mono text-[11px] uppercase tracking-[0.12em] text-muted-fg ${RTHEAD}`}
              >
                <tr className="border-b border-line/70">
                  <th className="py-2 pr-4 font-normal">Quando</th>
                  <th className="py-2 pr-4 font-normal">Evento</th>
                  <th className="py-2 pr-4 font-normal">IP</th>
                  <th className="py-2 font-normal">Navegador</th>
                </tr>
              </thead>
              <tbody className={RTBODY}>
                {st.access_log.map((g, i) => (
                  <tr key={i} className={`border-b border-line/40 last:border-0 ${RTR}`}>
                    <td data-label="Quando" className={`py-2 pr-4 lg:whitespace-nowrap ${RTD}`}>
                      {fmtDate(g.created_at, true)}
                    </td>
                    <td data-label="Evento" className={`py-2 pr-4 ${RTD}`}>
                      {g.event === 'signup' ? 'Cadastro' : 'Login'}
                    </td>
                    <td data-label="IP" className={`py-2 pr-4 font-mono ${RTD}`}>
                      {g.ip ?? '—'}
                    </td>
                    <td
                      data-label="Navegador"
                      className={`py-2 text-muted-fg ${RTD}`}
                      title={g.user_agent ?? ''}
                    >
                      {shortAgent(g.user_agent)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}

function BackLink() {
  return (
    <Link
      to="/admin/students"
      className="inline-flex items-center gap-1 text-sm text-muted-fg hover:text-lime-brand"
    >
      <ArrowLeft className="h-4 w-4" /> Alunos
    </Link>
  );
}

function StatusAction({
  id,
  status,
  onDone,
}: {
  id: string;
  status: 'active' | 'inactive';
  onDone: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const change = useMutation({
    mutationFn: (next: 'active' | 'inactive') =>
      api(`/v1/admin/students/${id}/status`, {
        method: 'POST',
        body: JSON.stringify({ status: next, reason: reason.trim() || undefined }),
      }),
    onSuccess: () => {
      setOpen(false);
      setReason('');
      onDone();
    },
  });

  if (status === 'inactive') {
    return (
      <Button onClick={() => change.mutate('active')} disabled={change.isPending} data-reactivate>
        <UserCheck /> Reativar aluno
      </Button>
    );
  }
  if (!open) {
    return (
      <Button variant="danger" onClick={() => setOpen(true)} data-deactivate>
        <Ban /> Desativar aluno
      </Button>
    );
  }
  return (
    <div
      role="alertdialog"
      aria-label="Desativar aluno"
      className="w-full max-w-md rounded-lg border border-danger/40 bg-danger/5 p-3 text-sm"
    >
      <p>
        O aluno perde o acesso: não consegue entrar nem renovar a sessão (uma sessão já aberta
        expira em até 1 hora). Progresso, matrículas e certificados são mantidos.
      </p>
      <label className="mt-2 block">
        <span className="mb-1 block text-muted-fg">Motivo (opcional, só o admin vê)</span>
        <input
          className={input}
          maxLength={500}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />
      </label>
      <div className="mt-3 flex gap-2">
        <Button
          variant="danger"
          onClick={() => change.mutate('inactive')}
          disabled={change.isPending}
        >
          <Ban /> Confirmar desativação
        </Button>
        <Button variant="ghost" onClick={() => setOpen(false)}>
          Cancelar
        </Button>
      </div>
      {change.isError ? (
        <p role="alert" className="mt-2 text-danger">
          {errorText(change.error)}
        </p>
      ) : null}
    </div>
  );
}

function ProfileForm({ student, onSaved }: { student: StudentDetail; onSaved: () => void }) {
  const [name, setName] = useState(student.profile?.display_name ?? '');
  const [locale, setLocale] = useState<Locale>(student.profile?.preferred_locale ?? 'pt-BR');
  const [note, setNote] = useState(student.admin?.note ?? '');
  const save = useMutation({
    mutationFn: () =>
      api(`/v1/admin/students/${student.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ display_name: name.trim(), locale, note: note.trim() || null }),
      }),
    onSuccess: onSaved,
  });
  return (
    <Card>
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate();
        }}
      >
        <h2 className="font-semibold">Dados do aluno</h2>
        <label className="block text-sm">
          <span className="mb-1 block text-muted-fg">Nome</span>
          <input
            className={input}
            maxLength={80}
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        <label className="block text-sm">
          <span className="mb-1 block text-muted-fg">Idioma da plataforma</span>
          <Select value={locale} onChange={(e) => setLocale(e.target.value as Locale)}>
            {LOCALES.map((l) => (
              <option key={l} value={l}>
                {LOCALE_LABEL[l]}
              </option>
            ))}
          </Select>
        </label>
        <label className="block text-sm">
          <span className="mb-1 block text-muted-fg">Nota interna (só o admin vê)</span>
          <textarea
            className={cx(textarea, 'min-h-20')}
            maxLength={5000}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </label>
        <div className="flex items-center gap-3">
          <Button type="submit" disabled={save.isPending || !name.trim()}>
            <Save /> Salvar
          </Button>
          <span className="inline-flex items-center gap-1 text-xs text-muted-fg">
            <Flag locale={locale} /> {LOCALE_LABEL[locale]}
          </span>
          {save.isSuccess ? <span className="text-xs text-lime-brand">Salvo.</span> : null}
        </div>
        {save.isError ? (
          <p role="alert" className="text-sm text-danger">
            {errorText(save.error)}
          </p>
        ) : null}
      </form>
    </Card>
  );
}

const ENROLL_PT = { active: 'Matriculado', completed: 'Concluído', revoked: 'Removido' } as const;

function CoursesCard({ student, onChange }: { student: StudentDetail; onChange: () => void }) {
  const courses = useCourses();
  const [pick, setPick] = useState('');
  const [confirm, setConfirm] = useState<{ kind: 'revoke' | 'reset'; courseId: string } | null>(
    null,
  );
  const enroll = useMutation({
    mutationFn: (courseId: string) =>
      api(`/v1/admin/students/${student.id}/enrollments/${courseId}`, { method: 'PUT' }),
    onSuccess: () => {
      setPick('');
      onChange();
    },
  });
  const act = useMutation({
    mutationFn: ({ kind, courseId }: { kind: 'revoke' | 'reset'; courseId: string }) =>
      api(
        kind === 'revoke'
          ? `/v1/admin/students/${student.id}/enrollments/${courseId}`
          : `/v1/admin/students/${student.id}/progress/${courseId}`,
        { method: 'DELETE' },
      ),
    onSuccess: () => {
      setConfirm(null);
      onChange();
    },
  });
  const enrolled = new Set(
    student.enrollments.filter((e) => e.status !== 'revoked').map((e) => e.course_id),
  );
  const available = (courses.data ?? []).filter((c) => !enrolled.has(c.id));

  return (
    <Card>
      <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
        <h2 className="flex items-center gap-2 font-semibold">
          <Users className="h-4 w-4 text-lime-brand" /> Cursos e progresso
        </h2>
        <form
          className="flex max-w-full flex-wrap items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (pick) enroll.mutate(pick);
          }}
        >
          <Select
            value={pick}
            onChange={(e) => setPick(e.target.value)}
            aria-label="Curso para matricular"
          >
            <option value="">Matricular em um curso…</option>
            {available.map((c) => (
              <option key={c.id} value={c.id}>
                {courseTitle(c)}
                {c.status !== 'published' ? ' (rascunho)' : ''}
              </option>
            ))}
          </Select>
          <Button type="submit" disabled={!pick || enroll.isPending}>
            <Plus /> Matricular
          </Button>
        </form>
      </div>
      {student.enrollments.length === 0 ? (
        <p className="text-sm text-muted-fg">Nenhuma matrícula.</p>
      ) : (
        <ul className="space-y-2">
          {student.enrollments.map((e) => (
            <li
              key={e.course_id}
              className="rounded-lg border border-line/70 p-3"
              data-enrollment={e.slug}
            >
              <div className="flex flex-wrap items-center gap-3">
                <div className="min-w-0 flex-1 max-sm:basis-full">
                  <p className="font-semibold">{e.title}</p>
                  <p className="font-mono text-[11px] text-muted-fg">
                    {e.completed_lessons}/{e.total_lessons} aulas · matrícula{' '}
                    {fmtDate(e.enrolled_at)} · último acesso {ago(e.last_accessed_at)}
                    {e.completed_at ? ` · concluído ${fmtDate(e.completed_at)}` : ''}
                  </p>
                </div>
                <div className="flex w-40 items-center gap-2">
                  <Meter percent={e.percent} label={`${e.percent}%`} className="flex-1" />
                  <span className="font-mono text-xs tabular-nums">{e.percent}%</span>
                </div>
                <Badge
                  tone={
                    e.status === 'revoked'
                      ? 'danger'
                      : e.status === 'completed'
                        ? 'lime'
                        : 'neutral'
                  }
                >
                  {ENROLL_PT[e.status]}
                </Badge>
                {e.certificate_code ? (
                  <Link
                    to={`/verify/${e.certificate_code}`}
                    className="text-xs text-lime-brand hover:underline"
                  >
                    Certificado
                  </Link>
                ) : null}
                <span className="flex flex-wrap gap-1">
                  {e.status === 'revoked' ? (
                    <Button
                      variant="ghost"
                      onClick={() => enroll.mutate(e.course_id)}
                      disabled={enroll.isPending}
                    >
                      <UserCheck /> Reativar
                    </Button>
                  ) : (
                    <Button
                      variant="ghost"
                      onClick={() => setConfirm({ kind: 'revoke', courseId: e.course_id })}
                    >
                      <X /> Remover
                    </Button>
                  )}
                  <Button
                    variant="ghost"
                    disabled={e.completed_lessons === 0}
                    onClick={() => setConfirm({ kind: 'reset', courseId: e.course_id })}
                  >
                    <RotateCcw /> Zerar progresso
                  </Button>
                </span>
              </div>
              {confirm?.courseId === e.course_id ? (
                <div
                  role="alertdialog"
                  className="mt-3 rounded-lg border border-danger/40 bg-danger/5 p-3 text-sm"
                >
                  <p>
                    {confirm.kind === 'revoke'
                      ? `Remover ${e.title}? O aluno perde o acesso ao curso; o progresso fica guardado e volta se ele for matriculado de novo.`
                      : `Zerar o progresso em ${e.title}? As ${e.completed_lessons} aulas concluídas voltam a ficar pendentes. Tentativas de quiz e certificados são mantidos.`}
                  </p>
                  <div className="mt-2 flex gap-2">
                    <Button
                      variant="danger"
                      disabled={act.isPending}
                      onClick={() => act.mutate(confirm)}
                    >
                      Confirmar
                    </Button>
                    <Button variant="ghost" onClick={() => setConfirm(null)}>
                      Cancelar
                    </Button>
                  </div>
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      )}
      {enroll.isError || act.isError ? (
        <p role="alert" className="mt-2 text-sm text-danger">
          {errorText(enroll.error ?? act.error)}
        </p>
      ) : null}
    </Card>
  );
}
