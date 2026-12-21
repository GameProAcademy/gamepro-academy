-- Missão 3.0 (2026-12-21): aviso global de cobrança e encerramento por cancelamento. Additive.
-- The GamePro Core now sends, with each `entitlements.update` snapshot, the billing notice that needs the
-- person's action (`billing`: payment_declined | grace | past_due | dispute, or null). We store it with the
-- snapshot (same version rule), and the UI shows the global payment popup from it. The Academy never
-- interprets the Stripe subscription itself.
--
-- Effective cancellation (paid access gone and NO billing notice = the subscription ended, not a payment
-- problem): when the Academy is in 'gamepro' mode, the person's Supabase sessions are revoked, so the app
-- signs them out at the next token refresh. Progress, certificates and history are never touched. In 'open'
-- mode nothing changes (current behaviour preserved).
alter table public.gamepro_entitlements add column if not exists billing jsonb
  check (billing is null or (jsonb_typeof(billing) = 'object'
         and billing->>'kind' in ('payment_declined', 'grace', 'past_due', 'dispute')));

create or replace function public.gamepro_entitlements_event(_subject text, _data jsonb)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  _iss constant text := 'https://id.gamepro.gg';
  _uid uuid;
  _version bigint;
  _ents jsonb;
  _billing jsonb;
  _had_paid boolean;
  _has_paid boolean;
  _done int;
  _signed_out int := 0;
begin
  if _subject is null or _subject = '' then raise exception 'SUBJECT_REQUIRED' using errcode = '22023'; end if;
  if coalesce(_data->>'version', '') !~ '^[0-9]{1,19}$' then return jsonb_build_object('result', 'invalid'); end if;
  _version := (_data->>'version')::bigint;
  _ents := case when jsonb_typeof(_data->'entitlements') = 'array' then _data->'entitlements' end;
  if _ents is null or jsonb_array_length(_ents) > 50 then return jsonb_build_object('result', 'invalid'); end if;
  -- Only the known notice kinds are kept; anything else is treated as "no notice".
  _billing := case
    when jsonb_typeof(_data->'billing') = 'object'
         and _data->'billing'->>'kind' in ('payment_declined', 'grace', 'past_due', 'dispute')
      then jsonb_build_object('kind', _data->'billing'->>'kind',
                              'grace_until', _data->'billing'->>'grace_until')
  end;
  select x.user_id into _uid from (
    select i.user_id from auth.identities i where i.provider = 'custom:gamepro' and i.provider_id = _subject
    union
    select l.user_id from public.identity_links l where l.issuer = _iss and l.subject = _subject) x
  limit 1;
  if _uid is null then return jsonb_build_object('result', 'not_found'); end if;
  select exists (select 1 from public.gamepro_entitlements g, jsonb_array_elements(g.entitlements) e
                  where g.user_id = _uid and e->>'app' = 'academy' and e->>'status' in ('active', 'grace'))
    into _had_paid;
  insert into public.gamepro_entitlements as g (user_id, version, entitlements, billing, updated_at)
  values (_uid, _version, _ents, _billing, now())
  on conflict (user_id) do update
    set version = excluded.version, entitlements = excluded.entitlements, billing = excluded.billing,
        updated_at = now()
    where g.version < excluded.version;
  get diagnostics _done = row_count;
  if _done = 0 then return jsonb_build_object('result', 'stale'); end if;
  select exists (select 1 from jsonb_array_elements(_ents) e
                  where e->>'app' = 'academy' and e->>'status' in ('active', 'grace'))
    into _has_paid;
  if _had_paid and not _has_paid and _billing is null and public.academy_mode() = 'gamepro'
     and not public.user_has_any_role(_uid, array['admin', 'editor', 'instructor']) then
    delete from auth.sessions where user_id = _uid;
    get diagnostics _signed_out = row_count;
  end if;
  return jsonb_build_object('result', 'updated', 'signed_out', _signed_out);
end $$;
revoke execute on function public.gamepro_entitlements_event(text, jsonb) from public, anon, authenticated;
grant execute on function public.gamepro_entitlements_event(text, jsonb) to service_role;

create or replace function public.my_gamepro_access()
returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'active', coalesce(jsonb_array_length(g.entitlements) > 0, false),
    'entitlements', coalesce(g.entitlements, '[]'::jsonb),
    'billing', g.billing,
    'mode', public.academy_mode(),
    'updated_at', g.updated_at)
  from (select 1) one
  left join public.gamepro_entitlements g on g.user_id = (select auth.uid());
$$;
revoke execute on function public.my_gamepro_access() from public, anon;
grant execute on function public.my_gamepro_access() to authenticated;
