-- GamePro Core entitlements snapshot (entitlements.update). Transaction + rollback. Last run 2026-12-21 on yojkjzrcjmhrzqsfpkwp → 11/11 pass.
begin;
insert into auth.users (id, instance_id, aud, role, email, email_confirmed_at) values
 ('88888888-8888-8888-8888-888888888888','00000000-0000-0000-0000-000000000000','authenticated','authenticated','ent-a@test.local', now()),
 ('99999999-9999-9999-9999-999999999999','00000000-0000-0000-0000-000000000000','authenticated','authenticated','ent-b@test.local', now());
insert into public.identity_links (user_id, issuer, subject) values
 ('88888888-8888-8888-8888-888888888888','https://id.gamepro.gg','sub-ent-a'),
 ('99999999-9999-9999-9999-999999999999','https://id.gamepro.gg','sub-ent-b');
create temp table results (test text, pass boolean) on commit drop;
grant all on results to authenticated;
insert into results select 'unknown_subject_not_found',
  public.gamepro_entitlements_event('nobody', '{"version":"5","entitlements":[]}')->>'result' = 'not_found';
insert into results select 'bad_version_invalid',
  public.gamepro_entitlements_event('sub-ent-a', '{"version":"x","entitlements":[]}')->>'result' = 'invalid';
insert into results select 'not_array_invalid',
  public.gamepro_entitlements_event('sub-ent-a', '{"version":"5","entitlements":{}}')->>'result' = 'invalid';
insert into results select 'first_snapshot_updated',
  public.gamepro_entitlements_event('sub-ent-a', '{"version":"10","entitlements":[{"app":"academy","entitlement":"all_access","status":"active"}]}')->>'result' = 'updated';
insert into results select 'older_snapshot_stale',
  public.gamepro_entitlements_event('sub-ent-a', '{"version":"9","entitlements":[]}')->>'result' = 'stale';
insert into results select 'stale_kept_newer',
  (select jsonb_array_length(entitlements) from public.gamepro_entitlements where user_id='88888888-8888-8888-8888-888888888888') = 1;
insert into results select 'newer_revocation_applies',
  public.gamepro_entitlements_event('sub-ent-a', '{"version":"11","entitlements":[]}')->>'result' = 'updated';
select public.gamepro_entitlements_event('sub-ent-b', '{"version":"3","entitlements":[{"app":"academy"}]}');
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"99999999-9999-9999-9999-999999999999","role":"authenticated"}',true);
insert into results select 'own_access_active', (public.my_gamepro_access()->>'active')::boolean;
insert into results select 'rls_sees_only_own', (select count(*) from public.gamepro_entitlements) = 1;
do $$ begin
  begin perform public.gamepro_entitlements_event('sub-ent-b', '{"version":"99","entitlements":[]}'); insert into results values ('client_cannot_write', false);
  exception when insufficient_privilege then insert into results values ('client_cannot_write', true); end;
end $$;
select set_config('request.jwt.claims','{"sub":"88888888-8888-8888-8888-888888888888","role":"authenticated"}',true);
insert into results select 'revoked_access_inactive', not (public.my_gamepro_access()->>'active')::boolean;
reset role;
select test, pass from results order by test;
rollback;
