import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ListVideo,
  PlayCircle,
  Trophy,
  X,
} from 'lucide-react';
import type { Locale } from '@gamepro/shared';
import { VideoPlayer } from '../components/player/VideoPlayer';
import { CertificateDownload } from '../components/cert/CertificateDownload';
import { QuizPanel } from '../components/quiz/QuizPanel';
import { fetchQuiz } from '../lib/quiz';
import { Flag, LOCALE_LABEL } from '../components/LanguageSelector';
import { Badge, Button, Card, ProgressBar, Spinner, cx } from '../components/ui';
import { HudLabel } from '../components/vgl/TacticalBackdrop';
import { MapScene } from '../components/vgl/MapScene';
import { HUD, mapForKey } from '../lib/cs2/assets';
import { api } from '../lib/api';
import { useAuth } from '../lib/auth';
import {
  fetchCourseTree,
  fetchProgress,
  flatLessons,
  isCourseComplete,
  fetchMyAccess,
  issueCertificate,
  pick,
  resolveEntryLesson,
  saveProgress,
  startCourse,
} from '../lib/catalog';

const PdfViewer = lazy(() =>
  import('../components/pdf/PdfViewer').then((m) => ({ default: m.PdfViewer })),
);

function CertificateBlock({ courseId }: { courseId: string }) {
  const { t, i18n } = useTranslation();
  const issue = useMutation({ mutationFn: () => issueCertificate(courseId, i18n.language) });
  if (issue.data) {
    return (
      <div className="mt-6 rounded-xl border border-lime-brand/30 p-4 text-left text-sm">
        <p className="text-muted-fg">{t('cert_code')}</p>
        <p className="font-mono text-lg text-lime-brand">{issue.data}</p>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <CertificateDownload code={issue.data} />
          <Link to={`/verify/${issue.data}`} className="text-sm text-lime-brand underline">
            {t('cert_verify_link')}
          </Link>
        </div>
      </div>
    );
  }
  return (
    <>
      <Button className="mt-6" disabled={issue.isPending} onClick={() => issue.mutate()}>
        {t('cert_issue')}
      </Button>
      {issue.isError && <p className="mt-2 text-sm text-danger">{t('error_generic')}</p>}
    </>
  );
}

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
  const [drawer, setDrawer] = useState(false);
  const [review, setReview] = useState(false);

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

  const save = useMutation({
    mutationFn: ({ id, completed }: { id: string; completed: boolean }) =>
      saveProgress(id, completed),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['progress'] });
      void qc.invalidateQueries({ queryKey: ['my-enrollments'] });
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
  useEffect(() => {
    if (lessonId && tree.data) mutate({ id: lessonId, completed: false });
  }, [lessonId, tree.data, mutate]);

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
        <Card className="relative mx-auto max-w-lg overflow-hidden text-center">
          <MapScene map={mapForKey(course.slug ?? slug ?? '')} strength={0.4} />
          <div className="relative">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-xl border border-lime-brand/40 bg-lime-brand/10 shadow-[var(--shadow-glow)]">
              <Trophy className="h-8 w-8 text-lime-brand" />
            </div>
            <h1 className="mt-4 font-display text-2xl font-bold uppercase tracking-tight">
              {t('course_complete_title')}
            </h1>
            <p className="mt-2 text-muted-fg">{t('course_complete_body')}</p>
            {course.certificate_enabled && <CertificateBlock courseId={course.id} />}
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
  const courseTitle =
    pick(course.course_translations, i18n.language)?.title ?? course.course_translations[0]?.title;

  const sidebar = (
    <nav aria-label={t('course_content')} className="space-y-4">
      <ProgressBar percent={percent} label={t('progress_label', { percent })} />
      {course.modules.map((m) => (
        <div key={m.id}>
          <p className="hud-label mb-1.5 text-muted-fg">
            {pick(m.module_translations, i18n.language)?.title ?? '—'}
          </p>
          <ul>
            {m.lessons.map((l) => {
              const lt = pick(l.lesson_translations, i18n.language);
              const active = l.id === lesson.id;
              return (
                <li key={l.id}>
                  <Link
                    to={`/learn/${slug}/${l.id}`}
                    onClick={() => setDrawer(false)}
                    aria-current={active ? 'page' : undefined}
                    className={cx(
                      'flex min-h-10 items-center gap-2 rounded-md border px-2 text-sm transition-colors',
                      active
                        ? 'border-lime-brand/30 bg-lime-brand/10 text-lime-brand'
                        : 'border-transparent text-white/80 hover:bg-slate-panel',
                    )}
                  >
                    {prog.completed.has(l.id) ? (
                      <CheckCircle2
                        className="h-4 w-4 shrink-0 text-lime-brand"
                        aria-label={t('completed_badge')}
                      />
                    ) : (
                      <PlayCircle className="h-4 w-4 shrink-0 opacity-50" aria-hidden="true" />
                    )}
                    <span className="line-clamp-2">{lt?.title ?? '—'}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
      <div className="min-w-0">
        <div className="relative mb-4 flex items-center justify-between gap-3 overflow-hidden rounded-xl border border-line/70 px-4 py-3">
          <MapScene map={mapForKey(course.slug ?? slug ?? '')} strength={0.3} />
          <div className="relative min-w-0">
            <HudLabel>
              {t('lesson_counter', { current: index + 1, total: lessons.length })}
            </HudLabel>
            <Link
              to={`/courses/${slug}`}
              className="mt-1 line-clamp-1 font-display text-sm font-bold uppercase tracking-tight text-white hover:text-lime-brand"
            >
              ← {courseTitle}
            </Link>
          </div>
          <Button variant="outline" className="relative lg:hidden" onClick={() => setDrawer(true)}>
            <ListVideo className="h-4 w-4" /> {t('open_modules')}
          </Button>
        </div>

        {!tr ? (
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
          <article>
            {tr.video_provider && tr.video_id ? (
              <VideoPlayer
                provider={tr.video_provider}
                videoId={tr.video_id}
                title={tr.title}
                lang={i18n.language}
              />
            ) : null}
            <div className="mt-5 flex flex-wrap items-center gap-2">
              {done ? <Badge tone="lime">{t('completed_badge')}</Badge> : null}
              {!lesson.required ? <Badge>{t('optional_badge')}</Badge> : null}
            </div>
            <h1 className="mt-2 font-display text-2xl font-bold uppercase tracking-tight">
              {tr.title}
            </h1>
            {tr.description && (
              <p className="mt-2 whitespace-pre-line text-muted-fg">{tr.description}</p>
            )}
            {tr.pdf_path && (
              <LessonPdf
                lessonId={lesson.id}
                locale={tr.locale}
                allowDownload={lesson.allow_pdf_download}
              />
            )}
            {tr.body_md && (
              <section className="mt-6 rounded-xl border border-line/70 bg-graphite/60 p-5">
                <h2 className="hud-label mb-3 text-lime-brand">{t('complementary_text')}</h2>
                <div className="whitespace-pre-line leading-relaxed text-white/85">
                  {tr.body_md}
                </div>
              </section>
            )}
            <QuizPanel
              lessonId={lesson.id}
              onPassed={() => {
                void qc.invalidateQueries({ queryKey: ['progress'] });
                void qc.invalidateQueries({ queryKey: ['my-enrollments'] });
              }}
            />
          </article>
        )}

        <div className="mt-6 flex flex-wrap items-center gap-3">
          <Button
            variant="outline"
            disabled={!prev}
            onClick={() => prev && navigate(`/learn/${slug}/${prev.id}`)}
          >
            <ChevronLeft className="h-4 w-4" /> {t('prev_lesson')}
          </Button>
          {hasQuiz && !done ? (
            <span className="text-sm text-muted-fg">{t('quiz_required_note')}</span>
          ) : (
            <Button
              variant={done ? 'outline' : 'primary'}
              disabled={done || save.isPending}
              onClick={() =>
                save.mutate(
                  { id: lesson.id, completed: true },
                  { onSuccess: () => next && navigate(`/learn/${slug}/${next.id}`) },
                )
              }
            >
              <CheckCircle2 className="h-4 w-4" />{' '}
              {done ? t('completed_badge') : t('mark_complete')}
            </Button>
          )}
          <Button
            variant="outline"
            className="ml-auto"
            onClick={() => navigate(next ? `/learn/${slug}/${next.id}` : `/learn/${slug}`)}
          >
            {t('next_lesson')} <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
        {save.isError && <p className="mt-3 text-sm text-danger">{t('error_generic')}</p>}
      </div>

      <aside className="hidden lg:block">
        <Card className="max-h-[calc(100dvh-8rem)] overflow-y-auto lg:sticky lg:top-24">
          <div className="mb-4 flex items-center gap-2">
            <img src={HUD.timer} alt="" aria-hidden className="h-4 w-4 opacity-70 invert" />
            <p className="hud-label text-white">{t('course_content')}</p>
          </div>
          {sidebar}
        </Card>
      </aside>

      {drawer && (
        <div
          className="fixed inset-0 z-40 lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label={t('course_content')}
        >
          <button
            type="button"
            aria-label={t('close')}
            className="absolute inset-0 bg-black/60"
            onClick={() => setDrawer(false)}
          />
          <div className="absolute inset-y-0 right-0 w-[85%] max-w-sm overflow-y-auto border-l border-line bg-graphite p-5">
            <div className="mb-4 flex justify-end">
              <Button variant="ghost" aria-label={t('close')} onClick={() => setDrawer(false)}>
                <X className="h-5 w-5" />
              </Button>
            </div>
            {sidebar}
          </div>
        </div>
      )}
    </div>
  );
}
