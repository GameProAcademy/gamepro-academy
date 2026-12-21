-- Missão 3.0: billing notice in the snapshot + sign-out on effective cancellation. Transaction + rollback.
begin;
insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at) values
 ('77777777-7777-7777-7777-777777777771','00000000-0000-0000-0000-000000000000','authenticated','authenticated','bn-a@test.local', now()),
 ('77777777-7777-7777-7777-777777777772','00000000-0000-0000-0000-000000000000','authenticated','authenticated','bn-b@test.local', now());
insert into public.identity_links (user_id, issuer, subject) values
 ('77777777-7777-7777-7777-777777777771','https://id.gamepro.gg','sub-bn-a'),
 ('77777777-7777-7777-7777-777777777772','https://id.gamepro.gg','sub-bn-b');
insert into auth.sessions (id, user_id) values
 (gen_random_uuid(), '77777777-7777-7777-7777-777777777771'),
 (gen_random_uuid(), '77777777-7777-7777-7777-777777777772');
create temp table results (test text, pass boolean) on commit drop;
grant all on results to authenticated;
-- Paid, then payment declined: notice stored, sessions kept.
select public.gamepro_entitlements_event('sub-bn-a', '{"version":"10","entitlements":[{"app":"academy","entitlement":"all_access","status":"active"}],"billing":null}');
select public.gamepro_entitlements_event('sub-bn-a', '{"version":"11","entitlements":[{"app":"academy","entitlement":"all_access","status":"grace"}],"billing":{"kind":"payment_declined","grace_until":"2027-01-01T00:00:00Z"}}');
insert into results select 'notice_stored',
  (select billing->>'kind' from public.gamepro_entitlements where user_id='77777777-7777-7777-7777-777777777771') = 'payment_declined';
-- Unknown kind is dropped (never shown as a reason).
select public.gamepro_entitlements_event('sub-bn-a', '{"version":"12","entitlements":[{"app":"academy","entitlement":"all_access","status":"grace"}],"billing":{"kind":"hacked"}}');
insert into results select 'unknown_kind_dropped',
  (select billing from public.gamepro_entitlements where user_id='77777777-7777-7777-7777-777777777771') is null;
-- Suspension for non-payment (access gone WITH notice) in gamepro mode: no sign-out.
update public.app_settings set value = '"gamepro"'::jsonb where key = 'access_mode';
select public.gamepro_entitlements_event('sub-bn-a', '{"version":"13","entitlements":[],"billing":{"kind":"past_due"}}');
insert into results select 'payment_problem_keeps_session',
  (select count(*) from auth.sessions where user_id='77777777-7777-7777-7777-777777777771') = 1;
-- Effective cancellation in open mode: nothing changes.
update public.app_settings set value = '"open"'::jsonb where key = 'access_mode';
select public.gamepro_entitlements_event('sub-bn-b', '{"version":"10","entitlements":[{"app":"academy","entitlement":"all_access","status":"active"}]}');
insert into results select 'open_mode_no_signout',
  (public.gamepro_entitlements_event('sub-bn-b', '{"version":"11","entitlements":[]}')->>'signed_out')::int = 0
  and (select count(*) from auth.sessions where user_id='77777777-7777-7777-7777-777777777772') = 1;
-- Effective cancellation in gamepro mode: sessions revoked, data kept.
update public.app_settings set value = '"gamepro"'::jsonb where key = 'access_mode';
select public.gamepro_entitlements_event('sub-bn-b', '{"version":"12","entitlements":[{"app":"academy","entitlement":"all_access","status":"active"}]}');
create temp table cancel_r on commit drop as
  select public.gamepro_entitlements_event('sub-bn-b', '{"version":"13","entitlements":[]}') as r;
-- Separate statement: a subquery in the same statement would still see the pre-delete snapshot.
insert into results select 'cancel_signs_out',
  (select (r->>'signed_out')::int from cancel_r) = 1
  and (select count(*) from auth.sessions where user_id='77777777-7777-7777-7777-777777777772') = 0
  and exists (select 1 from auth.users where id='77777777-7777-7777-7777-777777777772');
-- Stale event never signs out.
insert into results select 'stale_no_effect',
  public.gamepro_entitlements_event('sub-bn-b', '{"version":"5","entitlements":[]}')->>'result' = 'stale';
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"77777777-7777-7777-7777-777777777771","role":"authenticated"}',true);
insert into results select 'ui_reads_notice_and_mode',
  public.my_gamepro_access()->'billing'->>'kind' = 'past_due' and public.my_gamepro_access()->>'mode' = 'gamepro';
reset role;
select test, pass from results order by test;
rollback;
