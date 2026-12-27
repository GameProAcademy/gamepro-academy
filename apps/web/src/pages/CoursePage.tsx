import { PassRequired } from '../components/GameProPass';
import { useMemo } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import {
  Award,
  ChevronLeft,
  Layers,
  ListVideo,
  PlayCircle,
  RotateCcw,
  Signal,
  Tag,
} from 'lucide-react';
import type { Locale } from '@gamepro/shared';
import { Card, cx } from '../components/ui';
import { Flag } from '../components/LanguageSelector';
import { HudLabel } from '../components/vgl/TacticalBackdrop';
import { useAuth } from '../lib/auth';
import { coverUrl } from '../lib/uploads';
import {
  fetchCourseTree,
  coverPathFor,
  fetchLessonTitles,
  fetchMyAccess,
  fetchProgress,
  fetchRelease,
  flatLessons,
  pick,
  startCourse,
} from '../lib/catalog';
import { categoryName, courseState, fetchCategories, fetchQuizLessons } from '../lib/library';
import { useLessonTitles, useLibrary } from '../lib/useLibrary';
import { CourseCover, Meter, StateChip } from '../components/lms/LibraryParts';
import { Curriculum } from '../components/lms/Curriculum';
import { CertificateCard } from '../components/lms/CertificateCard';

type Tab = 'overview' | 'content' | 'certificate';

