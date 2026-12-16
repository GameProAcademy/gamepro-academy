-- =====================================================================================
-- Admin › Alunos: student management (additive).
--
-- student_admin    one row per user with admin-only data: status (active/inactive), note,
--                  sign-up IP/user agent, last sign-in IP/user agent, sign-in count.
-- user_access_log  sign-up and sign-in history (IP + user agent).
--
-- Both tables have RLS enabled and NO policies: only the API's service role reads or writes
-- them (after a server-side `users.manage` check). Students never see their own IP history or
-- the admin note.
--
-- IPs come from the server side only:
--   * sign-in: the session row Supabase Auth creates (auth.sessions.ip), via an AFTER INSERT
--     trigger that never blocks the sign-in;
--   * sign-up: the API records Railway's X-Real-IP right after the sign-up request
--     (admin_record_signup, accepted only within 15 minutes of the account's creation).
-- =====================================================================================

create table public.student_admin (
  user_id uuid primary key references auth.users (id) on delete cascade,
  status text not null default 'active' check (status in ('active', 'inactive')),
  status_reason text check (char_length(status_reason) <= 500),
  status_changed_at timestamptz,
  status_changed_by uuid references auth.users (id) on delete set null,
  note text check (char_length(note) <= 5000),
  signup_ip inet,
  signup_user_agent text check (char_length(signup_user_agent) <= 500),
  -- 'signup' = recorded at sign-up; 'first_login' = first session (no sign-up record);
  -- 'admin' = account created by an administrator.
  signup_ip_source text check (signup_ip_source in ('signup', 'first_login', 'admin')),
  created_by uuid references auth.users (id) on delete set null,
  last_login_at timestamptz,
  last_login_ip inet,
  last_login_user_agent text check (char_length(last_login_user_agent) <= 500),
  login_count integer not null default 0 check (login_count >= 0),
  updated_at timestamptz not null default now()
);
create index student_admin_status_idx on public.student_admin (status);

create table public.user_access_log (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  event text not null check (event in ('signup', 'login')),
  ip inet,
  user_agent text check (char_length(user_agent) <= 500),
  created_at timestamptz not null default now()
);
create index user_access_log_user_idx on public.user_access_log (user_id, created_at desc);

alter table public.student_admin enable row level security;
alter table public.user_access_log enable row level security;
revoke all on public.student_admin from anon, authenticated;
revoke all on public.user_access_log from anon, authenticated;

-- ---------------------------------------------------------------------------
-- Every new Supabase Auth session = one sign-in. Never raises (a sign-in must not fail
-- because of bookkeeping).
-- ---------------------------------------------------------------------------
create or replace function private.on_auth_session_created()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_at timestamptz := coalesce(new.created_at, now());
  v_ua text := left(new.user_agent, 500);
begin
  begin
    insert into public.user_access_log (user_id, event, ip, user_agent, created_at)
      values (new.user_id, 'login', new.ip, v_ua, v_at);
    insert into public.student_admin as s
      (user_id, last_login_at, last_login_ip, last_login_user_agent, login_count,
       signup_ip, signup_user_agent, signup_ip_source)
      values (new.user_id, v_at, new.ip, v_ua, 1, new.ip, v_ua, 'first_login')
    on conflict (user_id) do update set
      last_login_at = excluded.last_login_at,
      last_login_ip = excluded.last_login_ip,
      last_login_user_agent = excluded.last_login_user_agent,
      login_count = s.login_count + 1,
      signup_ip = coalesce(s.signup_ip, excluded.signup_ip),
      signup_user_agent = coalesce(s.signup_user_agent, excluded.signup_user_agent),
      signup_ip_source = coalesce(s.signup_ip_source, excluded.signup_ip_source),
      updated_at = now();
  exception when others then
    null;
  end;
  return new;
end;
$$;

create trigger on_auth_session_created
  after insert on auth.sessions
  for each row execute function private.on_auth_session_created();

-- ---------------------------------------------------------------------------
-- Sign-up IP (called by the API, service role only). Accepted once per account and only while
-- the account is under 15 minutes old, so it cannot be used to rewrite someone's history.
-- ---------------------------------------------------------------------------
create or replace function public.admin_record_signup(p_email text, p_ip inet, p_user_agent text)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_id uuid;
begin
  select u.id into v_id from auth.users u
   where lower(u.email) = lower(btrim(p_email)) and u.created_at > now() - interval '15 minutes';
  if v_id is null then return; end if;
  if exists (select 1 from public.user_access_log where user_id = v_id and event = 'signup') then
    return;
  end if;
  insert into public.user_access_log (user_id, event, ip, user_agent)
    values (v_id, 'signup', p_ip, left(p_user_agent, 500));
  insert into public.student_admin as s (user_id, signup_ip, signup_user_agent, signup_ip_source)
    values (v_id, p_ip, left(p_user_agent, 500), 'signup')
  on conflict (user_id) do update set
    signup_ip = excluded.signup_ip,
    signup_user_agent = excluded.signup_user_agent,
    signup_ip_source = 'signup',
    updated_at = now()
  where s.signup_ip_source is distinct from 'admin';
end;
$$;

-- ---------------------------------------------------------------------------
-- Progress per enrollment (published lessons in published modules; percent over required
-- lessons, same rule as my_library).
-- ---------------------------------------------------------------------------
create or replace function private.enrollment_progress(p_user_id uuid default null)
returns table (
  user_id uuid, course_id uuid, status text, enrolled_at timestamptz, completed_at timestamptz,
  last_accessed_at timestamptz, last_lesson_id uuid, total_lessons int, completed_lessons int,
  percent int
)
language sql stable security definer set search_path = ''
as $$
  select e.user_id, e.course_id, e.status, e.enrolled_at, e.completed_at, e.last_accessed_at,
         e.last_lesson_id,
         count(l.id)::int,
         count(lp.completed_at)::int,
         case when count(l.id) filter (where l.required) = 0 then 0
              else round(100.0 * count(lp.completed_at) filter (where l.required)
                         / count(l.id) filter (where l.required))::int end
  from public.enrollments e
  left join public.modules m on m.course_id = e.course_id and m.status = 'published'
  left join public.lessons l on l.module_id = m.id and l.status = 'published'
  left join public.lesson_progress lp on lp.lesson_id = l.id and lp.user_id = e.user_id
  where p_user_id is null or e.user_id = p_user_id
  group by e.user_id, e.course_id, e.status, e.enrolled_at, e.completed_at, e.last_accessed_at,
           e.last_lesson_id;
$$;
revoke execute on function private.enrollment_progress(uuid) from public;

-- ---------------------------------------------------------------------------
-- List (search, status filter, sort, pagination). total_count is repeated on every row.
-- ---------------------------------------------------------------------------
create or replace function public.admin_list_students(
  p_q text default null,
  p_status text default null,
  p_sort text default 'created_desc',
  p_limit int default 50,
  p_offset int default 0
)
returns table (
  id uuid, email text, display_name text, preferred_locale text, created_at timestamptz,
  email_confirmed_at timestamptz, last_login_at timestamptz, last_login_ip text,
  signup_ip text, login_count int, status text, roles text[], courses int,
  completed_courses int, avg_percent int, last_activity_at timestamptz, total_count bigint
)
language sql stable security definer set search_path = ''
as $$
  with prog as (
    select p.user_id, count(*)::int as courses,
           count(*) filter (where p.percent >= 100 or p.completed_at is not null)::int as done,
           round(avg(p.percent))::int as avg_percent,
           max(p.last_accessed_at) as last_activity_at
    from private.enrollment_progress() p group by p.user_id
  ),
  base as (
    select u.id, u.email::text, pr.display_name, pr.preferred_locale::text, u.created_at,
           u.email_confirmed_at, coalesce(sa.last_login_at, u.last_sign_in_at) as last_login_at,
           host(sa.last_login_ip) as last_login_ip, host(sa.signup_ip) as signup_ip,
           coalesce(sa.login_count, 0) as login_count, coalesce(sa.status, 'active') as status,
           coalesce((select array_agg(r.role_key order by r.role_key) from public.user_roles r
                     where r.user_id = u.id), '{}') as roles,
           coalesce(prog.courses, 0) as courses, coalesce(prog.done, 0) as completed_courses,
           coalesce(prog.avg_percent, 0) as avg_percent, prog.last_activity_at
    from auth.users u
    left join public.profiles pr on pr.id = u.id
    left join public.student_admin sa on sa.user_id = u.id
    left join prog on prog.user_id = u.id
    where (p_q is null or btrim(p_q) = ''
           or u.email ilike '%' || btrim(p_q) || '%'
           or pr.display_name ilike '%' || btrim(p_q) || '%'
           or host(sa.last_login_ip) = btrim(p_q)
           or host(sa.signup_ip) = btrim(p_q))
      and (p_status is null or p_status = '' or coalesce(sa.status, 'active') = p_status)
  )
  select b.*, count(*) over () as total_count
  from base b
  order by
    case when p_sort = 'name_asc' then lower(coalesce(b.display_name, b.email)) end asc,
    case when p_sort = 'login_desc' then b.last_login_at end desc nulls last,
    case when p_sort = 'progress_desc' then b.avg_percent end desc,
    case when p_sort = 'created_asc' then b.created_at end asc,
    b.created_at desc
  limit least(greatest(coalesce(p_limit, 50), 1), 500) offset greatest(coalesce(p_offset, 0), 0);
$$;

-- ---------------------------------------------------------------------------
-- One student: account, admin data, enrollments with progress, quizzes, certificates and the
-- latest 50 access-log entries.
-- ---------------------------------------------------------------------------
create or replace function public.admin_student_detail(p_user_id uuid)
returns jsonb
language sql stable security definer set search_path = ''
as $$
  select case when u.id is null then null else jsonb_build_object(
    'id', u.id,
    'email', u.email,
    'created_at', u.created_at,
    'email_confirmed_at', u.email_confirmed_at,
    'last_sign_in_at', u.last_sign_in_at,
    'banned_until', u.banned_until,
    'profile', (select jsonb_build_object('display_name', p.display_name,
                  'preferred_locale', p.preferred_locale, 'avatar_path', p.avatar_path)
                from public.profiles p where p.id = u.id),
    'admin', (select jsonb_build_object(
                'status', sa.status, 'status_reason', sa.status_reason,
                'status_changed_at', sa.status_changed_at, 'note', sa.note,
                'signup_ip', host(sa.signup_ip), 'signup_user_agent', sa.signup_user_agent,
                'signup_ip_source', sa.signup_ip_source, 'created_by', sa.created_by,
                'last_login_at', sa.last_login_at, 'last_login_ip', host(sa.last_login_ip),
                'last_login_user_agent', sa.last_login_user_agent, 'login_count', sa.login_count)
              from public.student_admin sa where sa.user_id = u.id),
    'roles', coalesce((select jsonb_agg(r.role_key order by r.role_key)
                       from public.user_roles r where r.user_id = u.id), '[]'::jsonb),
    'enrollments', coalesce((
      select jsonb_agg(jsonb_build_object(
               'course_id', p.course_id, 'slug', c.slug, 'course_status', c.status,
               'title', coalesce(ct.title, c.slug), 'status', p.status,
               'enrolled_at', p.enrolled_at, 'completed_at', p.completed_at,
               'last_accessed_at', p.last_accessed_at, 'total_lessons', p.total_lessons,
               'completed_lessons', p.completed_lessons, 'percent', p.percent,
               'certificate_code', (select x.verification_code from public.certificates x
                                    where x.user_id = u.id and x.course_id = p.course_id
                                      and x.revoked_at is null
                                    order by x.issued_at desc limit 1))
             order by p.last_accessed_at desc nulls last, p.enrolled_at desc)
      from private.enrollment_progress(u.id) p
      join public.courses c on c.id = p.course_id
      left join public.course_translations ct on ct.course_id = c.id and ct.locale = 'pt-BR'),
      '[]'::jsonb),
    'quizzes', coalesce((
      select jsonb_agg(jsonb_build_object(
               'lesson_id', a.lesson_id, 'lesson', coalesce(lt.title, '—'),
               'course', coalesce(ct.title, c.slug), 'attempts', a.attempts,
               'best_percent', a.best, 'passed', a.passed, 'last_at', a.last_at)
             order by a.last_at desc)
      from (select q.lesson_id, count(*)::int as attempts, max(q.percent) as best,
                   bool_or(q.passed) as passed, max(q.created_at) as last_at
            from public.quiz_attempts q where q.user_id = u.id group by q.lesson_id) a
      join public.lessons l on l.id = a.lesson_id
      join public.modules m on m.id = l.module_id
      join public.courses c on c.id = m.course_id
      left join public.lesson_translations lt on lt.lesson_id = l.id and lt.locale = 'pt-BR'
      left join public.course_translations ct on ct.course_id = c.id and ct.locale = 'pt-BR'),
      '[]'::jsonb),
    'access_log', coalesce((
      select jsonb_agg(jsonb_build_object('event', x.event, 'ip', host(x.ip),
               'user_agent', x.user_agent, 'created_at', x.created_at) order by x.created_at desc)
      from (select * from public.user_access_log g where g.user_id = u.id
            order by g.created_at desc limit 50) x), '[]'::jsonb)
  ) end
  from (select p_user_id as wanted) w
  left join auth.users u on u.id = w.wanted;
$$;

-- ---------------------------------------------------------------------------
-- Headline numbers for the Alunos page.
-- ---------------------------------------------------------------------------
create or replace function public.admin_student_stats()
returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'total', (select count(*) from auth.users),
    'new_30d', (select count(*) from auth.users where created_at > now() - interval '30 days'),
    'active_7d', (select count(*) from auth.users u left join public.student_admin sa on sa.user_id = u.id
                  where coalesce(sa.last_login_at, u.last_sign_in_at) > now() - interval '7 days'),
    'active_30d', (select count(*) from auth.users u left join public.student_admin sa on sa.user_id = u.id
                   where coalesce(sa.last_login_at, u.last_sign_in_at) > now() - interval '30 days'),
    'never_logged_in', (select count(*) from auth.users u left join public.student_admin sa on sa.user_id = u.id
                        where coalesce(sa.last_login_at, u.last_sign_in_at) is null),
    'inactive', (select count(*) from public.student_admin where status = 'inactive'),
    'enrollments', (select count(*) from public.enrollments),
    'completed_courses', (select count(*) from private.enrollment_progress() p
                          where p.percent >= 100 or p.completed_at is not null)
  );
