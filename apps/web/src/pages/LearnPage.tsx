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
import { Flag, LOCALE_LABEL } from '../components/LanguageSelector';
import { Button, Card, ProgressBar, Spinner, cx } from '../components/ui';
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
        <p className="text-white/60">{t('cert_code')}</p>
        <p className="font-mono text-lg text-lime-brand">{issue.data}</p>
        <Link to={`/verify/${issue.data}`} className="mt-2 inline-block text-lime-brand underline">
          {t('cert_verify_link')}
        </Link>
      </div>
    );
  }
  return (
    <>
      <Button className="mt-6" disabled={issue.isPending} onClick={() => issue.mutate()}>
        {t('cert_issue')}
      </Button>
      {issue.isError && <p className="mt-2 text-sm text-red-300">{t('error_generic')}</p>}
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
  if (!signed.data) return <p className="text-red-300">{t('error_generic')}</p>;
  return (
    <section className="mt-6" aria-label={t('lesson_material')}>
      <h2 className="mb-2 text-sm font-semibold text-white/60">{t('lesson_material')}</h2>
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

  // Record "last lesson accessed" whenever a lesson is opened (resume across devices).
  const { mutate } = save;
  useEffect(() => {
    if (lessonId && tree.data) mutate({ id: lessonId, completed: false });
  }, [lessonId, tree.data, mutate]);

  if (loading) return <Spinner label={t('loading')} />;
  if (!session) return <Navigate to={`/login?next=/learn/${slug}`} replace />;
  if (!emailVerified) return <p className="text-amber-300">{t('verify_email_needed')}</p>;
  if (access.isLoading) return <Spinner label={t('loading')} />;
  if (access.data === 'waitlist') {
    return (
      <Card className="mx-auto max-w-lg text-center">
        <h1 className="text-xl font-semibold text-lime-brand">{t('private_beta_title')}</h1>
        <p className="mt-2 text-white/70">{t('private_beta_body')}</p>
      </Card>
    );
  }
  if (tree.isLoading || progress.isLoading) return <Spinner label={t('loading')} />;
  if (tree.isError) return <p className="text-red-300">{t('error_generic')}</p>;
  if (!tree.data || lessons.length === 0) return <p className="text-white/60">{t('not_found')}</p>;

  const course = tree.data;
  const prog = progress.data ?? { lastLessonId: null, completed: new Set<string>() };

  if (!lessonId) {
    if (isCourseComplete(course, prog) && !review) {
      return (
        <Card className="mx-auto max-w-lg text-center">
          <Trophy className="mx-auto h-12 w-12 text-lime-brand" />
          <h1 className="mt-4 text-2xl font-bold">{t('course_complete_title')}</h1>
          <p className="mt-2 text-white/70">{t('course_complete_body')}</p>
          {course.certificate_enabled && <CertificateBlock courseId={course.id} />}
          <Button className="mt-6" variant="outline" onClick={() => setReview(true)}>
            {t('review_lessons')}
          </Button>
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
          <p className="mb-1 text-xs font-semibold tracking-wide text-white/50 uppercase">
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
                      'flex min-h-10 items-center gap-2 rounded-lg px-2 text-sm',
                      active
                        ? 'bg-lime-brand/10 text-lime-brand'
                        : 'text-white/75 hover:bg-white/5',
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
        <div className="mb-4 flex items-center justify-between gap-3">
          <Link
            to={`/courses/${slug}`}
            className="line-clamp-1 text-sm text-white/60 hover:text-lime-brand"
          >
            ← {courseTitle}
          </Link>
          <Button variant="outline" className="lg:hidden" onClick={() => setDrawer(true)}>
            <ListVideo className="h-4 w-4" /> {t('open_modules')}
          </Button>
        </div>

        {!tr ? (
          <Card className="text-center">
            <h1 className="text-xl font-semibold">{t('unavailable_title')}</h1>
            <p className="mx-auto mt-2 max-w-md text-white/70">{t('unavailable_body')}</p>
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
            <h1 className="mt-5 text-2xl font-bold">{tr.title}</h1>
            {tr.description && (
              <p className="mt-2 whitespace-pre-line text-white/70">{tr.description}</p>
            )}
            {tr.pdf_path && (
              <LessonPdf
                lessonId={lesson.id}
                locale={tr.locale}
                allowDownload={lesson.allow_pdf_download}
              />
            )}
            {tr.body_md && (
              <section className="mt-6 rounded-xl border border-white/5 bg-graphite/60 p-5">
                <h2 className="mb-2 text-sm font-semibold text-white/60">
                  {t('complementary_text')}
                </h2>
                <div className="whitespace-pre-line leading-relaxed text-white/85">
                  {tr.body_md}
                </div>
              </section>
            )}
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
            <CheckCircle2 className="h-4 w-4" /> {done ? t('completed_badge') : t('mark_complete')}
          </Button>
          <Button
            variant="outline"
            className="ml-auto"
            onClick={() => navigate(next ? `/learn/${slug}/${next.id}` : `/learn/${slug}`)}
          >
            {t('next_lesson')} <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
        {save.isError && <p className="mt-3 text-sm text-red-300">{t('error_generic')}</p>}
      </div>

      <aside className="hidden lg:block">
        <Card className="max-h-[calc(100dvh-8rem)] overflow-y-auto lg:sticky lg:top-24">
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
          <div className="absolute inset-y-0 right-0 w-[85%] max-w-sm overflow-y-auto bg-graphite p-5">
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
