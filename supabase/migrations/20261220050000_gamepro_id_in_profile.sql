-- GamePro ID universal na Academy (20/12/2026): o ID público de 6 caracteres do GamePro ID (o mesmo
-- em todas as plataformas) fica no vínculo e aparece no perfil do aluno. Chega no aviso de conta do
-- GamePro ID (`gamepro_id`), que também atualiza vínculos antigos. Aditiva.
alter table public.identity_links add column if not exists gamepro_id text
  check (gamepro_id is null or gamepro_id ~ '^[A-Za-z0-9]{6}$');
create unique index if not exists identity_links_gamepro_id_key
  on public.identity_links (gamepro_id) where gamepro_id is not null;

-- O próprio aluno lê só o seu ID (identity_links não tem política de leitura para alunos).
create or replace function public.my_gamepro_id()
returns text language sql stable security definer set search_path = '' as $$
  select l.gamepro_id from public.identity_links l
   where l.user_id = auth.uid() and l.issuer = 'https://id.gamepro.gg' and l.gamepro_id is not null
   limit 1
$$;
revoke all on function public.my_gamepro_id() from public, anon;
grant execute on function public.my_gamepro_id() to authenticated;

create or replace function public.gamepro_account_event(_type text, _subject text, _data jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  _iss constant text := 'https://id.gamepro.gg';
  _by_user constant text := 'GamePro ID: pedido do titular';
  _uid uuid;
  _email text := lower(btrim(coalesce(_data->>'email', '')));
  _name text := nullif(left(btrim(coalesce(_data->>'name', '')), 80), '');
  _locale text := coalesce(_data->>'locale', 'pt-BR');
  _status text;
  _reason text;
  _created boolean := false;
  _gpid text := case when _data->>'gamepro_id' ~ '^[A-Za-z0-9]{6}$' then _data->>'gamepro_id' end;
begin
  if _subject is null or _subject = '' then raise exception 'SUBJECT_REQUIRED' using errcode = '22023'; end if;
  select x.user_id into _uid from (
    select i.user_id from auth.identities i where i.provider = 'custom:gamepro' and i.provider_id = _subject
    union
    select l.user_id from public.identity_links l where l.issuer = _iss and l.subject = _subject) x
  limit 1;

  if _type = 'account.provision' then
    if _uid is null then
      if _email = '' then return jsonb_build_object('result', 'invalid'); end if;
      if exists (select 1 from auth.users where lower(email) = _email) then
        return jsonb_build_object('result', 'conflict');
      end if;
      _uid := gen_random_uuid();
      insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
                              raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
                              confirmation_token, recovery_token, email_change_token_new, email_change,
                              email_change_token_current, reauthentication_token, phone_change, phone_change_token)
      values ('00000000-0000-0000-0000-000000000000', _uid, 'authenticated', 'authenticated', _email, '', now(),
              jsonb_build_object('provider', 'custom:gamepro', 'providers', jsonb_build_array('custom:gamepro')),
              jsonb_build_object('display_name', _name, 'name', _name, 'locale', _locale),
              now(), now(), '', '', '', '', '', '', '', '');
      _created := true;
    end if;
    insert into auth.identities (provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
    values (_subject, _uid,
            jsonb_build_object('sub', _subject, 'iss', _iss, 'email', _email,
                               'email_verified', coalesce((_data->>'email_verified')::boolean, false),
                               'name', coalesce(_name, ''), 'provider_id', _subject),
            'custom:gamepro', null, now(), now())
    on conflict (provider_id, provider) do nothing;
    insert into public.identity_links (user_id, issuer, subject, gamepro_id) values (_uid, _iss, _subject, _gpid)
    on conflict (issuer, subject) do update
      set gamepro_id = coalesce(excluded.gamepro_id, public.identity_links.gamepro_id);
    return jsonb_build_object('result', case when _created then 'created' else 'already_linked' end);
  end if;

  if _uid is null then return jsonb_build_object('result', 'not_found'); end if;
  select s.status, s.status_reason into _status, _reason from public.student_admin s where s.user_id = _uid;

  if _type = 'account.deactivate' then
    if coalesce(_status, 'active') = 'active' then
      perform public.admin_set_student_status(_uid, 'inactive', _by_user, null);
    end if;
    delete from auth.sessions where user_id = _uid;
    return jsonb_build_object('result', 'inactive');
  end if;

  if _type = 'account.reactivate' then
    if coalesce(_status, 'active') = 'active' then return jsonb_build_object('result', 'active'); end if;
    -- Só desfaz o que o próprio titular fez; inativação pela administração fica.
    if _reason is distinct from _by_user then return jsonb_build_object('result', 'admin_blocked'); end if;
    perform public.admin_set_student_status(_uid, 'active', _by_user, null);
    return jsonb_build_object('result', 'active');
  end if;

  if _type = 'account.delete' then
    if exists (select 1 from public.user_roles r where r.user_id = _uid and r.role_key <> 'student') then
      return jsonb_build_object('result', 'blocked', 'blockers', jsonb_build_array('STAFF_ROLE'));
    end if;
    delete from auth.users where id = _uid;
    return jsonb_build_object('result', 'deleted');
  end if;

  return jsonb_build_object('result', 'unsupported');
end $$;
revoke all on function public.gamepro_account_event(text, text, jsonb) from public, anon, authenticated;
grant execute on function public.gamepro_account_event(text, text, jsonb) to service_role;
