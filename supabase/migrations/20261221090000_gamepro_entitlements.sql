-- GamePro Core plans → Academy (mission "Global Billing & Identity", 2026-12-21). Additive.
-- The GamePro Core is the only source of access rights. It sends a signed `entitlements.update` event with the
-- full current snapshot for this platform; we keep the newest one per person (by `version`), so a repeated or
-- late event never overwrites a newer state. This migration only STORES the snapshot: access to courses is not
-- gated by it yet (turning that on is an owner decision; app_settings.access_mode stays as it is).
create table public.gamepro_entitlements (
  user_id uuid primary key references auth.users (id) on delete cascade,
  version bigint not null check (version >= 0),
  entitlements jsonb not null default '[]'::jsonb check (jsonb_typeof(entitlements) = 'array'),
  updated_at timestamptz not null default now()
);
alter table public.gamepro_entitlements enable row level security;
create policy gamepro_entitlements_select_own on public.gamepro_entitlements
  for select to authenticated using (user_id = (select auth.uid()));
revoke insert, update, delete on public.gamepro_entitlements from anon, authenticated;

create or replace function public.gamepro_entitlements_event(_subject text, _data jsonb)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  _iss constant text := 'https://id.gamepro.gg';
  _uid uuid;
  _version bigint;
  _ents jsonb;
  _done int;
begin
  if _subject is null or _subject = '' then raise exception 'SUBJECT_REQUIRED' using errcode = '22023'; end if;
  if coalesce(_data->>'version', '') !~ '^[0-9]{1,19}$' then return jsonb_build_object('result', 'invalid'); end if;
  _version := (_data->>'version')::bigint;
  _ents := case when jsonb_typeof(_data->'entitlements') = 'array' then _data->'entitlements' end;
  if _ents is null or jsonb_array_length(_ents) > 50 then return jsonb_build_object('result', 'invalid'); end if;
  -- Same person resolution as account events: issuer + subject, never e-mail.
  select x.user_id into _uid from (
    select i.user_id from auth.identities i where i.provider = 'custom:gamepro' and i.provider_id = _subject
    union
    select l.user_id from public.identity_links l where l.issuer = _iss and l.subject = _subject) x
  limit 1;
  if _uid is null then return jsonb_build_object('result', 'not_found'); end if;
  insert into public.gamepro_entitlements as g (user_id, version, entitlements, updated_at)
  values (_uid, _version, _ents, now())
  on conflict (user_id) do update
    set version = excluded.version, entitlements = excluded.entitlements, updated_at = now()
    where g.version < excluded.version;
  get diagnostics _done = row_count;
  return jsonb_build_object('result', case when _done > 0 then 'updated' else 'stale' end);
end $$;
revoke execute on function public.gamepro_entitlements_event(text, jsonb) from public, anon, authenticated;
grant execute on function public.gamepro_entitlements_event(text, jsonb) to service_role;

-- For the UI: the signed-in person's current GamePro access here (active or in grace period).
create or replace function public.my_gamepro_access()
returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'active', coalesce(jsonb_array_length(g.entitlements) > 0, false),
    'entitlements', coalesce(g.entitlements, '[]'::jsonb),
    'updated_at', g.updated_at)
  from (select 1) one
  left join public.gamepro_entitlements g on g.user_id = (select auth.uid());
$$;
revoke execute on function public.my_gamepro_access() from public, anon;
grant execute on function public.my_gamepro_access() to authenticated;
