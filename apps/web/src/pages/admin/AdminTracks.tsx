import { useMemo, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowDown, ArrowUp, ChevronDown, Pencil, Plus, Route, Trash2 } from 'lucide-react';
import { LOCALES, type Locale } from '@gamepro/shared';
import { Flag, LOCALE_LABEL } from '../../components/LanguageSelector';
import { Badge, Button, Card, Field, PageHeader, Spinner, cx } from '../../components/ui';
import { api, ApiError } from '../../lib/api';
import { STATUS_PT } from './AdminCourses';
import { ROW_MAIN } from './responsive';

export interface AdminTrack {
  id: string;
  slug: string;
  position: number;
  names: Partial<Record<Locale, string>>;
  course_ids: string[];
}

interface CourseRow {
  id: string;
  slug: string;
  status: string;
  course_translations: { locale: Locale; title: string }[];
}

export function useAdminTracks() {
  return useQuery({
    queryKey: ['admin-tracks'],
    queryFn: () => api<{ tracks: AdminTrack[] }>('/v1/admin/tracks').then((r) => r.tracks),
  });
}

function errorText(e: unknown): string {
  if (e instanceof ApiError) {
    if (e.code === 'conflict') return 'Já existe uma trilha com esse identificador.';
    if (e.code === 'invalid_input') return 'Confira os campos: o nome em português é obrigatório.';
  }
  return 'Não foi possível salvar. Tente novamente.';
}

/**
 * Trilhas de Aprendizado (admin, pt-BR). A trilha é a categoria do curso (`categories`): nome em
 * cada idioma, ordem de exibição e cursos. A página inicial mostra as trilhas nessa ordem, ou como
 * a página "inicio" do construtor de páginas definir.
 */
