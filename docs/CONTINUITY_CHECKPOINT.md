# CONTINUITY CHECKPOINT — GamePro Academy

Atualizado: 2026-12-15 (sessão 1, parte 2). O estado real (GitHub/Railway/Supabase) prevalece sobre este arquivo.

## Recursos criados

| Recurso                                 | Identificador                                                       | Estado                                           |
| --------------------------------------- | ------------------------------------------------------------------- | ------------------------------------------------ |
| Supabase project `gamepro-academy`      | `yojkjzrcjmhrzqsfpkwp`, org `ppjihrwxaoynmdocpafm`, us-east-1       | ACTIVE_HEALTHY, migration `core_schema` aplicada |
| Railway project `GamePro Academy`       | `1bb6a336-a805-4642-a328-b4fbecf2cb1f`, env production `2087f861-…` | Vazio (sem serviço → sem custo)                  |
| GitHub `GameProAcademy/gamepro-academy` | —                                                                   | **Não criado** (bloqueio, ver pendências)        |

Nenhum recurso do CS2 PRO (Railway aa2176ec, 6499df1e, dffd5add; Lovable) foi lido além da listagem ou alterado.

## Feito e testado (evidência)

- `pnpm format:check`, `lint` (0 warnings), `typecheck` (3 pacotes), `test` (31 testes: shared 16, api 8, web 7), `build` (api + web), `pnpm audit --prod` sem vulnerabilidades.
- RLS: `supabase/tests/rls_isolation.sql` → 17/17 pass no banco real (transação com rollback).
- Nota: o SQL aplicado no Supabase é o do arquivo sem os comentários; DDL idêntico.

## Não feito / pendências (próxima ação exata primeiro)

1. Escrever o importador WordPress→Academy seguindo docs/migration/MIGRATION_MAPPING.md (decisões do dono já tomadas: BR base, tudo para Dailymotion, acesso aberto a contas verificadas).
2. `SUPABASE_SECRET_KEY` precisa ser colada pelo dono nas variáveis do Railway (o conector só expõe chaves públicas).
3. Serviço API no Railway conectado ao repo + variáveis (`SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `CORS_ORIGINS`).
4. Cloudflare Pages `gamepro-academy` (apps/web) + `academy-preview.gamepro.academy` (CNAME na Hostinger do dono).
5. Fase 3+: módulos API (cursos/módulos/aulas/matrículas CRUD, uploads R2, page builder), área do aluno, admin pt-BR, player, PDF.js.
6. Migração WordPress: auditoria feita (121 cursos publicados = ~25 por idioma, 309 módulos, 2.216 aulas); importador ainda não escrito.
