import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { CourseCard } from '../components/CourseCard';
import { Spinner } from '../components/ui';
import { useAuth } from '../lib/auth';
import { fetchCatalog, fetchMyEnrollments } from '../lib/catalog';

export function HomePage() {
  const { t } = useTranslation();
  const { session } = useAuth();
  const catalog = useQuery({ queryKey: ['catalog'], queryFn: fetchCatalog });
  const mine = useQuery({
    queryKey: ['my-enrollments', session?.user.id],
    queryFn: fetchMyEnrollments,
    enabled: Boolean(session),
  });

  const courses = catalog.data ?? [];
  const byId = new Map(courses.map((c) => [c.id, c]));
  const myCourses = (mine.data ?? []).filter((e) => byId.has(e.course_id));
  const inProgress = myCourses.filter((e) => e.percent < 100);
  const done = myCourses.filter((e) => e.percent >= 100 && e.required_lessons > 0);
  const featured = courses.filter((c) => c.featured);

  return (
    <div className="space-y-14">
      {!session && (
        <section className="relative overflow-hidden rounded-3xl border border-white/5 bg-gradient-to-br from-graphite via-ink to-ink p-8 sm:p-14">
          <div className="pointer-events-none absolute -top-24 -right-24 h-72 w-72 rounded-full bg-lime-brand/10 blur-3xl" />
          <h1 className="max-w-2xl text-3xl font-bold leading-tight sm:text-5xl">
            {t('hero_title')}
          </h1>
          <p className="mt-4 max-w-xl text-lg text-white/70">{t('hero_subtitle')}</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link
              to="/signup"
              className="inline-flex min-h-11 items-center rounded-lg bg-lime-brand px-5 font-semibold text-ink hover:brightness-110"
            >
              {t('nav_signup')}
            </Link>
            <Link
              to="/courses"
              className="inline-flex min-h-11 items-center rounded-lg border border-lime-brand px-5 font-semibold text-lime-brand hover:bg-lime-brand hover:text-ink"
            >
              {t('cta_browse')}
            </Link>
          </div>
        </section>
      )}

      {catalog.isLoading && <Spinner label={t('loading')} />}
      {catalog.isError && <p className="text-red-300">{t('error_generic')}</p>}

      {inProgress.length > 0 && (
        <Section title={t('continue_learning')}>
          {inProgress.map((e) => {
            const c = byId.get(e.course_id);
            return c ? <CourseCard key={c.id} course={c} percent={e.percent} /> : null;
          })}
        </Section>
      )}

      {featured.length > 0 && (
        <Section title={t('featured')}>
          {featured.map((c) => (
            <CourseCard key={c.id} course={c} />
          ))}
        </Section>
      )}

      {done.length > 0 && (
        <Section title={t('completed')}>
          {done.map((e) => {
            const c = byId.get(e.course_id);
            return c ? <CourseCard key={c.id} course={c} percent={100} /> : null;
          })}
        </Section>
      )}

      {catalog.isSuccess && (
        <Section title={t('all_courses')}>
          {courses.length === 0 ? (
            <p className="text-white/60">{t('empty_courses')}</p>
          ) : (
            courses.map((c) => <CourseCard key={c.id} course={c} />)
          )}
        </Section>
      )}
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section aria-label={title}>
      <h2 className="mb-5 text-xl font-semibold">{title}</h2>
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">{children}</div>
    </section>
  );
}
