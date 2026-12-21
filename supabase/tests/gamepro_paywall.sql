-- GamePro paywall (access_mode 'gamepro'). Transaction + rollback: the real mode is never changed. Last run 2026-12-21 on yojkjzrcjmhrzqsfpkwp → 16/16 pass.
begin;
insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at) values
 ('a1111111-1111-1111-1111-111111111111','00000000-0000-0000-0000-000000000000','authenticated','authenticated','pw-paid@test.local', now()),
 ('a2222222-2222-2222-2222-222222222222','00000000-0000-0000-0000-000000000000','authenticated','authenticated','pw-grace@test.local', now()),
 ('a3333333-3333-3333-3333-333333333333','00000000-0000-0000-0000-000000000000','authenticated','authenticated','pw-none@test.local', now()),
 ('a4444444-4444-4444-4444-444444444444','00000000-0000-0000-0000-000000000000','authenticated','authenticated','pw-canceled@test.local', now()),
 ('a5555555-5555-5555-5555-555555555555','00000000-0000-0000-0000-000000000000','authenticated','authenticated','pw-staff@test.local', now());
insert into public.user_roles (user_id, role_key) values ('a5555555-5555-5555-5555-555555555555','editor');
insert into public.gamepro_entitlements (user_id, version, entitlements) values
 ('a1111111-1111-1111-1111-111111111111', 1, '[{"app":"academy","entitlement":"all_access","status":"active"}]'),
 ('a2222222-2222-2222-2222-222222222222', 1, '[{"app":"academy","entitlement":"all_access","status":"grace"}]'),
 ('a4444444-4444-4444-4444-444444444444', 2, '[]'),
 ('a3333333-3333-3333-3333-333333333333', 1, '[{"app":"cs2pro","entitlement":"all_access","status":"active"}]');
insert into public.courses (id, slug, status) values ('c9000000-0000-0000-0000-000000000001','pw-curso','published');
insert into public.modules (id, course_id, position, status) values ('d9000000-0000-0000-0000-000000000001','c9000000-0000-0000-0000-000000000001', 1, 'published');
insert into public.lessons (id, module_id, position, status) values ('e9000000-0000-0000-0000-000000000001','d9000000-0000-0000-0000-000000000001', 1, 'published');
insert into public.lesson_translations (lesson_id, locale, status, title) values ('e9000000-0000-0000-0000-000000000001','pt-BR','published','Aula paga');
-- The canceled member had an enrollment from before: it must not keep access.
insert into public.enrollments (user_id, course_id) values ('a4444444-4444-4444-4444-444444444444','c9000000-0000-0000-0000-000000000001');
create temp table results (test text, pass boolean) on commit drop;
grant all on results to authenticated;

-- 1) 'open' (production today): everyone signed in, exactly as before.
insert into results select 'open_unpaid_has_access', public.academy_access_ok_for('a3333333-3333-3333-3333-333333333333');

update public.app_settings set value = '"gamepro"' where key = 'access_mode';
insert into results select 'paid_access', public.academy_access_ok_for('a1111111-1111-1111-1111-111111111111');
insert into results select 'grace_access', public.academy_access_ok_for('a2222222-2222-2222-2222-222222222222');
insert into results select 'no_pass_blocked', not public.academy_access_ok_for('a3333333-3333-3333-3333-333333333333');
insert into results select 'other_app_pass_does_not_count', not public.academy_access_ok_for('a3333333-3333-3333-3333-333333333333');
insert into results select 'canceled_blocked', not public.academy_access_ok_for('a4444444-4444-4444-4444-444444444444');
insert into results select 'staff_access', public.academy_access_ok_for('a5555555-5555-5555-5555-555555555555');

set local role authenticated;
-- paying member: sees the lesson with NO enrollment, saves progress (auto-enrolled), quiz course resolves.
select set_config('request.jwt.claims','{"sub":"a1111111-1111-1111-1111-111111111111","role":"authenticated"}',true);
insert into results select 'paid_my_access_granted', public.my_access() = 'granted';
insert into results select 'paid_sees_lesson_without_enrollment', (select count(*) from public.lesson_translations where lesson_id='e9000000-0000-0000-0000-000000000001') = 1;
select public.save_lesson_progress('e9000000-0000-0000-0000-000000000001', 10, 1, false, null);
insert into results select 'paid_progress_auto_enrolled', (select count(*) from public.enrollments) = 1;
-- no pass: told to subscribe, cannot see, start, or save.
select set_config('request.jwt.claims','{"sub":"a3333333-3333-3333-3333-333333333333","role":"authenticated"}',true);
insert into results select 'nopass_my_access_subscription_required', public.my_access() = 'subscription_required';
insert into results select 'nopass_cannot_see_lesson', (select count(*) from public.lesson_translations where lesson_id='e9000000-0000-0000-0000-000000000001') = 0;
do $$ begin
  begin perform public.start_course('c9000000-0000-0000-0000-000000000001'); insert into results values ('nopass_cannot_start', false);
  exception when insufficient_privilege then insert into results values ('nopass_cannot_start', true); end;
  begin perform public.save_lesson_progress('e9000000-0000-0000-0000-000000000001', 5, 1, false, null); insert into results values ('nopass_cannot_save', false);
  exception when insufficient_privilege then insert into results values ('nopass_cannot_save', true); end;
end $$;
-- canceled: old enrollment does not give access.
select set_config('request.jwt.claims','{"sub":"a4444444-4444-4444-4444-444444444444","role":"authenticated"}',true);
insert into results select 'canceled_enrolled_cannot_see', (select count(*) from public.lesson_translations where lesson_id='e9000000-0000-0000-0000-000000000001') = 0;
reset role;
insert into results select 'canceled_quiz_course_null', private.quiz_course('a4444444-4444-4444-4444-444444444444','e9000000-0000-0000-0000-000000000001') is null;
insert into results select 'paid_quiz_course_ok', private.quiz_course('a1111111-1111-1111-1111-111111111111','e9000000-0000-0000-0000-000000000001') = 'c9000000-0000-0000-0000-000000000001';
select test, pass from results order by test;
rollback;