export function AdminTracks() {
  const qc = useQueryClient();
  const tracks = useAdminTracks();
  const courses = useQuery({
    queryKey: ['admin-courses'],
    queryFn: () => api<{ courses: CourseRow[] }>('/v1/admin/courses'),
  });
  const [name, setName] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ['admin-tracks'] });
    void qc.invalidateQueries({ queryKey: ['catalog'] });
    void qc.invalidateQueries({ queryKey: ['categories'] });
  };

  const create = useMutation({
    mutationFn: () =>
      api<{ id: string }>('/v1/admin/tracks', {
        method: 'POST',
        body: JSON.stringify({ names: { 'pt-BR': name.trim() } }),
      }),
    onSuccess: (r) => {
      setName('');
      setOpen(r.id);
      refresh();
    },
  });
  const move = useMutation({
    mutationFn: (ids: string[]) =>
      api('/v1/admin/tracks/order', { method: 'PUT', body: JSON.stringify({ ids }) }),
    onSuccess: refresh,
  });
  const remove = useMutation({
    mutationFn: (id: string) => api(`/v1/admin/tracks/${id}`, { method: 'DELETE' }),
    onSuccess: refresh,
  });

  function submit(e: FormEvent) {
    e.preventDefault();
    if (name.trim()) create.mutate();
  }

  const list = tracks.data ?? [];
  return (
    <div className="space-y-6" data-admin-tracks>
      <PageHeader
        eyebrow="Cursos"
        title="Trilhas de Aprendizado"
        subtitle="Agrupe os cursos em trilhas. A página inicial mostra cada trilha em uma fileira, na ordem abaixo; em Páginas › Página inicial você escolhe quais trilhas aparecem e onde."
        actions={
          <Link
            to="/admin/pages"
            className="inline-flex min-h-10 items-center rounded-md border border-line px-4 text-sm hover:border-lime-brand hover:text-lime-brand"
          >
            Editar página inicial
          </Link>
        }
      />
      <Card>
        <form onSubmit={submit} className="flex flex-wrap items-end gap-3">
          <div className="min-w-60 flex-1">
            <Field
              label="Nova trilha (nome em português)"
              value={name}
              maxLength={80}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex.: Treinamento Counter-Strike"
            />
          </div>
          <Button type="submit" disabled={create.isPending || !name.trim()}>
            <Plus /> Criar trilha
          </Button>
        </form>
        {create.isError ? (
          <p role="alert" className="mt-2 text-sm text-danger">
            {errorText(create.error)}
          </p>
        ) : null}
      </Card>

      {tracks.isLoading ? (
        <Spinner label="Carregando…" />
      ) : list.length === 0 ? (
        <p className="text-muted-fg">Nenhuma trilha ainda.</p>
      ) : (
        <ol className="space-y-3">
          {list.map((t, i) => (
            <li key={t.id} data-track={t.slug}>
              <Card className="p-0">
                <div className="flex flex-wrap items-center gap-2 py-3 sm:gap-3 sm:px-4">
                  <span className="font-mono text-xs text-lime-brand">
                    {String(i + 1).padStart(2, '0')}
                  </span>
                  <Route className="h-4 w-4 text-muted-fg" aria-hidden="true" />
                  <div className={ROW_MAIN}>
                    <p className="font-semibold">{t.names['pt-BR'] ?? t.slug}</p>
                    <p className="font-mono text-[11px] break-words text-muted-fg">
                      {t.slug} · {t.course_ids.length}{' '}
                      {t.course_ids.length === 1 ? 'curso' : 'cursos'} ·{' '}
                      {LOCALES.filter((l) => t.names[l]).length}/5 idiomas
                    </p>
                  </div>
                  <div className="flex items-center gap-2 max-sm:basis-full sm:gap-3">
                    <Button
                      variant="ghost"
                      className="max-sm:px-2.5"
                      aria-label={`Subir ${t.names['pt-BR']}`}
                      disabled={i === 0 || move.isPending}
                      onClick={() => {
                        const ids = list.map((x) => x.id);
                        [ids[i - 1], ids[i]] = [ids[i] as string, ids[i - 1] as string];
                        move.mutate(ids);
                      }}
                    >
                      <ArrowUp />
                    </Button>
                    <Button
                      variant="ghost"
                      className="max-sm:px-2.5"
                      aria-label={`Descer ${t.names['pt-BR']}`}
                      disabled={i === list.length - 1 || move.isPending}
                      onClick={() => {
                        const ids = list.map((x) => x.id);
                        [ids[i + 1], ids[i]] = [ids[i] as string, ids[i + 1] as string];
                        move.mutate(ids);
                      }}
                    >
                      <ArrowDown />
                    </Button>
                    <Button
                      variant="outline"
                      aria-expanded={open === t.id}
                      onClick={() => setOpen(open === t.id ? null : t.id)}
                    >
                      <Pencil /> Editar
                      <ChevronDown
                        className={cx('transition-transform', open === t.id && 'rotate-180')}
                      />
                    </Button>
                    <Button
                      variant="danger"
                      className="max-sm:px-2.5"
                      aria-label={`Remover ${t.names['pt-BR']}`}
                      disabled={remove.isPending}
                      onClick={() => {
                        if (
                          window.confirm(
                            `Remover a trilha “${t.names['pt-BR']}”? Os cursos não são apagados; só saem desta trilha.`,
                          )
                        )
                          remove.mutate(t.id);
                      }}
                    >
                      <Trash2 />
                    </Button>
                  </div>
                </div>
                {open === t.id ? (
                  <TrackEditor
                    key={`${t.id}-${tracks.dataUpdatedAt}`}
                    track={t}
                    courses={courses.data?.courses ?? []}
                    onSaved={refresh}
                  />
                ) : null}
              </Card>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

function TrackEditor({
  track,
  courses,
  onSaved,
}: {
  track: AdminTrack;
  courses: CourseRow[];
  onSaved: () => void;
}) {
  const [names, setNames] = useState<Partial<Record<Locale, string>>>(track.names);
  const [slug, setSlug] = useState(track.slug);
  const [selected, setSelected] = useState<Set<string>>(() => new Set(track.course_ids));
  const [filter, setFilter] = useState('');
  const [saved, setSaved] = useState(false);

  const visible = useMemo(() => {
    const f = filter.trim().toLowerCase();
    return courses
      .filter((c) => c.status !== 'archived')
      .filter(
        (c) =>
          !f ||
          (c.course_translations.find((t) => t.locale === 'pt-BR')?.title ?? c.slug)
            .toLowerCase()
            .includes(f),
      );
  }, [courses, filter]);

  const save = useMutation({
    mutationFn: async () => {
      const clean = Object.fromEntries(
        LOCALES.map((l) => [l, (names[l] ?? '').trim()]).filter(([, v]) => v),
      );
      await api(`/v1/admin/tracks/${track.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ slug, names: clean }),
      });
      await api(`/v1/admin/tracks/${track.id}/courses`, {
        method: 'PUT',
        body: JSON.stringify({ ids: [...selected] }),
      });
    },
    onSuccess: () => {
      setSaved(true);
      onSaved();
    },
  });

  return (
    <div className="space-y-5 border-t border-line/70 px-4 py-4">
      <div className="grid gap-3 md:grid-cols-2">
        {LOCALES.map((l) => (
          <label key={l} className="block space-y-1.5 text-sm">
            <span className="flex items-center gap-2 font-medium">
              <Flag locale={l} /> {LOCALE_LABEL[l]}
              {l === 'pt-BR' ? <Badge tone="lime">obrigatório</Badge> : null}
            </span>
            <input
              className="flex min-h-10 w-full rounded-md border border-line bg-transparent px-3 text-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-lime-brand"
              maxLength={80}
              value={names[l] ?? ''}
              onChange={(e) => {
                setNames({ ...names, [l]: e.target.value });
                setSaved(false);
              }}
            />
          </label>
        ))}
        <Field
          label="Identificador (usado nos links)"
          value={slug}
          maxLength={64}
          onChange={(e) => {
            setSlug(e.target.value);
            setSaved(false);
          }}
        />
      </div>
      <div>
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm font-medium">
            Cursos nesta trilha <span className="text-muted-fg">({selected.size})</span>
          </p>
          <input
            type="search"
            placeholder="Filtrar cursos"
            aria-label="Filtrar cursos"
            className="min-h-9 rounded-md border border-line bg-transparent px-3 text-sm"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          />
        </div>
        <ul className="grid max-h-80 grid-cols-[minmax(0,1fr)] gap-1 overflow-y-auto rounded-md border border-line/70 p-2 sm:grid-cols-2">
          {visible.map((c) => {
            const on = selected.has(c.id);
            return (
              <li key={c.id}>
                <label
                  className={cx(
                    'flex min-h-10 cursor-pointer items-center gap-2 rounded-md px-2 text-sm',
                    on ? 'bg-lime-brand/10 text-white' : 'text-white/80 hover:bg-slate-panel',
                  )}
                >
                  <input
                    type="checkbox"
                    checked={on}
                    className="size-4 accent-[var(--color-lime-brand)]"
                    onChange={() => {
                      const n = new Set(selected);
                      if (on) n.delete(c.id);
                      else n.add(c.id);
                      setSelected(n);
                      setSaved(false);
                    }}
                  />
                  <span className="min-w-0 flex-1 truncate">
                    {c.course_translations.find((t) => t.locale === 'pt-BR')?.title ?? c.slug}
                  </span>
                  {c.status !== 'published' ? (
                    <span className="font-mono text-[10px] text-muted-fg">
                      {STATUS_PT[c.status] ?? c.status}
                    </span>
                  ) : null}
                </label>
              </li>
            );
          })}
        </ul>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button onClick={() => save.mutate()} disabled={save.isPending || !names['pt-BR']?.trim()}>
          {save.isPending ? 'Salvando…' : saved ? 'Salvo' : 'Salvar trilha'}
        </Button>
        {save.isError ? (
          <p role="alert" className="text-sm text-danger">
            {errorText(save.error)}
          </p>
        ) : null}
      </div>
    </div>
  );
}

/** Track picker used inside the course editor. */
export function CourseTracksPicker({ courseId }: { courseId: string }) {
  const qc = useQueryClient();
  const tracks = useAdminTracks();
  const initial = useMemo(
    () =>
      new Set((tracks.data ?? []).filter((t) => t.course_ids.includes(courseId)).map((t) => t.id)),
    [tracks.data, courseId],
  );
  const [picked, setPicked] = useState<Set<string> | null>(null);
  const current = picked ?? initial;
  const save = useMutation({
    mutationFn: () =>
      api(`/v1/admin/courses/${courseId}/tracks`, {
        method: 'PUT',
        body: JSON.stringify({ ids: [...current] }),
      }),
    onSuccess: () => {
      setPicked(null);
      void qc.invalidateQueries({ queryKey: ['admin-tracks'] });
      void qc.invalidateQueries({ queryKey: ['catalog'] });
    },
  });
  if (tracks.isLoading) return null;
  return (
    <Card data-course-tracks>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <h2 className="font-display text-lg font-bold uppercase tracking-tight">
          Trilhas de Aprendizado
        </h2>
        <Link to="/admin/tracks" className="text-sm text-lime-brand hover:underline">
          Gerenciar trilhas
        </Link>
      </div>
      {(tracks.data ?? []).length === 0 ? (
        <p className="text-sm text-muted-fg">Nenhuma trilha criada.</p>
      ) : (
        <div className="flex flex-wrap gap-2">
          {(tracks.data ?? []).map((t) => {
            const on = current.has(t.id);
            return (
              <button
                key={t.id}
                type="button"
                aria-pressed={on}
                onClick={() => {
                  const n = new Set(current);
                  if (on) n.delete(t.id);
                  else n.add(t.id);
                  setPicked(n);
                }}
                className={cx(
                  'min-h-9 rounded-full border px-3 text-sm transition-colors',
                  on
                    ? 'border-lime-brand bg-lime-brand text-ink'
                    : 'border-line text-white/80 hover:border-lime-brand/60',
                )}
              >
                {t.names['pt-BR'] ?? t.slug}
              </button>
            );
          })}
        </div>
      )}
      {picked ? (
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <Button onClick={() => save.mutate()} disabled={save.isPending}>
            Salvar trilhas do curso
          </Button>
          <Button variant="ghost" onClick={() => setPicked(null)}>
            Descartar
          </Button>
        </div>
      ) : null}
      {save.isError ? (
        <p role="alert" className="mt-2 text-sm text-danger">
          Não foi possível salvar as trilhas.
        </p>
      ) : null}
    </Card>
  );
}
