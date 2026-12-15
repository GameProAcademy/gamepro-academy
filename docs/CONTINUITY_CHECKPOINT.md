# CONTINUITY CHECKPOINT — GamePro Academy

Atualizado: 2026-12-15 ~05:30 BRT (sessão 1, parte 4). O estado real (GitHub/Railway/Supabase/Cloudflare) prevalece.
**Plataforma em fase PRIVADA**: não divulgada, `noindex`, `access_mode = private`. DNS do domínio principal **não** foi alterado.

## Estado real dos recursos

| Recurso           | Identificador                                                                                           | Estado verificado                                                                                                                                                                                                                                                                                                                   |
| ----------------- | ------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GitHub            | `GameProAcademy/gamepro-academy` (público)                                                              | `main` = `f8cd3ab`+; CI #1–#5 e #7–#10 verdes; **#6 (98c0f45) falhou no gitleaks** (chave publishable em `apps/web/.env.production`) → corrigido em `f8cd3ab` (arquivo removido, valores na Pages, exceção única em `.gitleaksignore`)                                                                                              |
| E2E               | workflow `E2E (preview)`, run 49493217603 (commit 8c772f7)                                              | **26 passed, 4 skipped** (desktop Chrome + Pixel 7); os 4 pulados exigem secrets `E2E_STUDENT_EMAIL/PASSWORD`                                                                                                                                                                                                                       |
| Railway           | projeto `GamePro Academy` `1bb6a336-…`, serviço `academy-api` `91da84db-…`, env production `2087f861-…` | deploy `06e49c8e` SUCCESS em `us-east4`; `/health` → `{"status":"ok"}`; `/ready` → `{"status":"ready","database":true}` (consulta real ao Supabase com a secret key)                                                                                                                                                                |
| Railway variáveis | NODE_ENV, CORS_ORIGINS, SUPABASE_URL, SUPABASE_SECRET_KEY (dono)                                        | CORS_ORIGINS = pages.dev, academy-preview.gamepro.academy, gamepro.academy. **Teste real**: fetch da origem pages.dev → 200; da origem hub.gamepro.academy → bloqueado                                                                                                                                                              |
| Railway R2        | `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`                                             | **ausentes** → uploads respondem 503 `storage_not_configured`                                                                                                                                                                                                                                                                       |
| Supabase          | `yojkjzrcjmhrzqsfpkwp` (org GamePro, us-east-1)                                                         | migrations: core_schema, video_providers, open_access, admin_ops, private_launch. Auth: e-mail on, confirm email on, anônimo off, signup on; Site URL `https://gamepro-academy.pages.dev`; Redirect `https://gamepro-academy.pages.dev/**`, `https://academy-preview.gamepro.academy/**` (lidos no painel e em `/auth/v1/settings`) |
| Cloudflare Pages  | projeto `gamepro-academy`, Git `GameProAcademy/gamepro-academy@main`                                    | deploy `741f430f` (f8cd3ab) success; build `pnpm --filter @gamepro/web build` → `apps/web/dist`; env VITE_API_URL, VITE_SUPABASE_URL, VITE_SUPABASE_PUBLISHABLE_KEY                                                                                                                                                                 |
| Cloudflare R2     | bucket `gamepro-academy-private` (ENAM)                                                                 | privado; sem domínio público                                                                                                                                                                                                                                                                                                        |
| CS2 PRO           | Railway aa2176ec/6499df1e/dffd5add, Lovable                                                             | **não tocados** (apenas listados na Fase 0)                                                                                                                                                                                                                                                                                         |

## Validado com evidência

- Banco (transação + rollback): RLS 17/17, start_course 4/4 (modo open), modo privado 6/6, reordenação atômica.
- Gates locais e CI: format, lint (0), typecheck (3 pacotes + e2e), testes unitários 63 (shared 21, api 29, web 13), build, `pnpm audit --prod`.
- E2E na prévia publicada: 5 idiomas com bandeiras SVG e persistência, rotas protegidas, erro genérico no login (chamada real ao Supabase Auth), recuperação sem enumeração, open redirect, sem overflow em 1920/1440/1366/1024/768/390/360, cabeçalhos noindex/XFO.

## Implementado mas NÃO validado ponta a ponta

- Cadastro → e-mail de confirmação → login; recuperação de senha completa (dependem de caixa de entrada; ver `docs/qa/AUTH_TEST_PLAN.md`).
- Painel admin salvando cursos/módulos/aulas em produção (requer conta com papel admin).
- Player com vídeo real (nenhum curso publicado ainda).
- Uploads R2 / PDF privado (`/v1/admin/uploads`, `/uploads/confirm`, `/v1/lessons/:id/pdf`): testes unitários 11/11, sem credenciais R2 no Railway.

## Pendências (próxima ação exata primeiro)

1. **SMTP (aguardando dono)** — dados necessários listados no relatório da sessão; configurar em Supabase → Authentication → Emails → SMTP Settings.
2. **R2 (dono)**: Cloudflare → R2 → Manage API Tokens → token "Object Read & Write" restrito ao bucket `gamepro-academy-private`; colar no Railway `academy-api`: `R2_ACCOUNT_ID` (= f518521c9e62f6e4b7d71efe02f6760d), `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`. Depois: CORS do bucket para PUT a partir de pages.dev.
3. Conta admin do dono: após cadastro e confirmação, `insert into user_roles (user_id, role_key) values ('<id>', 'admin')` + incluir e-mail em `access_allowlist`.
4. Conta de teste E2E confirmada + secrets `E2E_STUDENT_EMAIL/PASSWORD` no GitHub.
5. Frontend: upload de capa/PDF no editor + leitor PDF.js; page builder; certificados; quizzes; gamificação.
6. Lighthouse e auditoria de segurança formal; Supabase advisors após dados reais.
7. Migração de usuários: planejar após a plataforma (decisão do dono).
8. Subdomínio `academy-preview.gamepro.academy`: exige CNAME na Hostinger (conta do dono) — não feito; raiz `gamepro.academy` intocada.
