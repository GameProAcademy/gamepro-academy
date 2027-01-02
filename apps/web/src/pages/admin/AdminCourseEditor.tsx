import { useState, type ReactNode } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowDown, ArrowUp, Copy, Pencil, Plus, Trash2 } from 'lucide-react';
import { LOCALES, type Locale } from '@gamepro/shared';
import { Button, Card, INPUT, Spinner } from '../../components/ui';
import { HudLabel } from '../../components/vgl/TacticalBackdrop';
import { CourseTracksPicker } from './AdminTracks';
import { api, ApiError } from '../../lib/api';
import { STATUS_PT } from './AdminCourses';
import { LOCALE_LABEL } from '../../components/LanguageSelector';
import { DeleteCourse } from './DeleteCourse';
import { CoverField } from './CoverField';
import { LessonEditor, type AdminLesson } from './LessonEditor';
import { LocaleTabs, TR_STATUS_OPTIONS } from './LocaleTabs';
import { ROW_MAIN } from './responsive';

interface Tr {
  locale: Locale;
  status: string;
  title: string;
  description?: string | null;
  /** Course translations only: cover for this language (null = the course's general cover). */
  cover_path?: string | null;
}
interface AdminModule {
  id: string;
  position: number;
  status: string;
  release_after_days?: number;
  module_translations: Tr[];
  lessons: AdminLesson[];
}
interface AdminCourse {
  id: string;
  slug: string;
  status: string;
  level: string | null;
  featured: boolean;
  certificate_enabled: boolean;
  cover_path: string | null;
  course_translations: Tr[];
  modules: AdminModule[];
}

/** Same control shapes as the rest of the app (components/ui.tsx INPUT, CS2 PRO input). */
export const input = `${INPUT} bg-ink`;
export const textarea = `${INPUT} min-h-24 bg-ink py-2`;

export function Labeled({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block space-y-2 text-sm">
      <span className="block font-medium leading-none">{label}</span>
      {children}
    </label>
  );
}

export function errorText(e: unknown): string {
  if (e instanceof ApiError) {
    if (e.code === 'primary_locale_required')
      return 'Para publicar, o português (Brasil) precisa estar publicado com título.';
    if (e.code === 'unrecognized_video_url')
      return 'Link de vídeo não reconhecido para a plataforma escolhida.';
    if (e.code === 'conflict') return 'Conflito: já existe um registro com esse valor.';
    if (e.code === 'forbidden') return 'Você não tem permissão para esta ação.';
    if (e.fields?.length) return e.fields.map((f) => `${f.path}: ${f.message}`).join(' · ');
  }
  return 'Não foi possível salvar.';
}

export function AdminCourseEditor() {
  const { id = '' } = useParams();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const q = useQuery({
    queryKey: ['admin-course', id],
    queryFn: () => api<{ course: AdminCourse }>(`/v1/admin/courses/${id}`),
  });
  const refresh = () => void qc.invalidateQueries({ queryKey: ['admin-course', id] });
  const [editing, setEditing] = useState<{ moduleId: string; lesson?: AdminLesson } | null>(null);

  if (q.isLoading) return <Spinner label="Carregando…" />;
  if (!q.data) return <p className="text-danger">Curso não encontrado.</p>;
  const course = q.data.course;
  const modules = [...course.modules].sort((a, b) => a.position - b.position);

  return (
    <div className="space-y-8">
      {/* Re-mount on fresh server data so the form never shows stale values. */}
      <CourseSettings key={q.dataUpdatedAt} course={course} onSaved={refresh} />
      <CourseTracksPicker courseId={course.id} />
      <section>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-xl font-bold uppercase tracking-tight">
            Módulos e aulas
          </h2>
          <AddModule courseId={course.id} onDone={refresh} />
        </div>
        <div className="space-y-4">
          {modules.map((m, i) => (
            <ModuleCard
              key={`${m.id}-${q.dataUpdatedAt}`}
              module={m}
              canUp={i > 0}
              canDown={i < modules.length - 1}
              onMove={async (dir) => {
                const ids = modules.map((x) => x.id);
                const j = i + dir;
                [ids[i], ids[j]] = [ids[j] as string, ids[i] as string];
                await api(`/v1/admin/courses/${course.id}/modules/order`, {
                  method: 'PUT',
                  body: JSON.stringify({ ids }),
                });
                refresh();
              }}
              onChanged={refresh}
              onEditLesson={(lesson) => setEditing({ moduleId: m.id, lesson })}
              onNewLesson={() => setEditing({ moduleId: m.id })}
            />
          ))}
          {modules.length === 0 && <p className="text-muted-fg">Nenhum módulo ainda.</p>}
        </div>
      </section>
      <Card>
        <h2 className="font-display text-xl font-bold uppercase tracking-tight">Excluir curso</h2>
        <p className="mb-4 mt-2 text-sm text-muted-fg">
          Apaga o curso de vez. Para só tirá-lo do site, mude a situação para Arquivado.
        </p>
        <DeleteCourse
          course={{
            id: course.id,
            slug: course.slug,
            title:
              course.course_translations.find((t) => t.locale === 'pt-BR')?.title ?? course.slug,
          }}
          onDone={() => navigate('/admin/courses', { replace: true })}
        />
      </Card>
      {editing && (
        <LessonEditor
          moduleId={editing.moduleId}
          lesson={editing.lesson}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            refresh();
          }}
        />
      )}
    </div>
  );
}

