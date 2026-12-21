-- Missão 4.0 (2026-12-21) — Pagamento Global — Liga/Desliga, Academy side. Additive.
-- The GamePro Core is the single source of the commercial mode. It sends a signed `commercial.mode` event
-- (`payment_mode` free|paid, monotonic `version`); this function mirrors it into app_settings.access_mode:
--   free → 'open'    (everybody studies for free through the global free mode; no fake subscription)
--   paid → 'gamepro' (courses require an active GamePro Pass; staff keep access)
-- Older versions are ignored. Progress, certificates and accounts are never touched.
insert into public.app_settings (key, value) values ('core_mode_version', '"0"'::jsonb)
on conflict (key) do nothing;

create or replace function public.gamepro_commercial_mode_event(_data jsonb)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  _mode text := _data->>'payment_mode';
  _version text := _data->>'version';
  _current bigint;
begin
  if _mode not in ('free', 'paid') or coalesce(_version, '') !~ '^[0-9]{1,19}$' then
    return jsonb_build_object('result', 'invalid');
  end if;
  select (value #>> '{}')::bigint into _current from public.app_settings
   where key = 'core_mode_version' for update;
  if _current is not null and _current >= _version::bigint then
    return jsonb_build_object('result', 'stale');
  end if;
  insert into public.app_settings (key, value, updated_at) values ('core_mode_version', to_jsonb(_version), now())
  on conflict (key) do update set value = excluded.value, updated_at = now();
  insert into public.app_settings (key, value, updated_at)
  values ('access_mode', to_jsonb(case when _mode = 'free' then 'open' else 'gamepro' end), now())
  on conflict (key) do update set value = excluded.value, updated_at = now();
  return jsonb_build_object('result', 'updated', 'access_mode', public.academy_mode());
end $$;
revoke execute on function public.gamepro_commercial_mode_event(jsonb) from public, anon, authenticated;
grant execute on function public.gamepro_commercial_mode_event(jsonb) to service_role;
