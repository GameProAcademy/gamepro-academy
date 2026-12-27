import { lazyPage } from '../lib/lazyPage';
import { PassRequired } from '../components/GameProPass';
import { Suspense, useEffect, useMemo, useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { CheckCircle2, ChevronLeft, ChevronRight, ListVideo, Lock, Trophy, X } from 'lucide-react';
import type { Locale } from '@gamepro/shared';
import { VideoPlayer } from '../components/player/VideoPlayer';
import { QuizPanel } from '../components/quiz/QuizPanel';
import { fetchQuiz } from '../lib/quiz';
import { Flag, LOCALE_LABEL } from '../components/LanguageSelector';
import { Badge, Button, Card, Spinner } from '../components/ui';
import { HudLabel } from '../components/vgl/TacticalBackdrop';
import { MapScene } from '../components/vgl/MapScene';
import { mapForKey } from '../lib/cs2/assets';
import { fetchQuizLessons } from '../lib/library';
import { useLibrary } from '../lib/useLibrary';
import { Meter } from '../components/lms/LibraryParts';
import { Curriculum } from '../components/lms/Curriculum';
import { LessonDownloads } from '../components/lms/LessonDownloads';
import { LessonBlocks } from '../components/lesson/LessonBlocks';
import { CertificateCard } from '../components/lms/CertificateCard';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import {
  fetchCourseTree,
  fetchLessonContent,
  fetchLessonTitles,
  fetchProgress,
  fetchRelease,
  flatLessons,
  isCourseComplete,
  fetchMyAccess,
  pick,
  resolveEntryLesson,
  saveProgress,
  startCourse,
} from '../lib/catalog';

const PdfViewer = lazyPage(() =>
  import('../components/pdf/PdfViewer').then((m) => ({ default: m.PdfViewer })),
);

function LessonPdf({
  lessonId,
  locale,
  allowDownload,
}: {
  lessonId: string;
  locale: string;
  allowDownload: boolean;
}) {
  const { t } = useTranslation();
  const signed = useQuery({
    queryKey: ['lesson-pdf', lessonId, locale],
    queryFn: () =>
      api<{ url: string }>(`/v1/lessons/${lessonId}/pdf?locale=${encodeURIComponent(locale)}`),
    staleTime: 60_000, // signed URL lives 120 s
  });
  if (signed.isLoading) return <Spinner label={t('loading')} />;
  if (!signed.data) return <p className="text-danger">{t('error_generic')}</p>;
  return (
    <section className="mt-6" aria-label={t('lesson_material')}>
      <h2 className="hud-label mb-3 text-lime-brand">{t('lesson_material')}</h2>
      <Suspense fallback={<Spinner label={t('loading')} />}>
        <PdfViewer
          url={signed.data.url}
          allowDownload={allowDownload}
          onPageChange={(page) => void saveProgress(lessonId, false, page).catch(() => undefined)}
        />
      </Suspense>
    </section>
  );
}

export function LearnPage() {
  const { slug = '', lessonId } = useParams();
  const { t, i18n } = useTranslation();
  const { session, loading, emailVerified, setLocale } = useAuth();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { entries } = useLibrary();
  const [drawer, setDrawer] = useState(false);
  const [review, setReview] = useState(false);
  const [celebrate, setCelebrate] = useState<string | null>(null);

  // Drawer: Esc closes, page behind does not scroll.
  useEffect(() => {
    if (!drawer) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setDrawer(false);
    document.addEventListener('keydown', onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [drawer]);

  const access = useQuery({
    queryKey: ['my-access', session?.user.id],
    queryFn: fetchMyAccess,
    enabled: Boolean(session && emailVerified),
  });
  const tree = useQuery({
    queryKey: ['learn-tree', slug, session?.user.id],
    enabled: access.data === 'granted',
    queryFn: async () => {
      const base = await fetchCourseTree(slug);
      if (!base) return null;
      await startCourse(base.id); // idempotent; open access for verified accounts
      return fetchCourseTree(slug);
    },
  });
  const lessons = useMemo(() => (tree.data ? flatLessons(tree.data) : []), [tree.data]);
  const progress = useQuery({
    queryKey: ['progress', tree.data?.id, session?.user.id],
    queryFn: () =>
      fetchProgress(
        tree.data?.id ?? '',
        lessons.map((l) => l.id),
      ),
    enabled: Boolean(tree.data),
  });

  // Scheduled release (drip) and syllabus titles for lessons still locked.
  const release = useQuery({
    queryKey: ['course-release', tree.data?.id, session?.user.id],
    queryFn: () => fetchRelease(tree.data?.id ?? ''),
    enabled: Boolean(tree.data),
  });
  const titles = useQuery({
    queryKey: ['course-titles', tree.data?.id],
    queryFn: () => fetchLessonTitles(tree.data?.id ?? ''),
    enabled: Boolean(tree.data),
    staleTime: 5 * 60_000,
  });
  const currentModuleId = tree.data?.modules.find((m) =>
    m.lessons.some((l) => l.id === lessonId),
  )?.id;
  const currentRelease = currentModuleId ? release.data?.get(currentModuleId) : undefined;
  const currentLocked = currentRelease ? !currentRelease.released : false;
  const currentTr = useMemo(() => {
    const l = tree.data?.modules.flatMap((m) => m.lessons).find((x) => x.id === lessonId);
    return l ? pick(l.lesson_translations, i18n.language) : undefined;
  }, [tree.data, lessonId, i18n.language]);
  const content = useQuery({
    queryKey: ['lesson-content', lessonId, currentTr?.locale],
    queryFn: () => fetchLessonContent(lessonId ?? '', currentTr?.locale ?? 'pt-BR'),
    enabled: Boolean(lessonId && currentTr),
    staleTime: 5 * 60_000,
  });

  const quizLessons = useQuery({
    queryKey: ['quiz-lessons', tree.data?.id, session?.user.id],
    queryFn: () => fetchQuizLessons(tree.data?.id ?? ''),
    enabled: Boolean(tree.data),
  });

  const save = useMutation({
    mutationFn: ({ id, completed }: { id: string; completed: boolean }) =>
      saveProgress(id, completed),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['progress'] });
      void qc.invalidateQueries({ queryKey: ['my-library'] });
      // XP e conquistas mudam ao concluir aula (dispara o popup de conquista).
      void qc.invalidateQueries({ queryKey: ['gamification'] });
    },
  });

  // Same cache key as <QuizPanel>: a lesson with a quiz is completed by passing it (server-enforced).
  const quizQ = useQuery({
    queryKey: ['quiz', lessonId, i18n.language],
    queryFn: () => fetchQuiz(lessonId ?? '', i18n.language),
    enabled: Boolean(lessonId && tree.data),
  });
  const hasQuiz = Boolean(quizQ.data);

  // Record "last lesson accessed" whenever a lesson is opened (resume across devices).
  const { mutate } = save;
  const releaseReady = release.isSuccess || release.isError;
  useEffect(() => {
    if (lessonId && tree.data && releaseReady && !currentLocked)
      mutate({ id: lessonId, completed: false });
  }, [lessonId, tree.data, releaseReady, currentLocked, mutate]);

  if (loading) return <Spinner label={t('loading')} />;
  if (!session) return <Navigate to={`/login?next=/learn/${slug}`} replace />;
  if (!emailVerified)
    return (
      <p
        role="alert"
        className="rounded-md border border-warning/40 bg-warning/10 px-3 py-2 text-sm"
      >
        {t('verify_email_needed')}
      </p>
    );
  if (access.isLoading) return <Spinner label={t('loading')} />;
  if (access.data === 'subscription_required') return <PassRequired />;
  if (access.data === 'waitlist') {
    return (
      <Card className="relative mx-auto max-w-lg overflow-hidden text-center">
        <MapScene map={mapForKey(slug ?? '')} strength={0.35} />
        <div className="relative">
          <HudLabel>GamePro Academy</HudLabel>
          <h1 className="mt-2 font-display text-xl font-bold uppercase tracking-tight text-lime-brand">
            {t('private_beta_title')}
          </h1>
          <p className="mt-2 text-muted-fg">{t('private_beta_body')}</p>
        </div>
      </Card>
    );
  }
  if (tree.isLoading || progress.isLoading) return <Spinner label={t('loading')} />;
  if (tree.isError) return <p className="text-danger">{t('error_generic')}</p>;
  if (!tree.data || lessons.length === 0) return <p className="text-muted-fg">{t('not_found')}</p>;

  const course = tree.data;
  const prog = progress.data ?? { lastLessonId: null, completed: new Set<string>() };

  if (!lessonId) {
    if (isCourseComplete(course, prog) && !review) {
      return (
        <Card className="relative mx-auto max-w-2xl overflow-hidden text-center">
          <MapScene map={mapForKey(course.slug ?? slug ?? '')} strength={0.4} />
          <div className="relative">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-xl border border-lime-brand/40 bg-lime-brand/10 shadow-[var(--shadow-glow)]">
              <Trophy className="h-8 w-8 text-lime-brand" />
            </div>
            <h1 className="mt-4 font-display text-2xl font-bold uppercase tracking-tight">
              {t('course_complete_title')}
            </h1>
            <p className="mt-2 text-muted-fg">{t('course_complete_body')}</p>
            {course.certificate_enabled ? (
              <div className="mt-6 text-left">
                <CertificateCard
                  courseId={course.id}
                  enabled
                  code={entries.get(course.id)?.certificate_code ?? null}
                  percent={100}
                />
              </div>
            ) : null}
            <Button className="mt-6" variant="outline" onClick={() => setReview(true)}>
              {t('review_lessons')}
            </Button>
          </div>
        </Card>
      );
    }
    const entry = review ? lessons[0]?.id : resolveEntryLesson(course, prog);
    return entry ? <Navigate to={`/learn/${slug}/${entry}`} replace /> : null;
  }

  const index = lessons.findIndex((l) => l.id === lessonId);
  const lesson = lessons[index];
  if (!lesson) return <Navigate to={`/learn/${slug}`} replace />;
  const prev = lessons[index - 1];
  const next = lessons[index + 1];
  const tr = pick(lesson.lesson_translations, i18n.language);
  const availableLocales = lesson.lesson_translations.map((l) => l.locale);
  const done = prog.completed.has(lesson.id);
  const required = lessons.filter((l) => l.required);
  const percent = required.length
    ? Math.round((100 * required.filter((l) => prog.completed.has(l.id)).length) / required.length)
    : 0;
  const doneCount = lessons.filter((l) => prog.completed.has(l.id)).length;
  const courseTitle =
    pick(course.course_translations, i18n.language)?.title ?? course.course_translations[0]?.title;

  const currentModule = course.modules.find((m) => m.lessons.some((l) => l.id === lesson.id));
  const moduleIndex = currentModule ? course.modules.indexOf(currentModule) : -1;
  const moduleTitle = currentModule
    ? pick(currentModule.module_translations, i18n.language)?.title
    : undefined;
  const titleOf = (id: string, rows: { locale: Locale; title: string }[]) =>
    pick(rows, i18n.language)?.title ?? pick(titles.data?.get(id) ?? [], i18n.language)?.title;
  const nextTitle = next ? titleOf(next.id, next.lesson_translations) : undefined;
  const prevTitle = prev ? titleOf(prev.id, prev.lesson_translations) : undefined;
  const lockedTitle = titleOf(lesson.id, lesson.lesson_translations);
  const unlockDate = currentRelease
    ? new Intl.DateTimeFormat(i18n.language, { dateStyle: 'long', timeStyle: 'short' }).format(
        new Date(currentRelease.unlock_at),
      )
    : '';
  const isLast = !next;

  const lessonIdNow = lesson.id;
  function completeAndAdvance() {
    save.mutate(
      { id: lessonIdNow, completed: true },
      {
        onSuccess: () => {
          setCelebrate(lessonIdNow);
          window.setTimeout(() => {
            setCelebrate(null);
            navigate(next ? `/learn/${slug}/${next.id}` : `/learn/${slug}`);
          }, 900);
        },
      },
    );
  }

  const sidebar = (
    <div className="flex h-full flex-col">
      <div className="border-b border-line/70 px-4 py-5">
        <Link
          to={`/courses/${slug}`}
          className="line-clamp-2 font-display text-sm font-bold uppercase tracking-tight text-white hover:text-lime-brand"
        >
          {courseTitle}
        </Link>
        <div className="mt-3 flex items-baseline justify-between font-mono text-[11px]">
          <span className="uppercase tracking-[0.12em] text-muted-fg">
            {t('lms.your_progress')}
          </span>
          <span className="tabular-nums text-white">
            {percent}% · {doneCount}/{lessons.length}
          </span>
        </div>
        <Meter percent={percent} label={t('progress_label', { percent })} className="mt-1.5" />
      </div>
      <nav
        aria-label={t('course_content')}
        data-scroll-box
        className="flex-1 overflow-y-auto overscroll-contain px-2 py-3"
      >
        <Curriculum
          course={course}
          completed={prog.completed}
          currentId={lesson.id}
          quizLessons={quizLessons.data}
          release={release.data}
          titles={titles.data}
          linkable
          variant="sidebar"
          onNavigate={() => setDrawer(false)}
        />
      </nav>
    </div>
  );

  return (
    <div className="-mx-4 -my-8 lg:grid lg:grid-cols-[300px_minmax(0,1fr)]">
      <aside
        className="relative hidden border-r border-line/70 bg-graphite/40 before:pointer-events-none before:absolute before:inset-y-0 before:right-full before:w-[50vw] before:bg-graphite/40 lg:sticky lg:top-[var(--header-h,65px)] lg:block lg:h-[calc(100dvh-var(--header-h,65px))]"
        data-player-sidebar
      >
        {sidebar}
      </aside>

      <div className="min-w-0 px-4 py-5 sm:px-6 lg:px-8 lg:py-7">
        <div className="mx-auto max-w-[1120px]">
          {/* Lesson header + breadcrumbs */}
          <div className="mb-4 flex items-start justify-between gap-3">
            <nav aria-label={t('lms.breadcrumbs')} className="min-w-0">
              <ol className="flex flex-wrap items-center gap-1 text-xs text-muted-fg">
                <li>
                  <Link to="/my-courses" className="hover:text-lime-brand">
                    {t('lms.nav_my_courses')}
                  </Link>
                </li>
                <li aria-hidden="true">/</li>
                <li className="min-w-0">
                  <Link to={`/courses/${slug}`} className="line-clamp-1 hover:text-lime-brand">
                    {courseTitle}
                  </Link>
                </li>
                {moduleTitle ? (
                  <>
                    <li aria-hidden="true">/</li>
                    <li className="line-clamp-1 text-white/70">
                      {t('lms.module_n', { n: moduleIndex + 1 })} · {moduleTitle}
                    </li>
                  </>
                ) : null}
              </ol>
              <p className="mt-2 font-mono text-[11px] uppercase tracking-[0.14em] text-lime-brand">
                {t('lms.lesson_of', { current: index + 1, total: lessons.length })} · {percent}%
              </p>
            </nav>
            <Button
              variant="outline"
              className="shrink-0 lg:hidden"
              onClick={() => setDrawer(true)}
              aria-haspopup="dialog"
              aria-label={t('open_modules')}
              data-open-curriculum
            >
              <ListVideo className="h-4 w-4" />{' '}
              <span className="hidden min-[400px]:inline">{t('open_modules')}</span>
            </Button>
          </div>

          {currentLocked ? (
            <Card className="relative overflow-hidden text-center" data-lesson-locked>
              <MapScene map={mapForKey(course.slug ?? slug ?? '')} strength={0.3} />
              <div className="relative py-6">
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-xl border border-side-t/40 bg-side-t/10">
                  <Lock className="h-7 w-7 text-side-t" />
                </div>
                {lockedTitle ? (
                  <p className="mt-4 font-mono text-[11px] uppercase tracking-[0.14em] text-muted-fg">
                    {lockedTitle}
                  </p>
                ) : null}
                <h1 className="mt-2 font-display text-xl font-bold uppercase tracking-tight">
                  {t('lms.locked_title')}
                </h1>
                <p className="mx-auto mt-2 max-w-md text-muted-fg">
                  {t('lms.locked_body', { date: unlockDate })}
                </p>
              </div>
            </Card>
          ) : !tr ? (
            <Card className="text-center">
              <h1 className="font-display text-xl font-bold uppercase tracking-tight">
                {t('unavailable_title')}
              </h1>
              <p className="mx-auto mt-2 max-w-md text-muted-fg">{t('unavailable_body')}</p>
              {availableLocales.length > 0 && (
                <div className="mt-5 flex flex-wrap justify-center gap-2">
                  {availableLocales.map((l: Locale) => (
                    <Button key={l} variant="outline" onClick={() => void setLocale(l)}>
                      <Flag locale={l} /> {LOCALE_LABEL[l]}
                    </Button>
                  ))}
                </div>
              )}
            </Card>
          ) : (
            <article key={lesson.id} className="vgl-rise">
              {tr.video_provider && tr.video_id ? (
                <VideoPlayer
                  provider={tr.video_provider}
                  videoId={tr.video_id}
                  title={tr.title}
                  lang={i18n.language}
                />
              ) : null}

              <div className="mt-5 flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    {done ? <Badge tone="lime">{t('completed_badge')}</Badge> : null}
                    {!lesson.required ? <Badge>{t('optional_badge')}</Badge> : null}
                    {hasQuiz ? <Badge tone="context">{t('lms.lesson_quiz')}</Badge> : null}
                  </div>
                  <h1 className="mt-2 font-display text-2xl font-bold uppercase leading-tight tracking-tight sm:text-3xl">
                    {tr.title}
                  </h1>
                </div>
              </div>
              {tr.description ? (
                <p className="mt-3 max-w-3xl whitespace-pre-line leading-relaxed text-white/75">
                  {tr.description}
                </p>
              ) : null}

              <div className="mt-6 space-y-6">
                {content.data ? (
                  <LessonBlocks content={content.data} lessonId={lesson.id} locale={tr.locale} />
                ) : null}
                <LessonDownloads lessonId={lesson.id} locale={tr.locale} />
                {tr.pdf_path ? (
                  <LessonPdf
                    lessonId={lesson.id}
                    locale={tr.locale}
                    allowDownload={lesson.allow_pdf_download}
                  />
                ) : null}
                {tr.body_md ? (
                  <section className="rounded-xl border border-line/70 bg-graphite/60 p-5">
                    <h2 className="hud-label mb-3 text-lime-brand">{t('complementary_text')}</h2>
                    <div className="max-w-3xl whitespace-pre-line leading-relaxed text-white/85">
                      {tr.body_md}
                    </div>
                  </section>
                ) : null}
                <QuizPanel
                  lessonId={lesson.id}
                  onPassed={() => {
                    void qc.invalidateQueries({ queryKey: ['progress'] });
                    void qc.invalidateQueries({ queryKey: ['my-library'] });
                  }}
                />
              </div>
            </article>
          )}

          {/* Lesson navigation */}
          <div
            className="mt-8 grid gap-3 border-t border-line/70 pt-5 sm:grid-cols-[auto_1fr_auto] sm:items-center"
            data-lesson-nav
          >
            <Button
              variant="outline"
              disabled={!prev}
              className="min-h-11 justify-start"
              onClick={() => prev && navigate(`/learn/${slug}/${prev.id}`)}
              data-prev-lesson
            >
              <ChevronLeft className="h-4 w-4 shrink-0" />
              <span className="flex min-w-0 flex-col items-start text-left">
                <span>{t('prev_lesson')}</span>
                {prevTitle ? (
                  <span className="max-w-[16rem] truncate text-[11px] font-normal text-muted-fg">
                    {prevTitle}
                  </span>
                ) : null}
              </span>
            </Button>
            <div className="flex justify-center">
              {hasQuiz && !done ? (
                <span className="text-center text-sm text-muted-fg">{t('quiz_required_note')}</span>
              ) : (
                <Button
                  variant={done ? 'outline' : 'primary'}
                  disabled={done || currentLocked || save.isPending || celebrate === lesson.id}
                  className="min-h-11 w-full sm:w-auto"
                  onClick={completeAndAdvance}
                  data-mark-complete
                >
                  <CheckCircle2 className="h-4 w-4" />{' '}
                  {done
                    ? t('completed_badge')
                    : isLast
                      ? t('lms.finish_course')
                      : t('mark_complete')}
                </Button>
              )}
            </div>
            <Button
              variant="outline"
              className="min-h-11 justify-between sm:justify-center"
              onClick={() => navigate(next ? `/learn/${slug}/${next.id}` : `/learn/${slug}`)}
            >
              <span className="flex min-w-0 flex-col items-start text-left sm:items-end sm:text-right">
                <span>{next ? t('next_lesson') : t('lms.next_activity')}</span>
                {nextTitle ? (
                  <span className="max-w-[16rem] truncate text-[11px] font-normal text-muted-fg">
                    {nextTitle}
                  </span>
                ) : null}
              </span>
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
          {save.isError ? <p className="mt-3 text-sm text-danger">{t('error_generic')}</p> : null}
        </div>
      </div>

      {celebrate === lesson.id ? (
        <div
          role="status"
          className="pointer-events-none fixed inset-x-0 bottom-6 z-50 flex justify-center px-4"
        >
          <div className="lms-pop inline-flex items-center gap-2 rounded-full border border-lime-brand bg-ink/95 px-5 py-3 text-sm font-semibold text-lime-brand shadow-glow">
            <CheckCircle2 className="h-5 w-5" aria-hidden="true" /> {t('lms.marked_complete')}
          </div>
        </div>
      ) : null}

      {drawer ? (
        <div
          className="fixed inset-0 z-40 lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label={t('course_content')}
        >
          <button
            type="button"
            aria-label={t('close')}
            className="absolute inset-0 bg-black/70"
            onClick={() => setDrawer(false)}
          />
          <div className="lms-drawer absolute inset-y-0 left-0 flex w-[88%] max-w-sm flex-col border-r border-line bg-graphite shadow-2xl">
            <div className="flex items-center justify-between border-b border-line/70 px-4 py-2">
              <p className="hud-label text-white">{t('course_content')}</p>
              <Button
                variant="ghost"
                aria-label={t('close')}
                onClick={() => setDrawer(false)}
                autoFocus
              >
                <X className="h-5 w-5" />
              </Button>
            </div>
            <div className="min-h-0 flex-1">{sidebar}</div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
