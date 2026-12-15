# CONTINUITY CHECKPOINT — GamePro Academy

Atualizado: 2026-12-15 (sessão 1, parte 3 — construção da plataforma). O estado real (GitHub/Railway/Supabase) prevalece sobre este arquivo.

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

## Plataforma construída (commit 98c0f45)

- API: `/v1/admin/*` (cursos, módulos, aulas em 5 idiomas, duplicar, arquivar, reordenar atômico, estatísticas reais), `/v1/me`; permissões resolvidas no servidor (`user_has_permission`), auditoria em `audit_logs`. 18 testes.
- Web: login/cadastro/recuperação de senha (sem enumeração; redirect `next` só relativo), catálogo com busca e filtros, página do curso, player (vídeo por idioma, texto, anterior/próxima, concluir, retomada da última aula entre dispositivos), política "conteúdo indisponível neste idioma", perfil, painel admin pt-BR (painel, cursos, editor). 13 testes.
- Gates: lint 0, typecheck, 52 testes, build (chunks: index 146 kB, react 254 kB, supabase 229 kB, query 102 kB).

## Limitações conhecidas (não esconder)

- Posição exata do vídeo **não** é salva (iframe sem SDK do player); salva-se a última aula e conclusões.
- Reordenação por botões ↑↓, ainda sem drag-and-drop.
- Sem upload de capa/PDF (R2 criado, endpoint de URL assinada pendente), sem PDF.js, page builder, certificados, quizzes, gamificação.
- Playwright/E2E e Lighthouse ainda não executados.

## Não feito / pendências (próxima ação exata primeiro)

1. **Dono**: instalar a integração GitHub da Cloudflare Pages para a org GameProAcademy (erro 8000011 ao criar o projeto via API) → depois eu crio o projeto `gamepro-academy` (build `pnpm --filter @gamepro/web build`, saída `apps/web/dist`, `VITE_API_URL` = URL Railway).
2. **Dono**: colar `SUPABASE_SECRET_KEY` nas variáveis do serviço `academy-api` (Railway).
3. **Dono**: Supabase → Authentication → URL Configuration: Site URL `https://gamepro-academy.pages.dev`; Redirect URLs `https://gamepro-academy.pages.dev/**`, `https://academy-preview.gamepro.academy/**`. SMTP próprio (support@gamepro.academy) antes de abrir para alunos — o SMTP padrão do Supabase tem limite baixo.
4. Conceder papel `admin` à conta do dono após o cadastro (SQL em `user_roles`).
5. Próximas features: upload R2 (capas/PDF) + PDF.js, page builder, certificados, E2E Playwright.
6. Migração de usuários: planejar depois da plataforma (decisão do dono 2026-12-15).
