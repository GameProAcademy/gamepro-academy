-- Owner decision (2026-12-15): every verified account can access every published course.
-- Enrollment rows are still created (they anchor progress, "continue learning" and analytics),
-- but self-service via start_course() while app_settings.access_mode = 'open'.
insert into public.app_settings (key, value) values ('access_mode', '"open"'::jsonb)
  on conflict (key) do nothing;

create or replace function public.start_course(p_course_id uuid)
returns public.enrollments
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_row public.enrollments;
begin
  if v_uid is null then raise exception 'not authenticated' using errcode = '42501'; end if;
  if not exists (select 1 from auth.users u where u.id = v_uid and u.email_confirmed_at is not null) then
    raise exception 'email not verified' using errcode = '42501';
  end if;
  if coalesce((select value #>> '{}' from public.app_settings where key = 'access_mode'), 'closed') <> 'open' then
    raise exception 'self enrollment disabled' using errcode = '42501';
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
revoke execute on function public.start_course(uuid) from public, anon;
grant execute on function public.start_course(uuid) to authenticated;
