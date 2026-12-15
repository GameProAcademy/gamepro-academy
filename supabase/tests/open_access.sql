-- start_course() suite (transaction + rollback). Last run 2026-12-15 on yojkjzrcjmhrzqsfpkwp → 4/4 pass.
begin;
insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at) values
 ('33333333-3333-3333-3333-333333333333','00000000-0000-0000-0000-000000000000','authenticated','authenticated','v@test.local', now()),
 ('44444444-4444-4444-4444-444444444444','00000000-0000-0000-0000-000000000000','authenticated','authenticated','u@test.local', null);
insert into public.courses (id, slug, status) values
 ('c0000000-0000-0000-0000-000000000001','curso-pub','published'),
 ('c0000000-0000-0000-0000-000000000002','curso-draft','draft');
update public.app_settings set value='"open"' where key='access_mode'; -- this suite tests open mode
create temp table results (test text, pass boolean) on commit drop;
grant all on results to authenticated;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"33333333-3333-3333-3333-333333333333","role":"authenticated"}',true);
select public.start_course('c0000000-0000-0000-0000-000000000001');
select public.start_course('c0000000-0000-0000-0000-000000000001');
insert into results select 'verified_user_self_enrolls_idempotent', (select count(*) from public.enrollments)=1;
do $$ begin
  begin perform public.start_course('c0000000-0000-0000-0000-000000000002'); insert into results values ('draft_course_blocked', false);
  exception when no_data_found then insert into results values ('draft_course_blocked', true); end;
end $$;
select set_config('request.jwt.claims','{"sub":"44444444-4444-4444-4444-444444444444","role":"authenticated"}',true);
do $$ begin
  begin perform public.start_course('c0000000-0000-0000-0000-000000000001'); insert into results values ('unverified_blocked', false);
  exception when insufficient_privilege then insert into results values ('unverified_blocked', true); end;
end $$;
reset role;
update public.app_settings set value='"closed"' where key='access_mode';
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"33333333-3333-3333-3333-333333333333","role":"authenticated"}',true);
do $$ begin
  begin perform public.start_course('c0000000-0000-0000-0000-000000000001'); insert into results values ('closed_mode_blocks', false);
  exception when insufficient_privilege then insert into results values ('closed_mode_blocks', true); end;
end $$;
reset role;
select * from results;
rollback;
