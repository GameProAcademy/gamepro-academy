-- Sign-up form (CS2 PRO-identical /register) sends display_name and locale in user metadata.
-- The profile takes them on creation; anything invalid is ignored (never blocks the sign-up).
create or replace function private.handle_new_user()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_name text := nullif(left(btrim(coalesce(new.raw_user_meta_data ->> 'display_name', '')), 80), '');
  v_locale text := new.raw_user_meta_data ->> 'locale';
begin
  insert into public.profiles (id, display_name, preferred_locale)
  values (
    new.id,
    v_name,
    case when v_locale in ('pt-BR', 'en', 'es', 'fr', 'pt-PT') then v_locale::public.locale_code else 'pt-BR' end
  )
  on conflict do nothing;
  insert into public.user_roles (user_id, role_key) values (new.id, 'student') on conflict do nothing;
  return new;
end;
$$;
