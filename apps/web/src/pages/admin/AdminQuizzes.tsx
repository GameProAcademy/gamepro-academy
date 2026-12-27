import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, ListChecks, Pencil, Plus, Send, Trash2 } from 'lucide-react';
import { LOCALES, type Locale } from '@gamepro/shared';
import { Flag, LOCALE_LABEL } from '../../components/LanguageSelector';
import { Badge, Button, Card, PageHeader, Select, Spinner, cx } from '../../components/ui';
import { api } from '../../lib/api';
import { STATUS_PT } from './AdminCourses';
import { ROW_MAIN } from './responsive';
import { QuizEditor } from './QuizEditor';

type Titles = Partial<Record<Locale, string>>;

export interface AdminQuiz {
  lesson_id: string;
  pass_percent: number;
  max_attempts: number | null;
  updated_at: string;
  questions: number;
  coverage: Partial<Record<Locale, number>>;
  lesson: { status: string; titles: Titles };
  module: { id: string; status: string; titles: Titles };
  course: { id: string; slug: string; status: string; titles: Titles };
}

interface CourseRow {
  id: string;
  slug: string;
  status: string;
  course_translations: { locale: Locale; title: string }[];
}

interface CourseTree {
  id: string;
  slug: string;
  status: string;
  course_translations: { locale: Locale; title: string }[];
  modules: {
    id: string;
    position: number;
    status: string;
    module_translations: { locale: Locale; title: string }[];
    lessons: {
      id: string;
      position: number;
      status: string;
      lesson_translations: { locale: Locale; title: string }[];
    }[];
  }[];
}

const pt = (t: Titles | { locale: Locale; title: string }[] | undefined, fallback = '—') => {
  if (!t) return fallback;
  if (Array.isArray(t))
    return t.find((x) => x.locale === 'pt-BR')?.title ?? t[0]?.title ?? fallback;
  return t['pt-BR'] ?? Object.values(t)[0] ?? fallback;
};

export function useAdminQuizzes() {
  return useQuery({
    queryKey: ['admin-quizzes'],
    queryFn: () => api<{ quizzes: AdminQuiz[] }>('/v1/admin/quizzes').then((r) => r.quizzes),
  });
}

function useCourseTree(id: string | null) {
  return useQuery({
    queryKey: ['admin-course', id],
    enabled: Boolean(id),
    queryFn: () => api<{ course: CourseTree }>(`/v1/admin/courses/${id}`).then((r) => r.course),
  });
}

const editHref = (courseId: string, lessonId: string) =>
  `/admin/quizzes/${lessonId}?course=${courseId}`;

/** Flags of the languages the questions are written in (full / partial / missing). */
function Coverage({ coverage, total }: { coverage: AdminQuiz['coverage']; total: number }) {
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5" aria-label="Idiomas">
      {LOCALES.map((l) => {
        const n = coverage[l] ?? 0;
        const state = total > 0 && n >= total ? 'full' : n > 0 ? 'partial' : 'none';
        return (
          <span
            key={l}
            title={`${LOCALE_LABEL[l]}: ${n}/${total} perguntas`}
            className={cx(
              'inline-flex items-center rounded-sm',
              state === 'none' && 'opacity-25 grayscale',
              state === 'partial' && 'opacity-60',
            )}
          >
            <Flag locale={l} />
          </span>
        );
      })}
    </span>
  );
}

