-- =====================================================================================
-- GamePro Academy 3.0 — student library read models (additive, no RLS change).
--
-- my_library(): one row per course the caller is enrolled in, with progress counts, the lesson
--   to resume ("next lesson", computed server-side from real progress), completion date and the
--   caller's latest valid certificate. SECURITY INVOKER: every table read is filtered by the
--   caller's own RLS policies (enrollments/lesson_progress/certificates: own rows only).
--
-- course_quiz_lessons(course): which lessons of a course carry a quiz, so the curriculum can show a
--   quiz marker. SECURITY DEFINER because students cannot read public.quizzes; it requires an
--   active enrollment and returns lesson ids only (never questions, options or answers).
-- =====================================================================================

create or replace function public.my_library()
returns table (
  course_id uuid,
  enrolled_at timestamptz,
  last_lesson_id uuid,
  last_accessed_at timestamptz,
  total_lessons integer,
  completed_lessons integer,
  required_lessons integer,
  completed_required integer,
  percent integer,
  next_lesson_id uuid,
  completed_at timestamptz,
  certificate_code text
)
language sql stable security invoker set search_path = ''
as $$
  with mine as (
    select e.course_id, e.enrolled_at, e.last_lesson_id, e.last_accessed_at
    from public.enrollments e
    where e.user_id = (select auth.uid()) and e.status in ('active', 'completed')
  ),
  ordered as (
    select m.course_id, l.id as lesson_id, l.required,
           row_number() over (partition by m.course_id order by m.position, l.position) as ord,
           lp.completed_at
    from mine
    join public.modules m on m.course_id = mine.course_id and m.status = 'published'
    join public.lessons l on l.module_id = m.id and l.status = 'published'
    left join public.lesson_progress lp
      on lp.lesson_id = l.id and lp.user_id = (select auth.uid())
  ),
  agg as (
    select o.course_id,
           count(*)::int as total_lessons,
           count(o.completed_at)::int as completed_lessons,
           count(*) filter (where o.required)::int as required_lessons,
           count(o.completed_at) filter (where o.required)::int as completed_required,
           max(o.completed_at) filter (where o.required) as last_required_done
    from ordered o group by o.course_id
  )
  select mine.course_id, mine.enrolled_at, mine.last_lesson_id, mine.last_accessed_at,
         coalesce(agg.total_lessons, 0), coalesce(agg.completed_lessons, 0),
         coalesce(agg.required_lessons, 0), coalesce(agg.completed_required, 0),
         case when coalesce(agg.required_lessons, 0) = 0 then 0
              else round(100.0 * agg.completed_required / agg.required_lessons)::int end,
         -- Resume rule: the last opened lesson while unfinished; otherwise the first unfinished
         -- lesson after it; otherwise the first unfinished lesson; otherwise the last opened one.
         coalesce(
           (select o.lesson_id from ordered o
             where o.course_id = mine.course_id and o.lesson_id = mine.last_lesson_id
               and o.completed_at is null),
           (select o.lesson_id from ordered o
             where o.course_id = mine.course_id and o.completed_at is null
               and o.ord > coalesce((select o2.ord from ordered o2
                                      where o2.course_id = mine.course_id
                                        and o2.lesson_id = mine.last_lesson_id), 0)
             order by o.ord limit 1),
           (select o.lesson_id from ordered o
             where o.course_id = mine.course_id and o.completed_at is null
             order by o.ord limit 1),
           (select o.lesson_id from ordered o
             where o.course_id = mine.course_id and o.lesson_id = mine.last_lesson_id),
           (select o.lesson_id from ordered o
             where o.course_id = mine.course_id order by o.ord limit 1)
         ),
         case when coalesce(agg.required_lessons, 0) > 0
                   and agg.completed_required = agg.required_lessons
              then agg.last_required_done end,
         (select c.verification_code from public.certificates c
           where c.user_id = (select auth.uid()) and c.course_id = mine.course_id
             and c.revoked_at is null
           order by c.issued_at desc limit 1)
  from mine
  join public.courses co on co.id = mine.course_id and co.status = 'published'
  left join agg on agg.course_id = mine.course_id
  order by mine.last_accessed_at desc nulls last, mine.enrolled_at desc;
$$;
revoke execute on function public.my_library() from public, anon;
grant execute on function public.my_library() to authenticated;

create or replace function public.course_quiz_lessons(p_course_id uuid)
returns table (lesson_id uuid)
language sql stable security definer set search_path = ''
as $$
  select q.lesson_id
  from public.quizzes q
  join public.lessons l on l.id = q.lesson_id and l.status = 'published'
  join public.modules m on m.id = l.module_id and m.status = 'published'
  join public.courses c on c.id = m.course_id and c.status = 'published'
  join public.enrollments e on e.course_id = m.course_id
  where m.course_id = p_course_id
    and e.user_id = (select auth.uid())
    and e.status in ('active', 'completed');
$$;
revoke execute on function public.course_quiz_lessons(uuid) from public, anon;
grant execute on function public.course_quiz_lessons(uuid) to authenticated;
