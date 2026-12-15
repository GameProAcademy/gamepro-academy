# Arquitetura — GamePro Academy

## Visão geral

```
Navegador ──► Cloudflare Pages (apps/web, SPA React)
   │                 │
   │  Supabase Auth  │  leituras do aluno (RLS)  ┌──────────────────────────┐
   ├────────────────►├──────────────────────────►│ Supabase yojkjzrcjmhrz…   │
   │                 │                           │ Postgres + Auth (us-east-1)│
   │  JWT Bearer     ▼                           └──────────────────────────┘
   └──────────► Railway "GamePro Academy" (apps/api, Fastify) ──► Supabase (secret key)
                                       └──► Cloudflare R2 (URLs assinadas; pendente ativação)
```

## Decisões (ADR resumido)

| #   | Decisão                                                                  | Motivo                                                                                                                                                |
| --- | ------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Região Supabase **us-east-1**                                            | Railway roda nos EUA; API↔DB no mesmo continente evita ~120 ms por query. Latência aluno→API é 1 RTT por chamada, não por query.                      |
| 2   | **Escritas privilegiadas só pela API** (secret key)                      | Missão exige validar operações privilegiadas no backend e não confiar em roles do frontend. Clientes têm apenas políticas de leitura própria/pública. |
| 3   | Progresso via RPC `save_lesson_progress`                                 | Verifica matrícula, é idempotente (`client_seq` monotônico ignora replays/escritas atrasadas) e grava última aula.                                    |
| 4   | Traduções como linhas `*_translations` (PK entidade+locale) com `status` | Um conteúdo principal com 5 versões; idioma ausente ≠ fallback silencioso (i18next `fallbackLng: false`).                                             |
| 5   | Vídeo = `provider` + `video_id` validados                                | Nunca HTML de embed; parsers por provedor em `packages/shared/src/video.ts`, CSP limita `frame-src` aos players oficiais.                             |
| 6   | Identidade separada de autorização                                       | `profiles` (identidade local), `identity_links` (issuer+subject OIDC futuro), `user_roles`/`role_permissions` (RBAC). SSO real não implementado.      |
| 7   | Page builder salva JSON versionado (`page_versions`)                     | Sem JS arbitrário; validação de blocos na API (a implementar).                                                                                        |
| 8   | Bandeiras = SVG locais                                                   | Emojis de bandeira não renderizam no Windows.                                                                                                         |

## Tabelas (migration `20261215000100_core_schema.sql`)

profiles, identity_links, roles, permissions, role_permissions, user_roles, categories, courses,
course_categories, course_translations, modules, module_translations, lessons, lesson_translations,
lesson_attachments, enrollments, lesson_progress, favorites, certificates, pages, page_translations,
page_versions, audit_logs, app_settings + view `course_progress` (security_invoker) + RPCs
`save_lesson_progress`, `verify_certificate`.

Ainda não criadas (próximas migrations): quizzes*, achievements*, notifications, certificate_verifications
(coberta por `verify_certificate`), page_blocks (blocos vivem no JSON da versão).

## Supabase advisors (2026-12-15) — todos intencionais

- `rls_enabled_no_policy` em app_settings, audit_logs, identity_links, permissions, role_permissions → acesso só server-side.
- SECURITY DEFINER executável: `verify_certificate` (validação pública por código) e `save_lesson_progress` (autenticado, checa matrícula).
- `unused_index` ×18 → banco vazio.
