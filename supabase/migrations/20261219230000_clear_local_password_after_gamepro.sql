-- Uma senha só, a do GamePro ID (decisão do dono, 19/12/2026). A senha local da Academy ainda serve
-- para uma coisa: no PRIMEIRO acesso ao GamePro ID, o Core confere a senha antiga do aluno contra esta
-- base (prova de posse) e grava o hash dele. Depois disso ela não serve mais para nada.
-- Quando o aluno entra na Academy pelo GamePro ID (a identidade custom:gamepro é atualizada pelo Auth),
-- a senha local é apagada. Exceção: a conta dos testes automáticos (E2E), que entra por senha.
-- Nunca bloqueia o login: qualquer erro aqui é engolido.
create or replace function public.clear_local_password_after_gamepro()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  begin
    update auth.users u
       set encrypted_password = '', updated_at = now()
     where u.id = new.user_id
       and coalesce(u.encrypted_password, '') <> ''
       and lower(coalesce(u.email, '')) <> 'teste@gamepro.gg';
  exception when others then
    null;
  end;
  return new;
end $$;
revoke all on function public.clear_local_password_after_gamepro() from public, anon, authenticated;

drop trigger if exists clear_local_password_after_gamepro on auth.identities;
create trigger clear_local_password_after_gamepro
  after update on auth.identities
  for each row
  when (new.provider = 'custom:gamepro')
  execute function public.clear_local_password_after_gamepro();

-- Quem já entrou pelo GamePro ID até agora.
update auth.users u
   set encrypted_password = '', updated_at = now()
 where coalesce(u.encrypted_password, '') <> ''
   and lower(coalesce(u.email, '')) <> 'teste@gamepro.gg'
   and exists (select 1 from auth.identities i
                where i.user_id = u.id and i.provider = 'custom:gamepro'
                  and i.updated_at > i.created_at);
