import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { ArrowRight } from 'lucide-react';
import type { CourseSummary } from '../../lib/catalog';
import { categoryName, courseCategoryIds, fetchCategories, type Category } from '../../lib/library';
import { useLibrary } from '../../lib/useLibrary';
import {
  CardSkeletons,
  CourseRail,
  LibraryCourseCard,
  RailItem,
  resumeHref,
} from '../lms/LibraryParts';
import { LoadError } from '../lms/LoadError';

export function useTracks() {
  return useQuery({ queryKey: ['categories'], queryFn: fetchCategories });
}

/** One learning track as a rail. Cards open the lesson to resume (or the first lesson). */
export function TrackRail({
  track,
  heading,
  courses,
}: {
  track: Category;
  heading?: string;
  courses: CourseSummary[];
}) {
  const { t, i18n } = useTranslation();
  const { entries, states, session } = useLibrary();
  const list = courses.filter((c) => courseCategoryIds(c).includes(track.id));
  if (list.length === 0) return null;
  return (
    <CourseRail
      railId={track.slug}
      title={heading || categoryName(track, i18n.language)}
      action={
        <Link
          to={`/courses?category=${track.id}`}
          className="inline-flex shrink-0 items-center gap-1 text-sm text-lime-brand hover:underline"
        >
          {t('lms.see_track')} <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      }
    >
      {list.map((c, i) => (
        <RailItem key={c.id}>
          <LibraryCourseCard
            course={c}
            entry={entries.get(c.id)}
            state={session ? states.get(c.id) : undefined}
            index={i}
            href={resumeHref(c, entries.get(c.id))}
          />
        </RailItem>
      ))}
    </CourseRail>
  );
}

/** Rails for one track (by slug) or for every track in admin order. */
export function TrackRails({ slug, heading }: { slug?: string; heading?: string }) {
  const tracks = useTracks();
  const { catalog } = useLibrary();
  const courses = catalog.data ?? [];
  const all = tracks.data ?? [];
  const selected = slug === undefined ? all : all.filter((t) => t.slug === slug);
  if (tracks.isLoading || catalog.isLoading) return <CardSkeletons count={5} />;
  if (tracks.isError || catalog.isError)
    return (
      <LoadError
        onRetry={() => {
          void tracks.refetch();
          void catalog.refetch();
        }}
      />
    );
  return (
    <div className="space-y-10" data-track-rails>
      {selected.map((t) => (
        <TrackRail key={t.id} track={t} heading={slug ? heading : undefined} courses={courses} />
      ))}
    </div>
  );
}
