-- Rich lesson content (blocks with private media) + scheduled module release ("drip"). Additive.
-- Owner request (2026-12-27): course "Mentalidade" releases module 1 at once, two modules after 7 days and
-- the rest after 12 days. Release is counted from the student's enrollment in the course (the moment the
-- course is first opened); staff always sees everything. One rule (lesson_released_for) is applied by every
-- gate: content RLS, downloads, quizzes, progress and the API that signs lesson media.

alter table public.modules
  add column if not exists release_after_days integer not null default 0
    check (release_after_days between 0 and 3650);

alter table public.lesson_translations
  add column if not exists content jsonb
    check (content is null or (jsonb_typeof(content) = 'object' and pg_column_size(content) < 524288));

-- Anchor of the schedule: enrollment date, or "now" while the student has not opened the course yet.
create or replace function public.course_release_anchor_for(p_uid uuid, p_course_id uuid)
returns timestamptz language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select e.enrolled_at from public.enrollments e where e.user_id = p_uid and e.course_id = p_course_id),
    now());
$$;
revoke execute on function public.course_release_anchor_for(uuid, uuid) from public, anon, authenticated;
grant execute on function public.course_release_anchor_for(uuid, uuid) to service_role;

create or replace function public.lesson_released_for(p_uid uuid, p_lesson_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select p_uid is not null and (
    public.user_has_any_role(p_uid, array['admin', 'editor', 'instructor'])
    or exists (
      select 1 from public.lessons l join public.modules m on m.id = l.module_id
       where l.id = p_lesson_id
         and (m.release_after_days = 0
              or now() >= public.course_release_anchor_for(p_uid, m.course_id)
                          + make_interval(days => m.release_after_days))));
$$;
revoke execute on function public.lesson_released_for(uuid, uuid) from public, anon, authenticated;
grant execute on function public.lesson_released_for(uuid, uuid) to service_role;

-- For RLS: only about the signed-in person.
create or replace function public.lesson_released(p_lesson_id uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select public.lesson_released_for((select auth.uid()), p_lesson_id);
$$;
revoke execute on function public.lesson_released(uuid) from public, anon;
grant execute on function public.lesson_released(uuid) to authenticated;

-- Content and downloads: the existing rule + the module must be released for this student.
alter policy lesson_translations_enrolled on public.lesson_translations using (
  status = 'published' and public.academy_access_ok() and public.lesson_released(lesson_id) and (
    public.academy_mode() = 'gamepro'
    or exists (select 1 from public.lessons l join public.modules m on m.id = l.module_id
                 join public.enrollments e on e.course_id = m.course_id
                where l.id = lesson_translations.lesson_id and l.status = 'published'
                  and e.user_id = (select auth.uid()) and e.status in ('active', 'completed'))));
alter policy lesson_attachments_enrolled on public.lesson_attachments using (
  public.academy_access_ok() and public.lesson_released(lesson_id) and exists (
    select 1 from public.lessons l join public.modules m on m.id = l.module_id
     where l.id = lesson_attachments.lesson_id and l.status = 'published'
       and (public.academy_mode() = 'gamepro'
            or exists (select 1 from public.enrollments e where e.course_id = m.course_id
                        and e.user_id = (select auth.uid()) and e.status in ('active', 'completed')))));

-- Quizzes (get_quiz / submit_quiz go through quiz_course).
create or replace function private.quiz_course(p_uid uuid, p_lesson_id uuid)
returns uuid language sql stable security definer set search_path = '' as $$
  select m.course_id
  from public.lessons l
  join public.modules m on m.id = l.module_id and m.status = 'published'
  join public.courses c on c.id = m.course_id and c.status = 'published'
  where l.id = p_lesson_id and l.status = 'published'
    and public.academy_access_ok_for(p_uid)
    and public.lesson_released_for(p_uid, p_lesson_id)
    and (public.academy_mode() = 'gamepro'
         or exists (select 1 from public.enrollments e where e.course_id = m.course_id and e.user_id = p_uid
                     and e.status in ('active', 'completed')));
$$;

-- Progress cannot be recorded on a lesson that is not released yet (whatever path writes it).
create or replace function private.require_lesson_released()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not public.lesson_released_for(new.user_id, new.lesson_id) then
    raise exception 'lesson not released yet' using errcode = '42501';
  end if;
  return new;
end $$;
drop trigger if exists lesson_progress_require_released on public.lesson_progress;
create trigger lesson_progress_require_released before insert or update on public.lesson_progress
  for each row execute function private.require_lesson_released();

-- Schedule shown to the student: unlock moment of each module of a published course.
create or replace function public.my_course_release(p_course_id uuid)
returns table (module_id uuid, release_after_days integer, unlock_at timestamptz, released boolean)
language sql stable security definer set search_path = '' as $$
  select m.id, m.release_after_days,
         public.course_release_anchor_for((select auth.uid()), m.course_id)
           + make_interval(days => m.release_after_days),
         m.release_after_days = 0
           or public.user_has_any_role((select auth.uid()), array['admin', 'editor', 'instructor'])
           or now() >= public.course_release_anchor_for((select auth.uid()), m.course_id)
                       + make_interval(days => m.release_after_days)
  from public.modules m join public.courses c on c.id = m.course_id
  where m.course_id = p_course_id and m.status = 'published' and c.status = 'published';
$$;
revoke execute on function public.my_course_release(uuid) from public, anon;
grant execute on function public.my_course_release(uuid) to authenticated;

-- Syllabus: titles of the published lessons (no content) so locked and signed-out views still name them.
create or replace function public.course_lesson_titles(p_course_id uuid)
returns table (lesson_id uuid, locale text, title text)
language sql stable security definer set search_path = '' as $$
  select lt.lesson_id, lt.locale::text, lt.title
  from public.lesson_translations lt
  join public.lessons l on l.id = lt.lesson_id and l.status = 'published'
  join public.modules m on m.id = l.module_id and m.status = 'published'
  join public.courses c on c.id = m.course_id and c.status = 'published'
  where m.course_id = p_course_id and lt.status = 'published';
$$;
revoke execute on function public.course_lesson_titles(uuid) from public;
grant execute on function public.course_lesson_titles(uuid) to anon, authenticated;

-- API (service role): the content document of a lesson translation, only when this student may see it.
create or replace function public.lesson_content_for(p_uid uuid, p_lesson_id uuid, p_locale text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select lt.content
  from public.lesson_translations lt
  join public.lessons l on l.id = lt.lesson_id and l.status = 'published'
  join public.modules m on m.id = l.module_id and m.status = 'published'
  join public.courses c on c.id = m.course_id and c.status = 'published'
  where lt.lesson_id = p_lesson_id and lt.locale::text = p_locale and lt.status = 'published'
    and public.academy_access_ok_for(p_uid)
    and public.lesson_released_for(p_uid, p_lesson_id)
    and (public.academy_mode() = 'gamepro'
         or public.user_has_any_role(p_uid, array['admin', 'editor', 'instructor'])
         or exists (select 1 from public.enrollments e where e.course_id = m.course_id and e.user_id = p_uid
                     and e.status in ('active', 'completed')));
$$;
revoke execute on function public.lesson_content_for(uuid, uuid, text) from public, anon, authenticated;
grant execute on function public.lesson_content_for(uuid, uuid, text) to service_role;

-- Staff preview of drafts: the content document regardless of publication (API checks the role).
create or replace function public.lesson_content_staff(p_lesson_id uuid, p_locale text)
returns jsonb language sql stable security definer set search_path = '' as $$
  select lt.content from public.lesson_translations lt
  where lt.lesson_id = p_lesson_id and lt.locale::text = p_locale;
$$;
revoke execute on function public.lesson_content_staff(uuid, text) from public, anon, authenticated;
grant execute on function public.lesson_content_staff(uuid, text) to service_role;

-- One-time media ingest tokens (sha-256 only; created by an operator, short expiry, never in code).
create table if not exists public.media_ingest_tokens (
  token_sha256 text primary key check (token_sha256 ~ '^[0-9a-f]{64}$'),
  label text not null check (char_length(label) between 1 and 120),
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);
alter table public.media_ingest_tokens enable row level security;
revoke all on public.media_ingest_tokens from anon, authenticated;
