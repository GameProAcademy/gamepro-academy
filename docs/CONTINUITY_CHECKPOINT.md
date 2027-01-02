# CONTINUITY CHECKPOINT — GamePro Academy

## Excluir curso de vez — 2027-01-02 (pedido do dono)

- Admin › Cursos (lixeira em cada linha) e no fim do editor do curso. Mostra o que será apagado e pede o slug digitado.
- `GET /v1/admin/courses/:id/usage` e `DELETE /v1/admin/courses/:id/permanent?slug=` exigem `settings.manage` (só o papel admin).
  `DELETE /v1/admin/courses/:id` continua só arquivando.
- Módulos, aulas, quizzes, matrículas e progresso saem por `on delete cascade`. Curso com certificado emitido é recusado (409).
- Sem migration. Arquivos no R2 (capas, áudios, anexos) não são apagados.

## Missão 3.0 — Reformulação LMS (referência Kajabi) — 2026-12-16

Documentos: `docs/KAJABI_LMS_REDESIGN_AUDIT.md` (auditoria e fontes) e `docs/KAJABI_LMS_REDESIGN.md` (decisões, componentes e limitações).

| Item                                       | Estado            | Evidência                                                                                                                                                                                            |
| ------------------------------------------ | ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Biblioteca, Explorar, Meus cursos          | NO AR             | CI #51 (`68f22f7`): quality, secrets, e2e, deploy e smoke ✓; verificado em gamepro.academy logado como admin (1440 e 390 px)                                                                         |
| Página do curso e player Momentum          | NO AR             | idem; vídeo Dailymotion reproduz no novo layout; drawer no mobile                                                                                                                                    |
| Migration `20261216000100_student_library` | aplicada          | `my_library`, `course_quiz_lessons`; teste SQL 9/9 PASS em transação abortada, sem resíduos                                                                                                          |
| API de downloads                           | NO AR             | Railway `b7b02fb2` (commit `68f22f7`, CI verde). Foi preciso deploy pontual: o push foi pulado pelos _watch patterns_ e o `7ca10e0` pelo CI vermelho. `GET /v1/attachments/<id>/url` sem token → 401 |
| E2E de downloads                           | reativado         | guarda temporária aprovada pelo dono em `68f22f7`; removida no commit seguinte, depois que a rota entrou no ar                                                                                       |
| Comentários, auto advance, retomar posição | não implementados | ver as limitações em `KAJABI_LMS_REDESIGN.md` §6                                                                                                                                                     |

**Próximas ações**

- Testar visualmente quiz, certificado emitido e downloads com conteúdo real: a produção tem 0 quizzes, 0 anexos e 0 certificados.
- Decidir sobre os 8 cursos que dependem de vídeos Bunny inexistentes.

Atualizado: 2026-12-15 ~10:45 UTC (Missão Mestre 2.0). O estado real prevalece.
**Fase PRIVADA mantida** (noindex verificado no smoke). DNS, WordPress e recursos do CS2 PRO intocados
(clone de leitura `24fdf40`, `git status` = 0 alterações).

## LANÇAMENTO PÚBLICO — gamepro.academy (2026-12-15 18:02–18:15 UTC, autorizado pelo dono)

| Item                                       | Estado      | Evidência                                                                                                                                                                                                                 |
| ------------------------------------------ | ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| hub.gamepro.academy (WordPress) preservado | OK          | 13:53Z: registro próprio `hub` → `gamepro.academy.cdn.hstgr.net` e curinga `*` → mesmo alvo (antes `*` → apex). Virada do apex só às 18:02Z, após o TTL de 4 h do curinga antigo; hub continua abrindo "Access – GamePro" |
| Apex `gamepro.academy`                     | NO AR       | CNAME → `gamepro-academy.pages.dev` (proxied); domínio do Pages `active` às 18:08:16Z (validação HTTP, certificado Google)                                                                                                |
| `www.gamepro.academy`                      | redireciona | CNAME → pages.dev (proxied) + regra de redirecionamento 301 → `https://gamepro.academy` (preserva caminho e query)                                                                                                        |
| E-mail do domínio                          | intacto     | MX/SPF/DKIM/DMARC da Hostinger não alterados                                                                                                                                                                              |
| Indexação                                  | pública     | `_headers`: noindex só em `*.pages.dev`; smoke CI #44 (b9f6e23): `gamepro.academy 200` sem noindex, pages.dev com noindex                                                                                                 |
| Supabase Auth                              | OK          | `site_url=https://gamepro.academy`; redirects incluem apex e www; templates reaplicados de `b9f6e23` com logo em `https://gamepro.academy/email/…-v2.png`; recuperação de teste 18:09:10Z (`/recover` 200)                |
| API / R2                                   | OK          | `CORS_ORIGINS` e CORS do bucket incluem apex e www                                                                                                                                                                        |
| Acesso                                     | aberto      | `app_settings.access_mode = 'open'`                                                                                                                                                                                       |
| Catálogo                                   | **vazio**   | 0 cursos publicados (1 arquivado); migração do WordPress pendente                                                                                                                                                         |