$$;

-- ---------------------------------------------------------------------------
-- Status change (the API also bans/unbans the account in Supabase Auth). Deactivation removes
-- the user's sessions so refresh tokens stop working at once.
-- ---------------------------------------------------------------------------
create or replace function public.admin_set_student_status(
  p_user_id uuid, p_status text, p_reason text, p_actor uuid
)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if p_status not in ('active', 'inactive') then
    raise exception 'invalid status' using errcode = '22023';
  end if;
  insert into public.student_admin as s (user_id, status, status_reason, status_changed_at, status_changed_by)
    values (p_user_id, p_status, left(nullif(btrim(p_reason), ''), 500), now(), p_actor)
  on conflict (user_id) do update set
    status = excluded.status, status_reason = excluded.status_reason,
    status_changed_at = now(), status_changed_by = p_actor, updated_at = now();
  if p_status = 'inactive' then
    delete from auth.sessions where user_id = p_user_id;
  end if;
end;
$$;

-- Service role only.
revoke execute on function public.admin_record_signup(text, inet, text) from public, anon, authenticated;
revoke execute on function public.admin_list_students(text, text, text, int, int) from public, anon, authenticated;
revoke execute on function public.admin_student_detail(uuid) from public, anon, authenticated;
revoke execute on function public.admin_student_stats() from public, anon, authenticated;
revoke execute on function public.admin_set_student_status(uuid, text, text, uuid) from public, anon, authenticated;
grant execute on function public.admin_record_signup(text, inet, text) to service_role;
grant execute on function public.admin_list_students(text, text, text, int, int) to service_role;
grant execute on function public.admin_student_detail(uuid) to service_role;
grant execute on function public.admin_student_stats() to service_role;
grant execute on function public.admin_set_student_status(uuid, text, text, uuid) to service_role;
grant execute on function private.enrollment_progress(uuid) to service_role;

-- ---------------------------------------------------------------------------
-- Backfill for existing accounts: last sign-in from Auth, history from the sessions still on
-- record, and the first known session as the sign-up IP (marked 'first_login').
-- ---------------------------------------------------------------------------
insert into public.user_access_log (user_id, event, ip, user_agent, created_at)
select s.user_id, 'login', s.ip, left(s.user_agent, 500), s.created_at from auth.sessions s;

insert into public.student_admin (user_id, last_login_at, last_login_ip, last_login_user_agent,
                                  login_count, signup_ip, signup_user_agent, signup_ip_source)
select u.id, u.last_sign_in_at, last_s.ip, left(last_s.user_agent, 500),
       (select count(*) from auth.sessions s where s.user_id = u.id),
       first_s.ip, left(first_s.user_agent, 500),
       case when first_s.ip is not null then 'first_login' end
from auth.users u
left join lateral (select ip, user_agent from auth.sessions s where s.user_id = u.id
                   order by s.created_at desc limit 1) last_s on true
left join lateral (select ip, user_agent from auth.sessions s where s.user_id = u.id
                   order by s.created_at asc limit 1) first_s on true
on conflict (user_id) do nothing;
