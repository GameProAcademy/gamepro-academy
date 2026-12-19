-- GamePro ID (id.gamepro.gg): ligação das contas da Academy à identidade global.
-- identity_links já existe em produção (criada na migração das contas em 19/12/2026); aqui fica
-- registrada de forma idempotente. A ligação é sempre por emissor + subject, nunca por e-mail.
create table if not exists public.identity_links (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  issuer text not null,
  subject text not null,
  created_at timestamptz not null default now(),
  unique (issuer, subject)
);
alter table public.identity_links enable row level security;

-- Back-channel logout: encerra todas as sessões locais da pessoa (os refresh tokens vão junto).
-- Só o servidor (service_role) chama.
create or replace function public.gamepro_revoke_sessions_by_subject(_subject text)
returns integer language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  delete from auth.sessions s
   where s.user_id in (
     select i.user_id from auth.identities i
      where i.provider = 'custom:gamepro' and i.provider_id = _subject
     union
     select l.user_id from public.identity_links l
      where l.issuer = 'https://id.gamepro.gg' and l.subject = _subject);
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public.gamepro_revoke_sessions_by_subject(text) from public, anon, authenticated;
grant execute on function public.gamepro_revoke_sessions_by_subject(text) to service_role;
