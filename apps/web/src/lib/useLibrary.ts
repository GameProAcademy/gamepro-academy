import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useAuth } from './auth';
import { fetchCatalog } from './catalog';
import { courseState, fetchLessonTitles, fetchMyLibrary, type CourseState } from './library';

/** Catalogue + the signed-in student's library rows, cached once and shared by every screen. */
export function useLibrary() {
  const { session } = useAuth();
  const catalog = useQuery({ queryKey: ['catalog'], queryFn: fetchCatalog });
  const library = useQuery({
    queryKey: ['my-library', session?.user.id],
    queryFn: fetchMyLibrary,
    enabled: Boolean(session),
  });
  const entries = useMemo(
    () => new Map((library.data ?? []).map((e) => [e.course_id, e])),
    [library.data],
  );
  const states = useMemo(() => {
    const m = new Map<string, CourseState>();
    for (const c of catalog.data ?? []) m.set(c.id, courseState(entries.get(c.id)));
    return m;
  }, [catalog.data, entries]);
  return { session, catalog, library, entries, states };
}

export function useLessonTitles(ids: string[]) {
  const { i18n } = useTranslation();
  const key = [...ids].sort().join(',');
  return useQuery({
    queryKey: ['lesson-titles', key, i18n.language],
    queryFn: () => fetchLessonTitles(ids, i18n.language),
    enabled: ids.length > 0,
    staleTime: 5 * 60_000,
  });
}
