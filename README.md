# GamePro Academy

Plataforma educacional independente do ecossistema GamePro. Monorepo pnpm:

| Caminho               | Conteúdo                                                       |
| --------------------- | -------------------------------------------------------------- |
| `apps/web`            | Frontend React + Vite + Tailwind (Cloudflare Pages), 5 idiomas |
| `apps/api`            | API Fastify + Zod (Railway, projeto **GamePro Academy**)       |
| `packages/shared`     | Contratos compartilhados (locales, parsers de vídeo)           |
| `supabase/migrations` | Schema versionado (projeto Supabase `yojkjzrcjmhrzqsfpkwp`)    |
| `supabase/tests`      | Testes de isolamento RLS                                       |
| `docs/`               | Auditoria, arquitetura, operação, checkpoint de continuidade   |

Gates locais (os mesmos da CI): `pnpm format:check && pnpm lint && pnpm typecheck && pnpm test && pnpm build`.

Comece qualquer sessão por [`docs/CONTINUITY_CHECKPOINT.md`](docs/CONTINUITY_CHECKPOINT.md).