/** Confirmation panel: delete the quiz only, or the quiz and its lesson. */
function DeleteQuiz({
  quiz,
  onDone,
  compact,
}: {
  quiz: { lesson_id: string; title: string };
  onDone: () => void;
  compact?: boolean;
}) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [withLesson, setWithLesson] = useState(false);
  const remove = useMutation({
    mutationFn: () =>
      api(`/v1/admin/quizzes/${quiz.lesson_id}${withLesson ? '?lesson=1' : ''}`, {
        method: 'DELETE',
      }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['admin-quizzes'] });
      void qc.invalidateQueries({ queryKey: ['admin-quiz', quiz.lesson_id] });
      void qc.invalidateQueries({ queryKey: ['admin-course'] });
      setOpen(false);
      onDone();
    },
  });
  if (!open) {
    return (
      <Button
        variant="danger"
        aria-label={`Excluir o quiz de ${quiz.title}`}
        onClick={() => setOpen(true)}
        data-delete-quiz
      >
        <Trash2 /> {compact ? null : 'Excluir quiz'}
      </Button>
    );
  }
  return (
    <div
      role="alertdialog"
      aria-label="Confirmar exclusão"
      className="w-full rounded-lg border border-danger/40 bg-danger/5 p-3 text-sm"
    >
      <p>
        Excluir o quiz de <strong>{quiz.title}</strong>? O histórico de tentativas dos alunos é
        mantido.
      </p>
      <label className="mt-2 flex items-center gap-2 text-muted-fg">
        <input
          type="checkbox"
          checked={withLesson}
          onChange={(e) => setWithLesson(e.target.checked)}
        />
        Excluir também a aula (e o módulo, se ficar vazio)
      </label>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button variant="danger" disabled={remove.isPending} onClick={() => remove.mutate()}>
          <Trash2 /> Confirmar exclusão
        </Button>
        <Button variant="ghost" onClick={() => setOpen(false)}>
          Cancelar
        </Button>
      </div>
      {remove.isError ? (
        <p role="alert" className="mt-2 text-danger">
          Não foi possível excluir. Tente novamente.
        </p>
      ) : null}
    </div>
  );
}

