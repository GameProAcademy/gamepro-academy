import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import type { Locale } from '@gamepro/shared';
import { pick, type CourseSummary } from '../lib/catalog';
import { coverUrl } from '../lib/uploads';
import { Flag } from './LanguageSelector';
import { ProgressBar } from './ui';

export function CourseCard({ course, percent }: { course: CourseSummary; percent?: number }) {
  const { t, i18n } = useTranslation();
  const tr = pick(course.course_translations, i18n.language);
  const lessons = course.modules.reduce((n, m) => n + m.lessons.length, 0);
  const available = course.course_translations.map((c) => c.locale);
  const fallback = course.course_translations[0];

  return (
    <Link
      to={`/courses/${course.slug}`}
      className="group flex flex-col rounded-2xl border border-white/5 bg-graphite/80 p-5 transition hover:-translate-y-0.5 hover:border-lime-brand/40 hover:shadow-lg hover:shadow-lime-brand/5 motion-reduce:hover:translate-y-0"
    >
      <div className="mb-4 flex aspect-video items-center justify-center overflow-hidden rounded-xl bg-gradient-to-br from-slate-panel to-ink">
        {coverUrl(course.cover_path) ? (
          <img
            src={coverUrl(course.cover_path) ?? ''}
            alt=""
            loading="lazy"
            decoding="async"
            className="h-full w-full object-cover"
          />
        ) : (
          <img
            src="/gamepro-icon.png"
            alt=""
            className="h-14 w-14 opacity-80 transition group-hover:opacity-100"
          />
        )}
      </div>
      <h3 className="line-clamp-2 font-semibold leading-snug">{tr?.title ?? fallback?.title}</h3>
      {!tr && (
        <p className="mt-2 flex flex-wrap items-center gap-1.5 text-xs text-amber-300">
          {t('available_in')}:
          {available.map((l: Locale) => (
            <Flag key={l} locale={l} />
          ))}
        </p>
      )}
      <p className="mt-2 text-xs text-white/55">
        {t('modules_count', { count: course.modules.length })} ·{' '}
        {t('lessons_count', { count: lessons })}
        {course.level && ` · ${t(`level_${course.level}`)}`}
      </p>
      {percent !== undefined && (
        <div className="mt-4">
          <ProgressBar percent={percent} label={t('progress_label', { percent })} />
        </div>
      )}
    </Link>
  );
}