function CourseSettings({ course, onSaved }: { course: AdminCourse; onSaved: () => void }) {
  const [locale, setLocale] = useState<Locale>('pt-BR');
  const [form, setForm] = useState(() => ({
    status: course.status,
    level: course.level ?? '',
    featured: course.featured,
    certificate_enabled: course.certificate_enabled,
    cover_path: course.cover_path,
  }));
  const [trs, setTrs] = useState<Partial<Record<Locale, Tr>>>(() =>
    Object.fromEntries(course.course_translations.map((t) => [t.locale, t])),
  );

  const save = useMutation({
    mutationFn: () => {
      const translations = Object.fromEntries(
        LOCALES.flatMap((l) => {
          const t = trs[l];
          return t && t.title.trim()
            ? [
                [
                  l,
                  {
                    status: t.status,
                    title: t.title,
                    description: t.description ?? null,
                    cover_path: t.cover_path ?? null,
                  },
                ],
              ]
            : [];
        }),
      );
      return api(`/v1/admin/courses/${course.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ ...form, level: form.level || null, translations }),
      });
    },
    onSuccess: onSaved,
  });

  const tr = trs[locale] ?? { locale, status: 'draft', title: '' };
  // Merges into the latest state: an upload may finish after other fields (or the tab) changed.
  const setTr = (patch: Partial<Tr>) =>
    setTrs((s) => ({
      ...s,
      [locale]: { ...(s[locale] ?? { locale, status: 'draft', title: '' }), ...patch },
    }));

  return (
    <Card>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <HudLabel>Editor de curso</HudLabel>
          <h1 className="mt-1 font-display text-2xl font-bold uppercase tracking-tight">
            {trs['pt-BR']?.title || course.slug}
          </h1>
          <p className="text-xs text-muted-fg">
            /{course.slug} · {STATUS_PT[course.status]}
          </p>
        </div>
        <Button onClick={() => save.mutate()} disabled={save.isPending}>
          Salvar curso
        </Button>
      </div>
      {save.isError && (
        <p role="alert" className="mb-4 text-sm text-danger">
          {errorText(save.error)}
        </p>
      )}
      {save.isSuccess && (
        <p role="status" className="mb-4 text-sm text-lime-brand">
          Curso salvo.
        </p>
      )}
      <div className="grid gap-4 sm:grid-cols-4">
        <Labeled label="Situação">
          <select
            className={input}
            value={form.status}
            onChange={(e) => setForm({ ...form, status: e.target.value })}
          >
            <option value="draft">Rascunho</option>
            <option value="published">Publicado</option>
            <option value="archived">Arquivado</option>
          </select>
        </Labeled>
        <Labeled label="Nível">
          <select
            className={input}
            value={form.level}
            onChange={(e) => setForm({ ...form, level: e.target.value })}
          >
            <option value="">—</option>
            <option value="beginner">Iniciante</option>
            <option value="intermediate">Intermediário</option>
            <option value="advanced">Avançado</option>
          </select>
        </Labeled>
        <label className="flex min-h-11 items-center gap-2 self-end text-sm">
          <input
            type="checkbox"
            checked={form.featured}
            onChange={(e) => setForm({ ...form, featured: e.target.checked })}
          />{' '}
          Destaque
        </label>
        <label className="flex min-h-11 items-center gap-2 self-end text-sm">
          <input
            type="checkbox"
            checked={form.certificate_enabled}
            onChange={(e) => setForm({ ...form, certificate_enabled: e.target.checked })}
          />{' '}
          Certificado
        </label>
      </div>
      <div className="mt-5">
        <CoverField
          label="Capa geral do curso"
          hint="Usada nos idiomas sem capa própria. WebP, AVIF, PNG ou JPEG, até 5 MB; ideal 1000×1300."
          value={form.cover_path}
          onChange={(key) => setForm((f) => ({ ...f, cover_path: key }))}
        />
      </div>
      <div className="mt-6">
        <LocaleTabs value={locale} onChange={setLocale} statusOf={(l) => trs[l]?.status} />
        <div className="grid grid-cols-[minmax(0,1fr)] gap-4 pt-4">
          <div className="grid gap-4 sm:grid-cols-[1fr_200px]">
            <Labeled label="Título">
              <input
                className={input}
                maxLength={200}
                value={tr.title}
                onChange={(e) => setTr({ title: e.target.value })}
              />
            </Labeled>
            <Labeled label="Status da tradução">
              <select
                className={input}
                value={tr.status}
                onChange={(e) => setTr({ status: e.target.value })}
              >
                {TR_STATUS_OPTIONS.map(([v, l]) => (
                  <option key={v} value={v}>
                    {l}
                  </option>
                ))}
              </select>
            </Labeled>
          </div>
          <Labeled label="Descrição">
            <textarea
              className={textarea}
              value={tr.description ?? ''}
              onChange={(e) => setTr({ description: e.target.value })}
            />
          </Labeled>
          <CoverField
            key={locale}
            label={`Capa em ${LOCALE_LABEL[locale]}`}
            hint="Opcional: aparece só para quem usa o site neste idioma. Sem ela, vale a capa geral."
            value={tr.cover_path}
            fallback={form.cover_path}
            disabledReason={
              tr.title.trim() ? undefined : 'Preencha o título neste idioma para enviar uma capa.'
            }
            onChange={(key) => setTr({ cover_path: key })}
            onClear={() => setTr({ cover_path: null })}
          />
        </div>
      </div>
    </Card>
  );
}

function AddModule({ courseId, onDone }: { courseId: string; onDone: () => void }) {
  const [title, setTitle] = useState('');
  const add = useMutation({
    mutationFn: () =>
      api(`/v1/admin/courses/${courseId}/modules`, {
        method: 'POST',
        body: JSON.stringify({ translations: { 'pt-BR': { title, status: 'draft' } } }),
      }),
    onSuccess: () => {
      setTitle('');
      onDone();
    },
  });
  return (
    <form
      className="flex gap-2 max-sm:w-full"
      onSubmit={(e) => {
        e.preventDefault();
        if (title.trim()) add.mutate();
      }}
    >
      <input
        className={input}
        placeholder="Título do novo módulo (pt-BR)"
        aria-label="Título do novo módulo"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
      />
      <Button type="submit" disabled={add.isPending}>
        <Plus className="h-4 w-4" /> Módulo
      </Button>
    </form>
  );
}

function ModuleCard({
  module: m,
  canUp,
  canDown,
  onMove,
  onChanged,
  onEditLesson,
  onNewLesson,
}: {
  module: AdminModule;
  canUp: boolean;
  canDown: boolean;
  onMove: (dir: -1 | 1) => Promise<void>;
  onChanged: () => void;
  onEditLesson: (l: AdminLesson) => void;
  onNewLesson: () => void;
}) {
  const [locale, setLocale] = useState<Locale>('pt-BR');
  const [trs, setTrs] = useState<Partial<Record<Locale, Tr>>>(() =>
    Object.fromEntries(m.module_translations.map((t) => [t.locale, t])),
  );
  const [status, setStatus] = useState(m.status);
  const [days, setDays] = useState(String(m.release_after_days ?? 0));
  const [error, setError] = useState('');
  const lessons = [...m.lessons].sort((a, b) => a.position - b.position);
  const tr = trs[locale] ?? { locale, status: 'draft', title: '' };

  async function run(fn: () => Promise<unknown>) {
    setError('');
    try {
      await fn();
      onChanged();
    } catch (e) {
      setError(errorText(e));
    }
  }

  const saveModule = () =>
    run(() =>
      api(`/v1/admin/modules/${m.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          status,
          release_after_days: Math.min(3650, Math.max(0, Number.parseInt(days, 10) || 0)),
          translations: Object.fromEntries(
            LOCALES.flatMap((l) =>
              trs[l]?.title.trim() ? [[l, { title: trs[l]?.title, status: trs[l]?.status }]] : [],
            ),
          ),
        }),
      }),
    );

  const moveLesson = (i: number, dir: -1 | 1) =>
    run(() => {
      const ids = lessons.map((x) => x.id);
      const j = i + dir;
      [ids[i], ids[j]] = [ids[j] as string, ids[i] as string];
      return api(`/v1/admin/modules/${m.id}/lessons/order`, {
        method: 'PUT',
        body: JSON.stringify({ ids }),
      });
    });

  return (
    <Card>
      <div className="flex flex-wrap items-start gap-3">
        <div className="min-w-0 flex-1 max-sm:basis-full">
          <LocaleTabs value={locale} onChange={setLocale} statusOf={(l) => trs[l]?.status} />
          <div className="mt-3 grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_150px_150px_120px_auto]">
            <input
              className={input}
              aria-label="Título do módulo"
              value={tr.title}
              onChange={(e) =>
                setTrs((s) => ({ ...s, [locale]: { ...tr, title: e.target.value } }))
              }
            />
            <select
              className={input}
              aria-label="Status da tradução"
              value={tr.status}
              onChange={(e) =>
                setTrs((s) => ({ ...s, [locale]: { ...tr, status: e.target.value } }))
              }
            >
              {TR_STATUS_OPTIONS.map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </select>
            <select
              className={input}
              aria-label="Situação do módulo"
              value={status}
              onChange={(e) => setStatus(e.target.value)}
            >
              <option value="draft">Oculto (rascunho)</option>
              <option value="published">Publicado</option>
            </select>
            <label
              className="flex items-center gap-2 text-xs text-muted-fg"
              title="Liberação programada: dias depois que o aluno começa o curso (0 = imediato)"
            >
              <input
                className={input}
                type="number"
                min={0}
                max={3650}
                inputMode="numeric"
                aria-label="Liberar após (dias)"
                value={days}
                onChange={(e) => setDays(e.target.value)}
              />
              <span className="whitespace-nowrap">dias</span>
            </label>
            <Button variant="outline" onClick={() => void saveModule()}>
              Salvar
            </Button>
          </div>
        </div>
        <div className="flex gap-1 max-sm:ml-auto">
          <Button
            variant="ghost"
            aria-label="Mover módulo para cima"
            disabled={!canUp}
            onClick={() => void run(() => onMove(-1))}
          >
            <ArrowUp className="h-4 w-4" />
          </Button>
          <Button
            variant="ghost"
            aria-label="Mover módulo para baixo"
            disabled={!canDown}
            onClick={() => void run(() => onMove(1))}
          >
            <ArrowDown className="h-4 w-4" />
          </Button>
          <Button
            variant="danger"
            aria-label="Excluir módulo"
            onClick={() => {
              if (
                window.confirm(
                  'Excluir este módulo e todas as suas aulas? Esta ação não pode ser desfeita.',
                )
              ) {
                void run(() => api(`/v1/admin/modules/${m.id}`, { method: 'DELETE' }));
              }
            }}
          >
            <Trash2 className="h-4 w-4" />
          </Button>
        </div>
      </div>
      {error && (
        <p role="alert" className="mt-3 text-sm text-danger">
          {error}
        </p>
      )}

      <ul className="mt-4 divide-y divide-white/5 rounded-xl border border-line/70">
        {lessons.map((l, i) => {
          const pt = l.lesson_translations.find((x) => x.locale === 'pt-BR');
          return (
            <li key={l.id} className="flex flex-wrap items-center gap-2 px-3 py-2 text-sm">
              <span className="w-6 text-muted-fg">{i + 1}</span>
              <span className={`${ROW_MAIN} sm:truncate`}>{pt?.title ?? '(sem título pt-BR)'}</span>
              <span className="text-xs text-muted-fg">{STATUS_PT[l.status]}</span>
              <span className="text-xs text-muted-fg">
                {
                  LOCALES.filter((loc) =>
                    l.lesson_translations.some((x) => x.locale === loc && x.video_id),
                  ).length
                }
                /5 vídeos
              </span>
              <span className="flex max-sm:basis-full max-sm:justify-between sm:gap-2">
                <Button
                  variant="ghost"
                  aria-label="Subir aula"
                  disabled={i === 0}
                  onClick={() => void moveLesson(i, -1)}
                >
                  <ArrowUp className="h-4 w-4" />
                </Button>
                <Button
                  variant="ghost"
                  aria-label="Descer aula"
                  disabled={i === lessons.length - 1}
                  onClick={() => void moveLesson(i, 1)}
                >
                  <ArrowDown className="h-4 w-4" />
                </Button>
                <Button variant="ghost" aria-label="Editar aula" onClick={() => onEditLesson(l)}>
                  <Pencil className="h-4 w-4" />
                </Button>
                <Button
                  variant="ghost"
                  aria-label="Duplicar aula"
                  onClick={() =>
                    void run(() => api(`/v1/admin/lessons/${l.id}/duplicate`, { method: 'POST' }))
                  }
                >
                  <Copy className="h-4 w-4" />
                </Button>
                <Button
                  variant="ghost"
                  aria-label="Excluir aula"
                  onClick={() => {
                    if (
                      window.confirm('Excluir esta aula? O progresso dos alunos nela será perdido.')
                    ) {
                      void run(() => api(`/v1/admin/lessons/${l.id}`, { method: 'DELETE' }));
                    }
                  }}
                >
                  <Trash2 className="h-4 w-4 text-danger" />
                </Button>
              </span>
            </li>
          );
        })}
        <li className="px-3 py-2">
          <Button variant="ghost" onClick={onNewLesson}>
            <Plus className="h-4 w-4" /> Nova aula
          </Button>
        </li>
      </ul>
    </Card>
  );
}