export function CoursePage() {
  const { slug = '' } = useParams();
  const { t, i18n } = useTranslation();
  const { session, emailVerified } = useAuth();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [params, setParams] = useSearchParams();
  const { entries } = useLibrary();

  const tree = useQuery({
    queryKey: ['course', slug, session?.user.id],
    queryFn: () => fetchCourseTree(slug),
  });
  const course = tree.data;
  const lessons = useMemo(() => (course ? flatLessons(course) : []), [course]);
  const progress = useQuery({
    queryKey: ['progress', course?.id, session?.user.id],
    queryFn: () =>
      fetchProgress(
        course?.id ?? '',
        lessons.map((l) => l.id),
      ),
    enabled: Boolean(session && course),
  });
  const access = useQuery({
    queryKey: ['my-access', session?.user.id],
    queryFn: fetchMyAccess,
    enabled: Boolean(session && emailVerified),
  });
  const entry = course ? entries.get(course.id) : undefined;
  const quiz = useQuery({
    queryKey: ['quiz-lessons', course?.id, session?.user.id],
    queryFn: () => fetchQuizLessons(course?.id ?? ''),
    enabled: Boolean(entry),
  });
  const categories = useQuery({ queryKey: ['categories'], queryFn: fetchCategories });
  const lessonTitles = useQuery({
    queryKey: ['course-titles', course?.id],
    queryFn: () => fetchLessonTitles(course?.id ?? ''),
    enabled: Boolean(course),
    staleTime: 5 * 60_000,
  });
  const release = useQuery({
    queryKey: ['course-release', course?.id, session?.user.id],
    queryFn: () => fetchRelease(course?.id ?? ''),
    enabled: Boolean(session && course),
  });
  const nextTitle = useLessonTitles(entry?.next_lesson_id ? [entry.next_lesson_id] : []);

  const start = useMutation({
    mutationFn: async () => {
      if (course) await startCourse(course.id);
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['my-library'] });
      navigate(lessons[0] ? `/learn/${slug}/${lessons[0].id}` : `/learn/${slug}`);
    },
  });

  if (tree.isLoading) return <CourseSkeleton />;
  if (tree.isError)
    return (
      <p role="alert" className="text-danger">
        {t('error_generic')}
      </p>
    );
  if (!course) return <p className="text-muted-fg">{t('not_found')}</p>;

  const tr = pick(course.course_translations, i18n.language);
  const native = course.course_translations.some((c) => c.locale === i18n.language);
  const state = courseState(entry);
  const completed = progress.data?.completed ?? new Set<string>();
  const percent = entry?.percent ?? 0;
  const canLearn = Boolean(session && emailVerified && access.data === 'granted');
  const cats = (categories.data ?? []).filter((c) =>
    (course.course_categories ?? []).some((cc) => cc.category_id === c.id),
  );
  const cover = coverUrl(coverPathFor(course, i18n.language));

  const requested = params.get('tab') as Tab | null;
  const tabs: Tab[] = [
    'overview',
    'content',
    ...(course.certificate_enabled ? (['certificate'] as const) : []),
  ];
  const tab: Tab =
    requested && tabs.includes(requested)
      ? requested
      : state === 'not_started'
        ? 'overview'
        : 'content';
  const setTab = (next: Tab) => {
    const p = new URLSearchParams(params);
    p.set('tab', next);
    setParams(p, { replace: true });
  };

  const resumeHref = entry?.next_lesson_id
    ? `/learn/${slug}/${entry.next_lesson_id}`
    : `/learn/${slug}`;

  const primary = !session ? (
    <Link
      to={`/login?next=/courses/${slug}`}
      className="inline-flex min-h-12 items-center justify-center gap-2 rounded-lg bg-lime-brand px-6 font-semibold text-ink shadow-glow hover:brightness-110"
    >
      {t('nav_login')}
    </Link>
  ) : !emailVerified ? (
    <p className="text-sm text-warning">{t('verify_email_needed')}</p>
  ) : access.data === 'subscription_required' ? (
    <PassRequired compact />
  ) : access.data === 'waitlist' ? (
    <div role="status">
      <p className="font-semibold text-lime-brand">{t('private_beta_title')}</p>
      <p className="mt-1 text-sm text-muted-fg">{t('private_beta_body')}</p>
    </div>
  ) : state === 'not_started' ? (
    <button
      type="button"
      disabled={start.isPending || lessons.length === 0 || !canLearn}
      onClick={() => start.mutate()}
      data-course-cta="start"
      className="inline-flex min-h-12 items-center justify-center gap-2 rounded-lg bg-lime-brand px-6 font-semibold text-ink shadow-glow hover:brightness-110 disabled:opacity-50"
    >
      <PlayCircle className="h-5 w-5" aria-hidden="true" /> {t('start_course')}
    </button>
  ) : state === 'in_progress' ? (
    <Link
      to={resumeHref}
      data-course-cta="continue"
      className="inline-flex min-h-12 items-center justify-center gap-2 rounded-lg bg-lime-brand px-6 font-semibold text-ink shadow-glow hover:brightness-110"
    >
      <PlayCircle className="h-5 w-5" aria-hidden="true" /> {t('continue_course')}
    </Link>
  ) : (
    <Link
      to={lessons[0] ? `/learn/${slug}/${lessons[0].id}` : `/learn/${slug}`}
      data-course-cta="restart"
      className="inline-flex min-h-12 items-center justify-center gap-2 rounded-lg border border-lime-brand/60 px-6 font-semibold text-lime-brand hover:bg-lime-brand/10"
    >
      <RotateCcw className="h-5 w-5" aria-hidden="true" /> {t('lms.restart')}
    </Link>
  );

  return (
    <div className="space-y-8">
      {/* Hero */}
      <section
        data-course-hero
        className="relative -mx-4 overflow-hidden border-y border-line/70 bg-graphite sm:mx-0 sm:rounded-2xl sm:border"
      >
        {cover ? (
          <img
            src={cover}
            alt=""
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 h-full w-full scale-110 object-cover opacity-25 blur-2xl"
          />
        ) : null}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-ink via-ink/85 to-ink/40" />
        <div
          className="grid-backdrop pointer-events-none absolute inset-0 opacity-15"
          aria-hidden
        />
        <div className="relative grid gap-6 px-4 py-6 sm:grid-cols-[auto_1fr] sm:gap-8 sm:px-8 sm:py-9">
          <div className="hidden w-40 shrink-0 overflow-hidden rounded-xl border border-line shadow-[0_20px_50px_-20px_rgba(0,0,0,0.8)] sm:block lg:w-52">
            <div className="aspect-[10/13]">
              <CourseCover course={course} eager sizes="208px" />
            </div>
          </div>
          <div className="min-w-0 vgl-rise">
            <Link
              to="/courses"
              className="inline-flex items-center gap-1 text-xs text-muted-fg hover:text-lime-brand"
            >
              <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" /> {t('lms.explore_title')}
            </Link>
            <div className="mt-3 flex items-start gap-3 sm:block">
              <div className="w-20 shrink-0 overflow-hidden rounded-lg border border-line sm:hidden">
                <div className="aspect-[10/13]">
                  <CourseCover course={course} eager sizes="80px" />
                </div>
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  {session ? <StateChip state={state} /> : null}
                  {cats.map((c) => (
                    <span
                      key={c.id}
                      className="inline-flex items-center gap-1 rounded-md border border-line bg-ink/60 px-2 py-1 font-mono text-[10px] uppercase tracking-[0.12em] text-muted-fg"
                    >
                      <Tag className="h-3 w-3" aria-hidden="true" />
                      {categoryName(c, i18n.language)}
                    </span>
                  ))}
                </div>
                <h1 className="mt-2 font-display text-2xl font-bold uppercase leading-tight tracking-tight sm:text-4xl">
                  {tr?.title}
                </h1>
              </div>
            </div>
            {!native ? (
              <p className="mt-3 flex flex-wrap items-center gap-2 text-sm text-warning">
                {t('available_in')}:{' '}
                {course.course_translations.map((c) => (
                  <Flag key={c.locale} locale={c.locale as Locale} />
                ))}
              </p>
            ) : null}
            {tr?.description ? (
              <p className="mt-3 line-clamp-3 max-w-2xl text-sm leading-relaxed text-white/75 sm:text-base">
                {tr.description}
              </p>
            ) : null}
            <ul className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-sm text-white/70">
              <li className="inline-flex items-center gap-1.5">
                <Layers className="h-4 w-4 text-lime-brand" aria-hidden="true" />
                {t('modules_count', { count: course.modules.length })}
              </li>
              <li className="inline-flex items-center gap-1.5">
                <ListVideo className="h-4 w-4 text-lime-brand" aria-hidden="true" />
                {t('lessons_count', { count: lessons.length })}
              </li>
              {course.level ? (
                <li className="inline-flex items-center gap-1.5">
                  <Signal className="h-4 w-4 text-lime-brand" aria-hidden="true" />
                  {t(`level_${course.level}`)}
                </li>
              ) : null}
              {course.certificate_enabled ? (
                <li className="inline-flex items-center gap-1.5">
                  <Award className="h-4 w-4 text-lime-brand" aria-hidden="true" />
                  {t('lms.tab_certificate')}
                </li>
              ) : null}
            </ul>
            {entry && state !== 'not_started' ? (
              <div className="mt-5 max-w-md">
                <div className="mb-1.5 flex items-baseline justify-between font-mono text-xs">
                  <span className="uppercase tracking-[0.12em] text-muted-fg">
                    {t('lms.your_progress')}
                  </span>
                  <span className="tabular-nums text-white">
                    {percent}% ·{' '}
                    {t('lms.lessons_done', {
                      done: entry.completed_lessons,
                      total: entry.total_lessons,
                    })}
                  </span>
                </div>
                <Meter percent={percent} label={t('progress_label', { percent })} />
              </div>
            ) : null}
            <div className="mt-6 flex flex-wrap items-center gap-3">
              {primary}
              {state === 'in_progress' && nextTitle.data && entry?.next_lesson_id ? (
                <p className="min-w-0 text-sm text-muted-fg">
                  {t('lms.next_lesson_label')}:{' '}
                  <span className="text-white">{nextTitle.data.get(entry.next_lesson_id)}</span>
                </p>
              ) : null}
              {state === 'completed' && course.certificate_enabled ? (
                <button
                  type="button"
                  onClick={() => setTab('certificate')}
                  className="inline-flex min-h-12 items-center gap-2 rounded-lg bg-lime-brand px-5 font-semibold text-ink"
                >
                  <Award className="h-5 w-5" aria-hidden="true" /> {t('lms.tab_certificate')}
                </button>
              ) : null}
            </div>
            {start.isError ? (
              <p role="alert" className="mt-3 text-sm text-danger">
                {t('error_generic')}
              </p>
            ) : null}
          </div>
        </div>
      </section>

      {/* Tabs */}
      <div
        role="tablist"
        aria-label={tr?.title}
        className="flex gap-1 overflow-x-auto border-b border-line [scrollbar-width:none]"
      >
        {tabs.map((id) => (
          <button
            key={id}
            role="tab"
            id={`tab-${id}`}
            aria-selected={tab === id}
            aria-controls={`panel-${id}`}
            onClick={() => setTab(id)}
            className={cx(
              'relative min-h-11 shrink-0 px-4 text-sm font-medium transition-colors',
              tab === id ? 'text-lime-brand' : 'text-white/70 hover:text-white',
            )}
          >
            {t(`lms.tab_${id}`)}
            {tab === id ? (
              <span className="absolute inset-x-2 -bottom-px h-0.5 rounded bg-lime-brand" />
            ) : null}
          </button>
        ))}
      </div>

      <div className="grid gap-8 lg:grid-cols-[1fr_340px]">
        <div
          role="tabpanel"
          id={`panel-${tab}`}
          aria-labelledby={`tab-${tab}`}
          className="min-w-0"
          key={tab}
        >
          {tab === 'overview' ? (
            <div className="space-y-6 vgl-rise">
              <section>
                <h2 className="font-display text-lg font-bold uppercase tracking-tight">
                  {t('lms.about_course')}
                </h2>
                <p className="mt-3 whitespace-pre-line leading-relaxed text-white/80">
                  {tr?.description || '—'}
                </p>
              </section>
              <section>
                <div className="mb-3 flex items-center justify-between">
                  <h2 className="font-display text-lg font-bold uppercase tracking-tight">
                    {t('lms.tab_content')}
                  </h2>
                  <button
                    type="button"
                    onClick={() => setTab('content')}
                    className="text-sm text-lime-brand hover:underline"
                  >
                    {t('lms.expand_all')}
                  </button>
                </div>
                <ol className="grid gap-2 sm:grid-cols-2">
                  {course.modules.map((m, i) => (
                    <li
                      key={m.id}
                      className="flex items-center gap-3 rounded-lg border border-line bg-graphite/60 px-3 py-2.5"
                    >
                      <span className="font-mono text-xs text-lime-brand">
                        {String(i + 1).padStart(2, '0')}
                      </span>
                      <span className="min-w-0 flex-1 truncate text-sm">
                        {pick(m.module_translations, i18n.language)?.title}
                      </span>
                      <span className="font-mono text-[11px] text-muted-fg">
                        {m.lessons.length}
                      </span>
                    </li>
                  ))}
                </ol>
              </section>
            </div>
          ) : tab === 'content' ? (
            <Curriculum
              course={course}
              completed={completed}
              nextId={state === 'not_started' ? lessons[0]?.id : entry?.next_lesson_id}
              quizLessons={quiz.data}
              linkable={canLearn}
              titles={lessonTitles.data}
              release={release.data}
            />
          ) : (
            <CertificateCard
              courseId={course.id}
              enabled={course.certificate_enabled ?? false}
              code={entry?.certificate_code ?? null}
              percent={percent}
            />
          )}
        </div>

        <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
          <Card>
            <HudLabel>{t('lms.your_progress')}</HudLabel>
            {session && entry ? (
              <>
                <p className="mt-3 font-display text-4xl font-bold tabular-nums text-white">
                  {percent}
                  <span className="text-lg text-muted-fg">%</span>
                </p>
                <Meter
                  percent={percent}
                  label={t('progress_label', { percent })}
                  className="mt-3"
                />
                <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
                  <div className="rounded-lg border border-line/70 p-3">
                    <dt className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-fg">
                      {t('lms.lesson_done')}
                    </dt>
                    <dd className="mt-1 font-display text-xl font-bold tabular-nums">
                      {entry.completed_lessons}/{entry.total_lessons}
                    </dd>
                  </div>
                  <div className="rounded-lg border border-line/70 p-3">
                    <dt className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted-fg">
                      {t('lms.modules_label')}
                    </dt>
                    <dd className="mt-1 font-display text-xl font-bold tabular-nums">
                      {course.modules.length}
                    </dd>
                  </div>
                </dl>
              </>
            ) : (
              <p className="mt-3 text-sm text-muted-fg">
                {session ? t('lms.welcome_new_sub') : t('sign_in_to_start')}
              </p>
            )}
            <div className="mt-5 [&>*]:w-full">{primary}</div>
          </Card>
        </aside>
      </div>
    </div>
  );
}

function CourseSkeleton() {
  return (
    <div className="space-y-6" aria-hidden="true">
      <div className="lms-skeleton h-64 w-full rounded-2xl" />
      <div className="lms-skeleton h-10 w-72" />
      <div className="grid gap-3">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="lms-skeleton h-16 w-full" />
        ))}
      </div>
    </div>
  );
}