## Rodada 2026-12-15 ~11:30 UTC (pedido do dono: logo do e-mail, Fase 3, item F, links legais)

| Item                         | Estado                | Evidência                                                                                                                                                                                                                                                                                                                                                                                                        |
| ---------------------------- | --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Logo do e-mail = logo do app | PASS                  | lockup único `components/Brand.tsx` no cabeçalho, auth e e-mails; PNG renderizado do próprio componente (`packages/email/scripts/render-logo.mjs`); 6 templates reaplicados no Supabase a partir de `7b20a2f` (releitura idêntica, logo novo em todos, nenhum outro campo alterado); novo e-mail de recuperação enviado a ia@gamepro.academy 11:29:41Z (`/recover` 200) — **aguarda confirmação visual do dono** |
| Capa do login                | mantida               | `assets/auth/login-cover.jpg`                                                                                                                                                                                                                                                                                                                                                                                    |
| Links legais                 | PASS                  | só `/login` e `/register`, `https://gamepro.network/privacy` e `/terms`, nova aba, `rel=noopener`; E2E garante ausência em `/`, `/courses`, `/forgot-password`, `/reset-password`                                                                                                                                                                                                                                |
| Fase 3                       | PASS (código)         | `7b20a2f`: PageHeader com arte de mapa/HUD em catálogo, perfil, verificação, admin (painel, cursos, páginas); player com faixa de mapa, contador de aula, módulos em HUD; controles no padrão CS2 PRO                                                                                                                                                                                                            |
| Item F                       | PASS (código + banco) | `916bfee`; ver `docs/product/FEATURES_F.md`                                                                                                                                                                                                                                                                                                                                                                      |

## Missão 2.0 — estado

| Item                                        | Estado                                    | Evidência                                                                                                                                                                          |
| ------------------------------------------- | ----------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Publicação pelo CI                          | **PASS**                                  | run #30 `49518833058` (85349cf): quality ✓ secrets ✓ e2e ✓ deploy ✓ smoke ✓; Cloudflare `canonical_deployment` 3d387f08 = commit 85349cf, gatilho `ad_hoc` (wrangler pelo Actions) |
| Falhas anteriores do deploy                 | corrigidas                                | #26/#27 "Unable to locate executable file: pnpm" → 12791a3; #28 `ERR_PNPM_ADDING_TO_ROOT` → 85349cf (Wrangler 4.173.1 fixado na raiz)                                              |
| Deploy automático da Pages                  | desligado (mantido)                       | API: `production_deployments_enabled=false`, `preview=none`; registros `github:push` ficam `queued:idle`                                                                           |
| Concorrência                                | OK                                        | #29 (ccc09a4) detectou que não era o topo de main e **não** publicou                                                                                                               |
| Telas de auth idênticas ao CS2 PRO          | PASS (código + E2E local)                 | `docs/auth/AUTH_SCREENS.md`; commit 11dcb4d (publica no próximo CI verde)                                                                                                          |
| E-mails transacionais (6 × 5 idiomas)       | PASS no código e **aplicado no Supabase** | `packages/email` 13 testes; `docs/email/README.md`                                                                                                                                 |
| Recebimento real do e-mail novo             | **PENDENTE confirmação do dono**          | `/recover` 200 + log sem erro às 10:37Z para `ia@gamepro.academy`                                                                                                                  |
| Migration `signup_profile`                  | aplicada                                  | trigger testado em transação com rollback: nome aparado, locale válido, locale inválido → pt-BR, papel student                                                                     |
| Identidade visual nas demais rotas (Fase 3) | PARTIAL                                   | home/cards/curso/auth com a linguagem CS2; catálogo, aula, perfil, admin e editor ainda com os componentes anteriores                                                              |

## Histórico — Missão Mestre Definitiva (07:20 BRT)

## Auditoria (2026-12-15, Missão Mestre Definitiva)

