-- GamePro paywall for the Academy (mission "Global Billing & Identity", owner decisions 2026-12-21). Additive.
-- New access_mode 'gamepro': whoever has the GamePro Pass (Core entitlement academy:all_access, active or in
-- grace) gets FULL Academy access, with no per-course enrollment step; no pass / canceled / unpaid = blocked.
-- Staff (admin, editor, instructor) always has access. Existing modes keep working exactly as before:
--   open    → everyone signed in (CURRENT production value: nothing changes until the owner switches)
--   private → allowlist + staff;   closed → staff only.
-- One rule, one function (academy_access_ok) used by every gate: content RLS, start_course, progress,
-- quizzes, certificates and the API (video/PDF). Enrollment rows are still created (automatically in
-- 'gamepro' mode) to keep progress, but they no longer grant access by themselves.

create or replace function public.academy_mode()
returns text language sql stable security definer set search_path = '' as $$
  select coalesce((select value #>> '{}' from public.app_settings where key = 'access_mode'), 'closed');
$$;
revoke execute on function public.academy_mode() from public, anon;
grant execute on function public.academy_mode() to authenticated, service_role;

create or replace function public.academy_access_ok_for(p_uid uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select p_uid is not null and (
    public.user_has_any_role(p_uid, array['admin', 'editor', 'instructor'])
    or case public.academy_mode()
         when 'open' then true
         when 'gamepro' then exists (
           select 1 from public.gamepro_entitlements g, jsonb_array_elements(g.entitlements) x
            where g.user_id = p_uid and x->>'app' = 'academy' and x->>'entitlement' = 'all_access'
              and x->>'status' in ('active', 'grace'))
         when 'private' then exists (
           select 1 from auth.users u join public.access_allowlist a on a.email = lower(u.email)
            where u.id = p_uid)
         else false
       end);
$$;
revoke execute on function public.academy_access_ok_for(uuid) from public, anon, authenticated;
grant execute on function public.academy_access_ok_for(uuid) to service_role;

-- For RLS and the UI: only about the signed-in person.
create or replace function public.academy_access_ok()
returns boolean language sql stable security definer set search_path = '' as $$
  select public.academy_access_ok_for((select auth.uid()));
$$;
revoke execute on function public.academy_access_ok() from public, anon;
grant execute on function public.academy_access_ok() to authenticated;


-- UI: granted / subscription_required (gamepro) / waitlist (private) / anonymous.
create or replace function public.my_access()
returns text language sql stable security definer set search_path = '' as $$
  select case
    when (select auth.uid()) is null then 'anonymous'
    when public.academy_access_ok() then 'granted'
    when public.academy_mode() = 'gamepro' then 'subscription_required'
    else 'waitlist'
  end;
$$;

create or replace function public.start_course(p_course_id uuid)
returns public.enrollments
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_email text;
  v_mode text := public.academy_mode();
  v_row public.enrollments;
begin
  if v_uid is null then raise exception 'not authenticated' using errcode = '42501'; end if;
  select lower(u.email) into v_email from auth.users u where u.id = v_uid and u.email_confirmed_at is not null;
  if v_email is null then raise exception 'email not verified' using errcode = '42501'; end if;
  if not public.academy_access_ok_for(v_uid) then
    if v_mode = 'gamepro' then raise exception 'subscription required' using errcode = '42501';
    elsif v_mode = 'private' then raise exception 'private beta' using errcode = '42501';
    else raise exception 'self enrollment disabled' using errcode = '42501';
    end if;
  end if;
  if not exists (select 1 from public.courses c where c.id = p_course_id and c.status = 'published') then
    raise exception 'course not available' using errcode = 'P0002';
  end if;
  insert into public.enrollments (user_id, course_id) values (v_uid, p_course_id)
    on conflict (user_id, course_id) do nothing;
  select * into v_row from public.enrollments where user_id = v_uid and course_id = p_course_id;
  if v_row.status = 'revoked' then raise exception 'enrollment revoked' using errcode = '42501'; end if;
  return v_row;
end;
$$;

-- In 'gamepro' mode a paying member is enrolled automatically on first use (progress needs the row).
create or replace function private.ensure_gamepro_enrollment(p_uid uuid, p_course_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if public.academy_mode() = 'gamepro' and public.academy_access_ok_for(p_uid)
     and exists (select 1 from public.courses c where c.id = p_course_id and c.status = 'published') then
    insert into public.enrollments (user_id, course_id) values (p_uid, p_course_id)
      on conflict (user_id, course_id) do nothing;
  end if;
end $$;
revoke execute on function private.ensure_gamepro_enrollment(uuid, uuid) from public, anon, authenticated;

-- Content: published + access rule + (enrolled, or 'gamepro' mode where the pass alone is enough).
alter policy lesson_translations_enrolled on public.lesson_translations using (
  status = 'published' and public.academy_access_ok() and (
    public.academy_mode() = 'gamepro'
    or exists (select 1 from public.lessons l join public.modules m on m.id = l.module_id
                 join public.enrollments e on e.course_id = m.course_id
                where l.id = lesson_translations.lesson_id and l.status = 'published'
                  and e.user_id = (select auth.uid()) and e.status in ('active', 'completed'))));
alter policy lesson_attachments_enrolled on public.lesson_attachments using (
  public.academy_access_ok() and exists (
    select 1 from public.lessons l join public.modules m on m.id = l.module_id
     where l.id = lesson_attachments.lesson_id and l.status = 'published'
       and (public.academy_mode() = 'gamepro'
            or exists (select 1 from public.enrollments e where e.course_id = m.course_id
                        and e.user_id = (select auth.uid()) and e.status in ('active', 'completed')))));

create or replace function private.quiz_course(p_uid uuid, p_lesson_id uuid)
returns uuid language sql stable security definer set search_path = '' as $$
  select m.course_id
  from public.lessons l
  join public.modules m on m.id = l.module_id and m.status = 'published'
  join public.courses c on c.id = m.course_id and c.status = 'published'
  where l.id = p_lesson_id and l.status = 'published'
    and public.academy_access_ok_for(p_uid)
    and (public.academy_mode() = 'gamepro'
         or exists (select 1 from public.enrollments e where e.course_id = m.course_id and e.user_id = p_uid
                     and e.status in ('active', 'completed')));
$$;

create or replace function public.save_lesson_progress(p_lesson_id uuid, p_position_seconds integer, p_client_seq bigint, p_completed boolean default false, p_pdf_page integer default null)
returns public.lesson_progress
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_course uuid;
  v_row public.lesson_progress;
begin
  if v_uid is null then raise exception 'not authenticated' using errcode = '42501'; end if;
  if p_position_seconds < 0 or p_client_seq < 0 then raise exception 'invalid input' using errcode = '22023'; end if;
  if not public.academy_access_ok_for(v_uid) then raise exception 'subscription required' using errcode = '42501'; end if;
  perform private.ensure_gamepro_enrollment(v_uid,
    (select m.course_id from public.lessons l join public.modules m on m.id = l.module_id where l.id = p_lesson_id));

  select m.course_id into v_course
  from public.lessons l join public.modules m on m.id = l.module_id
  join public.enrollments e on e.course_id = m.course_id
  where l.id = p_lesson_id and l.status = 'published'
    and e.user_id = v_uid and e.status in ('active', 'completed');
  if v_course is null then raise exception 'not enrolled' using errcode = '42501'; end if;

  insert into public.lesson_progress as lp (user_id, lesson_id, position_seconds, pdf_page, completed_at, client_seq)
  values (v_uid, p_lesson_id, p_position_seconds, p_pdf_page, case when p_completed then now() end, p_client_seq)
  on conflict (user_id, lesson_id) do update
    set position_seconds = excluded.position_seconds,
        pdf_page = coalesce(excluded.pdf_page, lp.pdf_page),
        completed_at = coalesce(lp.completed_at, excluded.completed_at),
        client_seq = excluded.client_seq,
        updated_at = now()
    where lp.client_seq < excluded.client_seq
  returning * into v_row;

  if not found then
    select * into v_row from public.lesson_progress where user_id = v_uid and lesson_id = p_lesson_id;
  end if;

  update public.enrollments
    set last_lesson_id = p_lesson_id, last_accessed_at = now()
    where user_id = v_uid and course_id = v_course;

  return v_row;
end;
$$;

create or replace function public.issue_certificate(p_course_id uuid, p_locale text default 'pt-BR')
returns table(verification_code text, issued_at timestamp with time zone)
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_pct int;
  v_name text;
  v_title text;
begin
  if v_uid is null then raise exception 'not authenticated' using errcode = '42501'; end if;
  if not public.academy_access_ok_for(v_uid) then raise exception 'subscription required' using errcode = '42501'; end if;
  if not exists (select 1 from public.courses c where c.id = p_course_id and c.status = 'published' and c.certificate_enabled) then
    raise exception 'certificate not available' using errcode = 'P0002';
  end if;
  perform private.ensure_gamepro_enrollment(v_uid, p_course_id);
  if not exists (select 1 from public.enrollments e where e.user_id = v_uid and e.course_id = p_course_id and e.status in ('active','completed')) then
    raise exception 'not enrolled' using errcode = '42501';
  end if;

  select cp.percent into v_pct from public.course_progress cp where cp.user_id = v_uid and cp.course_id = p_course_id;
  if coalesce(v_pct, 0) < 100 then raise exception 'course not completed' using errcode = '42501'; end if;

  if not exists (select 1 from public.certificates c where c.user_id = v_uid and c.course_id = p_course_id) then
    select coalesce(nullif(trim(p.display_name), ''), split_part(u.email, '@', 1)) into v_name
      from public.profiles p join auth.users u on u.id = p.id where p.id = v_uid;
    select coalesce(
      (select t.title from public.course_translations t where t.course_id = p_course_id and t.locale = p_locale and t.status = 'published'),
      (select t.title from public.course_translations t where t.course_id = p_course_id and t.locale = 'pt-BR')
    ) into v_title;
    insert into public.certificates (user_id, course_id, student_name, course_title)
      values (v_uid, p_course_id, v_name, v_title);
    update public.enrollments set status = 'completed', completed_at = now()
      where user_id = v_uid and course_id = p_course_id;
  end if;

  return query select c.verification_code, c.issued_at from public.certificates c
    where c.user_id = v_uid and c.course_id = p_course_id;
end;
$$;
