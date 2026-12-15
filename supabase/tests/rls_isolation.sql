-- RLS / authorization isolation suite. Runs inside a transaction and ROLLS BACK (safe on any env).
-- Usage: psql "$DATABASE_URL" -f supabase/tests/rls_isolation.sql  → every row must have pass = true.
-- Last run: 2026-12-15 on project yojkjzrcjmhrzqsfpkwp → 17/17 pass.
begin;
insert into auth.users (id, instance_id, aud, role, email) values
 ('11111111-1111-1111-1111-111111111111','00000000-0000-0000-0000-000000000000','authenticated','authenticated','a@test.local'),
 ('22222222-2222-2222-2222-222222222222','00000000-0000-0000-0000-000000000000','authenticated','authenticated','b@test.local');
insert into public.courses (id, slug, status) values
 ('c0000000-0000-0000-0000-000000000001','curso-pub','published'),
 ('c0000000-0000-0000-0000-000000000002','curso-draft','draft');
insert into public.modules (id, course_id, position, status) values
 ('d0000000-0000-0000-0000-000000000001','c0000000-0000-0000-0000-000000000001',1,'published');
insert into public.lessons (id, module_id, position, status) values
 ('e0000000-0000-0000-0000-000000000001','d0000000-0000-0000-0000-000000000001',1,'published'),
 ('e0000000-0000-0000-0000-000000000002','d0000000-0000-0000-0000-000000000001',2,'published');
insert into public.lesson_translations (lesson_id, locale, status, title, video_provider, video_id) values
 ('e0000000-0000-0000-0000-000000000001','pt-BR','published','Aula 1','dailymotion','x8abc12'),
 ('e0000000-0000-0000-0000-000000000001','en','published','Lesson 1','dailymotion','x8abc99');
insert into public.enrollments (user_id, course_id) values
 ('11111111-1111-1111-1111-111111111111','c0000000-0000-0000-0000-000000000001');

create temp table results (test text, pass boolean) on commit drop;
grant all on results to anon, authenticated;

insert into results select 'trigger_profile_role', (select count(*) from public.user_roles where role_key='student' and user_id in ('11111111-1111-1111-1111-111111111111','22222222-2222-2222-2222-222222222222'))=2;

set local role anon;
insert into results select 'anon_sees_only_published_courses', (select count(*) from public.courses)=1;
insert into results select 'anon_no_lesson_content', (select count(*) from public.lesson_translations)=0;
insert into results select 'anon_no_profiles', (select count(*) from public.profiles)=0;
reset role;

set local role authenticated;
select set_config('request.jwt.claims','{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}',true);
insert into results select 'A_reads_enrolled_content', (select count(*) from public.lesson_translations)=2;
insert into results select 'A_sees_own_profile_only', (select count(*) from public.profiles)=1;
select public.save_lesson_progress('e0000000-0000-0000-0000-000000000001', 120, 5, false);
select public.save_lesson_progress('e0000000-0000-0000-0000-000000000001', 30, 3, false);
insert into results select 'progress_stale_write_ignored', (select position_seconds from public.lesson_progress where lesson_id='e0000000-0000-0000-0000-000000000001')=120;
select public.save_lesson_progress('e0000000-0000-0000-0000-000000000001', 600, 6, true);
insert into results select 'course_progress_50pct', (select percent from public.course_progress)=50;
insert into results select 'last_lesson_saved', (select last_lesson_id from public.enrollments)='e0000000-0000-0000-0000-000000000001';

select set_config('request.jwt.claims','{"sub":"22222222-2222-2222-2222-222222222222","role":"authenticated"}',true);
insert into results select 'B_cannot_read_A_progress', (select count(*) from public.lesson_progress)=0;
insert into results select 'B_cannot_read_content', (select count(*) from public.lesson_translations)=0;
insert into results select 'B_cannot_see_A_enrollment', (select count(*) from public.enrollments)=0;
do $$ begin
  begin
    perform public.save_lesson_progress('e0000000-0000-0000-0000-000000000001', 10, 1, true);
    insert into results values ('B_progress_write_blocked', false);
  exception when insufficient_privilege then insert into results values ('B_progress_write_blocked', true); end;
  begin
    insert into public.enrollments (user_id, course_id) values ('22222222-2222-2222-2222-222222222222','c0000000-0000-0000-0000-000000000001');
    insert into results values ('B_self_enroll_blocked', false);
  exception when insufficient_privilege then insert into results values ('B_self_enroll_blocked', true); end;
  begin
    insert into public.user_roles (user_id, role_key) values ('22222222-2222-2222-2222-222222222222','admin');
    insert into results values ('B_privilege_escalation_blocked', false);
  exception when insufficient_privilege then insert into results values ('B_privilege_escalation_blocked', true); end;
  begin
    perform public.user_has_any_role('22222222-2222-2222-2222-222222222222', array['admin']);
    insert into results values ('B_cannot_call_role_helper', false);
  exception when insufficient_privilege then insert into results values ('B_cannot_call_role_helper', true); end;
end $$;
update public.profiles set display_name='hack' where id='11111111-1111-1111-1111-111111111111';
reset role;
insert into results select 'B_cannot_update_A_profile', (select display_name from public.profiles where id='11111111-1111-1111-1111-111111111111') is null;
select * from results;
rollback;