| Domínio                                                   | Estado                               | Evidência                                                                                                                                                                                                        | Próxima ação                                   |
| --------------------------------------------------------- | ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------- |
| Pages: deploy automático produção/preview                 | PASS (desligados)                    | API: `production_deployments_enabled=false`, `preview_deployment_setting=none`                                                                                                                                   | manter                                         |
| CI/CD gates → deploy                                      | PASS (gating) / BLOCKED (publicação) | `.github/workflows/ci.yml`; run 49510804358: quality ✓ secrets ✓ e2e 32/32 ✓ deploy "Não publicado: secrets CLOUDFLARE_* ausentes"; run 49511528425 (falha simulada): quality ✗ → e2e/deploy/smoke **skipped**   | dono cria os 3 secrets                         |
| Railway Wait for CI                                       | PASS                                 | `get-service-config`: `checkSuites: true`, branch `main`, 7 variáveis                                                                                                                                            | manter                                         |
| E2E aluno real                                            | PASS                                 | 6 testes de conta (desktop + Android) incl. API 403 para aluno                                                                                                                                                   | ampliar fluxos                                 |
| Design system                                             | PARTIAL                              | tokens/fontes confirmados (`docs/DESIGN_SYSTEM_GAMEPRO.md`); aplicado em hero, cards, botões                                                                                                                     | aplicar às demais páginas                      |
| Assets CS2                                                | PASS (fase de desenvolvimento)       | decisão do dono 2026-12-15; 88 arquivos em `apps/web/public/assets/gamepro/`, registro `lib/cs2/assets.ts` + teste de existência; capturas locais 1440/390 sem overflow; fontes Chakra Petch/IBM Plex carregadas | revisar licenças antes do lançamento comercial |
| Templates de e-mail `docs/email/supabase-auth/multilang/` | FEITO na Missão 2.0                  | ver acima                                                                                                                                                                                                        | —                                              |
| Editor visual, quizzes, gamificação, PDF de certificado   | NOT IMPLEMENTED                      | sem código                                                                                                                                                                                                       | implementar                                    |

**Commit publicado na Pages hoje:** `d48c32a` (último deploy por push antes de o dono desligar). Commits posteriores
(`6d64f9a`, `639826f` — novo visual) **não estão no ar** até existirem os secrets da Cloudflare.

## Infraestrutura (verificada)

| Recurso          | Identificador                                                        | Estado                                                                                                                                                                      |
| ---------------- | -------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| GitHub           | `GameProAcademy/gamepro-academy` `main` = `09a52a8`                  | CI #17 verde. **#13–#16 falharam** no `pnpm audit` (pdfjs-dist 5.x, GHSA-hq66-cqwq-w95j) → corrigido em `09a52a8` (6.5.438). #6 falhou no gitleaks → corrigido em `f8cd3ab` |
| Railway API      | projeto `1bb6a336-…` · serviço `academy-api` `91da84db-…` · us-east4 | deploy `c4ee3611` (33beec5) e seguintes SUCCESS; `/ready` → `{"status":"ready","database":true,"storage":true}`                                                             |
| Cloudflare Pages | `gamepro-academy` (Git main)                                         | deploys automáticos por push; URL `https://gamepro-academy.pages.dev`                                                                                                       |
| R2               | `gamepro-academy-private` (ENAM)                                     | privado (r2.dev desativado); CORS: PUT/GET/HEAD só de pages.dev, academy-preview.gamepro.academy, gamepro.academy                                                           |
| Supabase         | `yojkjzrcjmhrzqsfpkwp`                                               | migrations: core_schema, video_providers, open_access, admin_ops, private_launch, certificates                                                                              |

**Lacuna de pipeline: FECHADA** — Pages só publica pelo job `deploy` do CI (gates obrigatórios); Railway com `checkSuites`. Ex.: pdfjs-dist vulnerável ficou
publicado de `5adca19` a `c55eac9` (nenhum PDF existia → sem exposição efetiva). Corrigir: Railway "Wait for CI";
Pages via deploy pelo GitHub Actions após os gates (exige token Cloudflare como secret).

## Banco de dados (testes reais, transação + rollback)

RLS 17/17 · start_course 4/4 · modo privado 6/6 · certificados 7/7 · reordenação atômica OK.
Arquivos: `supabase/tests/{rls_isolation,open_access,private_launch,certificates}.sql`.

## Autenticação e SMTP

