import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import type { Locale } from '@gamepro/shared';
import { pick, type CourseSummary } from '../lib/catalog';
import { coverUrl } from '../lib/uploads';
import { mapArt, mapEmblem, mapForKey } from '../lib/cs2/assets';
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
      className="group vgl-lift surface-panel flex flex-col rounded-[var(--radius-card)] border border-line p-4 hover:border-lime-brand/50"
    >
      <div
        className={`mb-4 flex items-center justify-center overflow-hidden rounded-xl bg-gradient-to-br from-slate-panel to-ink ${
          course.cover_path ? 'aspect-[10/13]' : 'aspect-video'
        }`}
      >
        {coverUrl(course.cover_path) ? (
          <img
            src={coverUrl(course.cover_path) ?? ''}
            alt=""
            loading="lazy"
            decoding="async"
            className="h-full w-full object-cover"
          />
        ) : (
          <div className="relative h-full w-full">
            <img
              src={mapArt(mapForKey(course.slug))}
              alt=""
              loading="lazy"
              decoding="async"
              width={960}
              height={540}
              className="h-full w-full object-cover opacity-70 transition duration-300 group-hover:scale-[1.03] group-hover:opacity-90 motion-reduce:transform-none"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-graphite via-transparent to-transparent" />
            <img
              src={mapEmblem(mapForKey(course.slug))}
              alt=""
              width={40}
              height={40}
              loading="lazy"
              className="absolute bottom-2 left-2 h-9 w-9 drop-shadow"
            />
          </div>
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
