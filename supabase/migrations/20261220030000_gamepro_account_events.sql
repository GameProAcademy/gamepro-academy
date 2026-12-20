-- GamePro ID → Academy: avisos de conta (20/12/2026).
--
-- O GamePro ID (https://id.gamepro.gg) envia avisos assinados (JWT RS256, typ gamepro-event+jwt,
-- aud = academy) para POST /v1/identity/events. Depois de verificar a assinatura, a API chama
-- public.gamepro_account_event, que só o service_role executa. A pessoa é achada por emissor +
-- subject, nunca por e-mail. Nenhum e-mail é enviado.
--
--   account.provision  → cria o usuário sem senha (e-mail confirmado pelo GamePro ID), a identidade
--                        custom:gamepro e o vínculo; e-mail de outra conta = 'conflict' (nada é unido).
--   account.deactivate → student_admin inactive (encerra as sessões), motivo marcado como pedido do titular.
--   account.reactivate → volta a active, só se quem inativou foi o próprio titular.
--   account.delete     → apaga o usuário (perfil, matrículas, progresso, certificados vão junto).
--                        Quem tem papel além de aluno (admin, instrutor) não é apagado: 'blocked'.
--
-- Rollback: drop function public.gamepro_account_event(text, text, jsonb).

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
    insert into public.identity_links (user_id, issuer, subject) values (_uid, _iss, _subject)
    on conflict (issuer, subject) do nothing;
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
