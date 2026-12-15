import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { CheckCircle2, PlayCircle } from 'lucide-react';
import { Button, Card, Spinner } from '../components/ui';
import { Flag } from '../components/LanguageSelector';
import { useAuth } from '../lib/auth';
import { MapScene } from '../components/vgl/MapScene';
import { mapForKey } from '../lib/cs2/assets';
import {
  fetchCourseTree,
  fetchMyAccess,
  fetchProgress,
  flatLessons,
  pick,
  startCourse,
} from '../lib/catalog';

export function CoursePage() {
  const { slug = '' } = useParams();
  const { t, i18n } = useTranslation();
  const { session, emailVerified } = useAuth();
  const navigate = useNavigate();
  const tree = useQuery({
    queryKey: ['course', slug, session?.user.id],
    queryFn: () => fetchCourseTree(slug),
  });
  const lessonIds = tree.data ? flatLessons(tree.data).map((l) => l.id) : [];
  const progress = useQuery({
    queryKey: ['progress', tree.data?.id, session?.user.id],
    queryFn: () => fetchProgress(tree.data?.id ?? '', lessonIds),
    enabled: Boolean(session && tree.data),
  });
  const access = useQuery({
    queryKey: ['my-access', session?.user.id],
    queryFn: fetchMyAccess,
    enabled: Boolean(session && emailVerified),
  });
  const start = useMutation({
    mutationFn: async () => {
      if (tree.data) await startCourse(tree.data.id);
    },
    onSuccess: () => navigate(`/learn/${slug}`),
  });

  if (tree.isLoading) return <Spinner label={t('loading')} />;
  if (!tree.data) return <p className="text-white/60">{t('not_found')}</p>;

  const course = tree.data;
  const tr = pick(course.course_translations, i18n.language);
  const started = Boolean(progress.data?.lastLessonId);
  const total = lessonIds.length;

  return (
    <div className="grid gap-8 lg:grid-cols-[1fr_380px]">
      <div>
        <div className="relative -mx-4 mb-8 overflow-hidden px-4 py-12 sm:mx-0 sm:rounded-2xl sm:border sm:border-line sm:px-8">
          <MapScene map={mapForKey(course.slug)} strength={0.6} />
          <p className="hud-label relative text-lime-brand">
            {course.level ? t(`level_${course.level}`) : 'CS2'}
          </p>
        </div>
        <h1 className="text-3xl font-bold">{tr?.title ?? course.course_translations[0]?.title}</h1>
        {!tr && (
          <p className="mt-3 flex items-center gap-2 text-sm text-amber-300">
            {t('available_in')}:{' '}
            {course.course_translations.map((c) => (
              <Flag key={c.locale} locale={c.locale} />
            ))}
          </p>
        )}
        {tr?.description && (
          <p className="mt-4 whitespace-pre-line text-white/75">{tr.description}</p>
        )}
        <p className="mt-4 text-sm text-white/55">
          {t('modules_count', { count: course.modules.length })} ·{' '}
          {t('lessons_count', { count: total })}
          {course.level && ` · ${t(`level_${course.level}`)}`}
        </p>

        <h2 className="mt-10 mb-4 text-lg font-semibold">{t('course_content')}</h2>
        <ol className="space-y-3">
          {course.modules.map((m) => (
            <li key={m.id}>
              <Card className="p-0">
                <h3 className="border-b border-white/5 px-5 py-3 font-medium">
                  {pick(m.module_translations, i18n.language)?.title ?? '—'}
                </h3>
                <ul className="divide-y divide-white/5">
                  {m.lessons.map((l) => {
                    const lt = pick(l.lesson_translations, i18n.language);
                    const done = progress.data?.completed.has(l.id);
                    return (
                      <li
                        key={l.id}
                        className="flex items-center gap-3 px-5 py-2.5 text-sm text-white/75"
                      >
                        {done ? (
                          <CheckCircle2
                            className="h-4 w-4 shrink-0 text-lime-brand"
                            aria-label={t('completed_badge')}
                          />
                        ) : (
                          <PlayCircle
                            className="h-4 w-4 shrink-0 text-white/40"
                            aria-hidden="true"
                          />
                        )}
                        {lt?.title ?? '•••'}
                      </li>
                    );
                  })}
                </ul>
              </Card>
            </li>
          ))}
        </ol>
      </div>
      <aside className="lg:sticky lg:top-24 lg:self-start">
        <Card>
          {!session ? (
            <>
              <p className="mb-4 text-sm text-white/70">{t('sign_in_to_start')}</p>
              <Link
                to={`/login?next=/courses/${slug}`}
                className="flex min-h-11 items-center justify-center rounded-lg bg-lime-brand font-semibold text-ink"
              >
                {t('nav_login')}
              </Link>
            </>
          ) : !emailVerified ? (
            <p className="text-sm text-amber-300">{t('verify_email_needed')}</p>
          ) : access.data === 'waitlist' ? (
            <div role="status">
              <p className="font-semibold text-lime-brand">{t('private_beta_title')}</p>
              <p className="mt-2 text-sm text-white/70">{t('private_beta_body')}</p>
            </div>
          ) : (
            <Button
              className="w-full"
              disabled={start.isPending || total === 0}
              onClick={() => start.mutate()}
            >
              {started ? t('continue_course') : t('start_course')}
            </Button>
          )}
          {start.isError && <p className="mt-3 text-sm text-red-300">{t('error_generic')}</p>}
        </Card>
      </aside>
    </div>
  );
}