/** Admin › Cursos › Quizzes: every quiz, grouped by course, plus creation. */
export function AdminQuizzes() {
  const quizzes = useAdminQuizzes();
  const courses = useQuery({
    queryKey: ['admin-courses'],
    queryFn: () => api<{ courses: CourseRow[] }>('/v1/admin/courses'),
  });

  const groups = useMemo(() => {
    const map = new Map<string, { course: AdminQuiz['course']; items: AdminQuiz[] }>();
    for (const q of quizzes.data ?? []) {
      const g = map.get(q.course.id) ?? { course: q.course, items: [] };
      g.items.push(q);
      map.set(q.course.id, g);
    }
    return [...map.values()].sort((a, b) =>
      pt(a.course.titles).localeCompare(pt(b.course.titles), 'pt-BR', { numeric: true }),
    );
  }, [quizzes.data]);

  return (
    <div className="space-y-6" data-admin-quizzes>
      <PageHeader
        eyebrow="Cursos"
        title="Quizzes"
        subtitle="Crie, edite e exclua os quizzes dos cursos. Uma aula com quiz só é concluída quando o aluno atinge a nota mínima; o quiz final fecha o curso."
      />
      <NewQuiz courses={courses.data?.courses ?? []} existing={quizzes.data ?? []} />

      {quizzes.isLoading ? (
        <Spinner label="Carregando…" />
      ) : quizzes.isError ? (
        <p role="alert" className="text-danger">
          Não foi possível carregar os quizzes.
        </p>
      ) : groups.length === 0 ? (
        <p className="text-muted-fg">Nenhum quiz ainda.</p>
      ) : (
        <div className="space-y-5">
          {groups.map((g) => (
            <section
              key={g.course.id}
              aria-label={pt(g.course.titles)}
              data-quiz-course={g.course.slug}
            >
              <h2 className="mb-2 flex flex-wrap items-center gap-2 font-display text-lg font-bold">
                {pt(g.course.titles)}
                {g.course.status !== 'published' ? (
                  <Badge tone="warning">
                    Curso: {STATUS_PT[g.course.status] ?? g.course.status}
                  </Badge>
                ) : null}
              </h2>
              <ul className="space-y-2">
                {g.items.map((q) => (
                  <li key={q.lesson_id} data-quiz={q.lesson_id}>
                    <Card className="p-0">
                      <div className="flex flex-wrap items-center gap-3 px-4 py-3">
                        <ListChecks className="h-4 w-4 text-lime-brand" aria-hidden="true" />
                        <div className={ROW_MAIN}>
                          <p className="font-semibold">{pt(q.lesson.titles)}</p>
                          <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-[11px] text-muted-fg">
                            <span>{pt(q.module.titles)}</span>·
                            <span>
                              {q.questions} {q.questions === 1 ? 'pergunta' : 'perguntas'}
                            </span>
                            ·<span>nota mínima {q.pass_percent}%</span>·
                            <span>
                              {q.max_attempts
                                ? `${q.max_attempts} tentativas`
                                : 'tentativas ilimitadas'}
                            </span>
                          </p>
                        </div>
                        <Coverage coverage={q.coverage} total={q.questions} />
                        {q.lesson.status !== 'published' || q.module.status !== 'published' ? (
                          <Badge tone="warning">Rascunho</Badge>
                        ) : (
                          <Badge tone="lime">Publicado</Badge>
                        )}
                        <Link
                          to={editHref(q.course.id, q.lesson_id)}
                          className="inline-flex min-h-10 items-center gap-2 rounded-md border border-line px-4 text-sm hover:border-lime-brand hover:text-lime-brand"
                        >
                          <Pencil className="h-4 w-4" /> Editar
                        </Link>
                        <DeleteQuiz
                          compact
                          quiz={{ lesson_id: q.lesson_id, title: pt(q.lesson.titles) }}
                          onDone={() => undefined}
                        />
                      </div>
                    </Card>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}

/** Pick a course, then create a final-quiz lesson or put a quiz on an existing lesson. */
function NewQuiz({ courses, existing }: { courses: CourseRow[]; existing: AdminQuiz[] }) {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [courseId, setCourseId] = useState('');
  const [lessonId, setLessonId] = useState('');
  const tree = useCourseTree(courseId || null);
  const withQuiz = useMemo(() => new Set(existing.map((q) => q.lesson_id)), [existing]);
  const sorted = useMemo(
    () =>
      [...courses].sort((a, b) =>
        pt(a.course_translations).localeCompare(pt(b.course_translations), 'pt-BR', {
          numeric: true,
        }),
      ),
    [courses],
  );

  const create = useMutation({
    mutationFn: () =>
      api<{ lesson_id: string }>('/v1/admin/quizzes', {
        method: 'POST',
        body: JSON.stringify({ course_id: courseId }),
      }),
    onSuccess: (r) => {
      void qc.invalidateQueries({ queryKey: ['admin-course', courseId] });
      navigate(editHref(courseId, r.lesson_id));
    },
  });

  const lessons =
    tree.data?.modules
      .slice()
      .sort((a, b) => a.position - b.position)
      .flatMap((m) =>
        m.lessons
          .slice()
          .sort((a, b) => a.position - b.position)
          .filter((l) => !withQuiz.has(l.id))
          .map((l) => ({
            id: l.id,
            label: `${pt(m.module_translations)} › ${pt(l.lesson_translations)}`,
          })),
      ) ?? [];

  return (
    <Card>
      <h2 className="mb-3 flex items-center gap-2 font-semibold">
        <Plus className="h-4 w-4 text-lime-brand" /> Novo quiz
      </h2>
      <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <label className="block text-sm">
          <span className="mb-1 block text-muted-fg">Curso</span>
          <Select
            value={courseId}
            onChange={(e) => {
              setCourseId(e.target.value);
              setLessonId('');
            }}
            data-new-quiz-course
          >
            <option value="">Escolha um curso…</option>
            {sorted.map((c) => (
              <option key={c.id} value={c.id}>
                {pt(c.course_translations)}
                {c.status !== 'published' ? ` (${STATUS_PT[c.status] ?? c.status})` : ''}
              </option>
            ))}
          </Select>
        </label>
        <label className="block text-sm">
          <span className="mb-1 block text-muted-fg">Ou numa aula existente (sem quiz)</span>
          <Select
            value={lessonId}
            disabled={!courseId || tree.isLoading}
            onChange={(e) => setLessonId(e.target.value)}
          >
            <option value="">{tree.isLoading ? 'Carregando aulas…' : 'Escolha uma aula…'}</option>
            {lessons.map((l) => (
              <option key={l.id} value={l.id}>
                {l.label}
              </option>
            ))}
          </Select>
        </label>
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        <Button
          disabled={!courseId || create.isPending}
          onClick={() => create.mutate()}
          data-create-final-quiz
        >
          <Plus /> Criar quiz final no fim do curso
        </Button>
        <Button
          variant="outline"
          disabled={!lessonId}
          onClick={() => navigate(editHref(courseId, lessonId))}
        >
          <Pencil /> Criar quiz na aula escolhida
        </Button>
      </div>
      <p className="mt-2 text-xs text-muted-fg">
        O quiz final cria o módulo “Avaliação final” com a aula “Quiz final” (títulos nos 5 idiomas)
        como rascunho. Escreva as perguntas e clique em Publicar.
      </p>
      {create.isError ? (
        <p role="alert" className="mt-2 text-sm text-danger">
          Não foi possível criar o quiz. Tente novamente.
        </p>
      ) : null}
    </Card>
  );
}

function findLesson(tree: CourseTree | undefined, lessonId: string) {
  for (const m of tree?.modules ?? []) {
    const l = m.lessons.find((x) => x.id === lessonId);
    if (l) return { module: m, lesson: l };
  }
  return null;
}

/** Admin › Cursos › Quizzes › Editar: questions per language, publication and deletion. */
export function AdminQuizEdit() {
  const { lessonId = '' } = useParams();
  const [params] = useSearchParams();
  const courseId = params.get('course');
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [locale, setLocale] = useState<Locale>('pt-BR');
  const tree = useCourseTree(courseId);

  const found = findLesson(tree.data, lessonId);

  const publish = useMutation({
    mutationFn: async () => {
      if (!found) return;
      if (found.module.status !== 'published') {
        await api(`/v1/admin/modules/${found.module.id}`, {
          method: 'PATCH',
          body: JSON.stringify({ status: 'published' }),
        });
      }
      if (found.lesson.status !== 'published') {
        await api(`/v1/admin/lessons/${found.lesson.id}`, {
          method: 'PATCH',
          body: JSON.stringify({ status: 'published' }),
        });
      }
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['admin-course', courseId] });
      void qc.invalidateQueries({ queryKey: ['admin-quizzes'] });
    },
  });

  const lessonTitle = found ? pt(found.lesson.lesson_translations) : '';
  const published = found?.lesson.status === 'published' && found.module.status === 'published';

  return (
    <div className="space-y-6" data-admin-quiz-edit>
      <Link
        to="/admin/quizzes"
        className="inline-flex items-center gap-1 text-sm text-muted-fg hover:text-lime-brand"
      >
        <ArrowLeft className="h-4 w-4" /> Quizzes
      </Link>
      {!courseId ? (
        <p role="alert" className="text-danger">
          Abra o quiz pela lista de quizzes.
        </p>
      ) : tree.isLoading ? (
        <Spinner label="Carregando…" />
      ) : !found || !tree.data ? (
        <p role="alert" className="text-danger">
          Aula não encontrada neste curso.
        </p>
      ) : (
        <>
          <PageHeader
            eyebrow={`${pt(tree.data.course_translations)} › ${pt(found.module.module_translations)}`}
            title={`Quiz: ${lessonTitle}`}
            actions={
              <>
                {published ? (
                  <Badge tone="lime">Publicado</Badge>
                ) : (
                  <Button
                    onClick={() => publish.mutate()}
                    disabled={publish.isPending}
                    data-publish-quiz-lesson
                  >
                    <Send /> Publicar aula
                  </Button>
                )}
                <Link
                  to={`/admin/courses/${tree.data.id}`}
                  className="inline-flex min-h-10 items-center rounded-md border border-line px-4 text-sm hover:border-lime-brand hover:text-lime-brand"
                >
                  Abrir curso no editor
                </Link>
              </>
            }
          >
            {!published ? (
              <p className="text-sm text-warning">
                A aula está em rascunho: os alunos ainda não veem este quiz.
              </p>
            ) : null}
            {publish.isError ? (
              <p role="alert" className="text-sm text-danger">
                Não foi possível publicar. Confira se a aula tem título em português.
              </p>
            ) : null}
          </PageHeader>

          <div role="tablist" aria-label="Idioma dos textos" className="flex flex-wrap gap-2">
            {LOCALES.map((l) => (
              <button
                key={l}
                type="button"
                role="tab"
                aria-selected={locale === l}
                onClick={() => setLocale(l)}
                className={cx(
                  'inline-flex min-h-10 items-center gap-2 rounded-md border px-3 text-sm',
                  locale === l
                    ? 'border-lime-brand bg-lime-brand/10 text-white'
                    : 'border-line text-muted-fg hover:text-white',
                )}
              >
                <Flag locale={l} /> {LOCALE_LABEL[l]}
              </button>
            ))}
          </div>

          <QuizEditor lessonId={lessonId} locale={locale} />

          <DeleteQuiz
            quiz={{ lesson_id: lessonId, title: lessonTitle }}
            onDone={() => navigate('/admin/quizzes')}
          />
        </>
      )}
    </div>
  );
}
