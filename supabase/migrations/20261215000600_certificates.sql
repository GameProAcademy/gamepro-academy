-- Certificate issuance: only for the authenticated student, only when the course has certificates
-- enabled, is published, and every required published lesson is completed. Idempotent.
create or replace function public.issue_certificate(p_course_id uuid, p_locale text default 'pt-BR')
returns table (verification_code text, issued_at timestamptz)
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_pct int;
  v_name text;
  v_title text;
begin
  if v_uid is null then raise exception 'not authenticated' using errcode = '42501'; end if;
  if not exists (select 1 from public.courses c where c.id = p_course_id and c.status = 'published' and c.certificate_enabled) then
    raise exception 'certificate not available' using errcode = 'P0002';
  end if;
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
revoke execute on function public.issue_certificate(uuid, text) from public, anon;
grant execute on function public.issue_certificate(uuid, text) to authenticated;