- Config verificada (painel + `/auth/v1/settings`): e-mail on, confirmação obrigatória, anônimo off, Site URL pages.dev, redirects pages.dev/** e academy-preview/**.
- **Cadastro + confirmação (SMTP)**: logs de Auth — `user_confirmation_requested` 08:34:52Z → `user_signedup` 08:35:03Z (ia@gamepro.academy). PASS.
- **Login**: `login` 08:43:55Z (sessão admin no navegador). PASS.
- **Recuperação de senha**: disparada pela UI; `user_recovery_requested` 08:46:03Z, sem erro de SMTP. Recebimento e troca de senha **não verificados** (caixa do dono).

## Conta administrativa

`ia@gamepro.academy` = `a70a1358-6da0-4a2c-ae42-df2f2a88bc28` (único usuário do Auth; e-mail confirmado).
Papéis: `admin`, `student`; `user_has_permission` courses.manage e analytics.read = true; incluída em `access_allowlist`; auditado em `audit_logs`.
Validado pela UI em produção: painel com métricas reais, diagnóstico R2, criar curso (POST 201), salvar (PATCH, auditado),
recusa de publicação sem pt-BR publicado (422 com mensagem específica). Curso de homologação `7eaaa646…` está **arquivado**.

## R2 (autoteste real, 2026-12-15T08:48:21Z, botão no painel admin)

PDF e PNG: PUT assinado 200 · assinatura real detectada · GET assinado 200 · **GET sem assinatura 400** · excluídos.
HTML disfarçado de PDF: rejeitado e excluído. Upload pelo navegador do admin (CORS do bucket) **não exercitado** — exige arquivo local.

## Testes automatizados

- Unitários: 70 (shared 22, api 35, web 13). `pnpm verify` = gates da CI (format, lint, typecheck, test, audit, build).
- E2E (GitHub Actions `E2E (preview)`, run 49493217603): 26 passed / 4 skipped (sem secrets de aluno). A suíte de conta agora também exige **403 da API** para token de aluno (cursos, estatísticas, criação, upload, autoteste).

## Bugs encontrados e corrigidos nesta etapa (com evidência)

1. CORS não liberava PATCH/PUT/DELETE → painel não editava (log Railway: só OPTIONS 204, sem PATCH). Corrigido `33beec5` + 3 testes de regressão que falham sem a correção.
2. pdfjs-dist com vulnerabilidade alta → `09a52a8`.

## Funcionalidades

| Funcionalidade                                                                           | Estado                                                                                                                    |
| ---------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Catálogo, curso, player (vídeo por idioma, retomada, progresso), 5 idiomas, modo privado | implementado; E2E público validado                                                                                        |
| Admin cursos/módulos/aulas                                                               | validado parcialmente em produção (curso); módulos/aulas pela UI não exercitados                                          |
| Upload capa/PDF + PDF.js (página salva) + entrega privada de PDF                         | implementado; servidor↔R2 validado; fluxo pelo navegador não exercitado                                                   |
| Certificados (emissão + `/verify/:code`)                                                 | banco 7/7; página pública validada em produção com código inexistente; geração de PDF do certificado **não implementada** |
| Editor visual de páginas                                                                 | **não implementado** (schema `pages/page_translations/page_versions` existe)                                              |
| Quizzes                                                                                  | **não implementado** (sem tabelas)                                                                                        |
| Gamificação, notificações, comentários                                                   | não implementados                                                                                                         |

## Pendências (próxima ação exata primeiro)

0. **Dono**: GitHub → Settings → Secrets → Actions: `CLOUDFLARE_API_TOKEN` (token com permissão _Cloudflare Pages: Edit_ na conta), `CLOUDFLARE_ACCOUNT_ID` (= f518521c9e62f6e4b7d71efe02f6760d), `CLOUDFLARE_PAGES_PROJECT_NAME` (= gamepro-academy). Depois: rodar CI com `deploy=true`.
1. ~~Dono: criar o aluno de teste em Supabase → Authentication → Add user (`e2e-student@gamepro.academy`, "Auto Confirm User") com senha própria, e cadastrar no GitHub (Settings → Secrets → Actions) `E2E_STUDENT_EMAIL` e `E2E_STUDENT_PASSWORD`. Depois: rodar `E2E (preview)` — os 4 testes de conta (incl. 403 da API).
2. **Dono**: concluir o link de recuperação recebido (ou descartá-lo) e confirmar recebimento dos e-mails.
3. Gate de deploy: Railway "Wait for CI" + deploy da Pages pelo Actions.
4. Exercitar no navegador: upload de capa/PDF, módulos/aulas, player com PDF.
5. Editor visual de páginas → quizzes → PDF do certificado → gamificação.
6. Lighthouse, auditoria de segurança formal, advisors após dados reais.
7. Migração de conteúdo e usuários do WordPress (planejamento após a plataforma).

## Próxima fase do roadmap

Fase 7 (editor de páginas: JSON versionado validado no servidor, blocos, preview, versões, 5 idiomas) e
Fase 8 (quizzes: schema + RLS + correção no servidor), seguidas da homologação com contas reais (Fase 11).
