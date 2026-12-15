-- Pre-launch gate (owner, 2026-12-15: "não abra a plataforma ao público ainda").
-- access_mode: 'private' (only allowlisted e-mails + staff can start courses), 'open', 'closed'.
create table public.access_allowlist (
  email text primary key check (email = lower(email) and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  note text,
  created_at timestamptz not null default now()
);
alter table public.access_allowlist enable row level security;
-- no client policies: managed via SQL/API only

update public.app_settings set value = '"private"'::jsonb, updated_at = now() where key = 'access_mode';

create or replace function public.start_course(p_course_id uuid)
returns public.enrollments
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_email text;
  v_mode text;
  v_row public.enrollments;
begin
  if v_uid is null then raise exception 'not authenticated' using errcode = '42501'; end if;
  select lower(u.email) into v_email from auth.users u where u.id = v_uid and u.email_confirmed_at is not null;
  if v_email is null then raise exception 'email not verified' using errcode = '42501'; end if;

  v_mode := coalesce((select value #>> '{}' from public.app_settings where key = 'access_mode'), 'closed');
  if v_mode = 'private' then
    if not exists (select 1 from public.access_allowlist a where a.email = v_email)
       and not public.user_has_any_role(v_uid, array['admin', 'editor', 'instructor']) then
      raise exception 'private beta' using errcode = '42501';
    end if;
  elsif v_mode <> 'open' then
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

-- Lets the UI explain the gate without exposing the allowlist.
create or replace function public.my_access()
returns text language sql stable security definer set search_path = '' as $$
  select case
    when (select auth.uid()) is null then 'anonymous'
    when coalesce((select value #>> '{}' from public.app_settings where key = 'access_mode'), 'closed') = 'open' then 'granted'
    when exists (select 1 from auth.users u join public.access_allowlist a on a.email = lower(u.email)
                 where u.id = (select auth.uid()))
      or public.user_has_any_role((select auth.uid()), array['admin', 'editor', 'instructor']) then 'granted'
    else 'waitlist'
  end;
$$;
revoke execute on function public.my_access() from public, anon;
grant execute on function public.my_access() to authenticated;
