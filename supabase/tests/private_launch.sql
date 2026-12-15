-- Private pre-launch gate. Transaction + rollback. Last run 2026-12-15 on yojkjzrcjmhrzqsfpkwp → 6/6 pass.
begin;
insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at) values
 ('55555555-5555-5555-5555-555555555555','00000000-0000-0000-0000-000000000000','authenticated','authenticated','beta@test.local', now()),
 ('66666666-6666-6666-6666-666666666666','00000000-0000-0000-0000-000000000000','authenticated','authenticated','random@test.local', now()),
 ('77777777-7777-7777-7777-777777777777','00000000-0000-0000-0000-000000000000','authenticated','authenticated','staff@test.local', now());
insert into public.access_allowlist (email) values ('beta@test.local');
insert into public.user_roles (user_id, role_key) values ('77777777-7777-7777-7777-777777777777','editor');
insert into public.courses (id, slug, status) values ('c0000000-0000-0000-0000-000000000001','curso-pub','published');
update public.app_settings set value='"private"' where key='access_mode';
create temp table results (test text, pass boolean) on commit drop;
grant all on results to authenticated;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"55555555-5555-5555-5555-555555555555","role":"authenticated"}',true);
insert into results select 'allowlisted_my_access_granted', public.my_access()='granted';
select public.start_course('c0000000-0000-0000-0000-000000000001');
insert into results select 'allowlisted_can_start', (select count(*) from public.enrollments)=1;
select set_config('request.jwt.claims','{"sub":"66666666-6666-6666-6666-666666666666","role":"authenticated"}',true);
insert into results select 'random_waitlist', public.my_access()='waitlist';
do $$ begin
  begin perform public.start_course('c0000000-0000-0000-0000-000000000001'); insert into results values ('random_blocked', false);
  exception when insufficient_privilege then insert into results values ('random_blocked', true); end;
end $$;
insert into results select 'random_cannot_read_allowlist', (select count(*) from public.access_allowlist)=0;
select set_config('request.jwt.claims','{"sub":"77777777-7777-7777-7777-777777777777","role":"authenticated"}',true);
select public.start_course('c0000000-0000-0000-0000-000000000001');
insert into results select 'staff_can_start', (select count(*) from public.enrollments)=1;
reset role;
select * from results;
rollback;
