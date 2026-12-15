# Plano de testes de autenticação

Ambiente: https://gamepro-academy.pages.dev (privado: `access_mode = private`, `noindex`).
Supabase `yojkjzrcjmhrzqsfpkwp` — Auth: e-mail habilitado, **Confirm email = on**, cadastro anônimo off,
Site URL `https://gamepro-academy.pages.dev`, Redirect URLs `https://gamepro-academy.pages.dev/**`,
`https://academy-preview.gamepro.academy/**` (verificado no painel em 2026-12-15).

## Automatizado

| Suíte                  | Onde roda                                        | Cobre                                                                                                                                                                                        | Estado                           |
| ---------------------- | ------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------- |
| `e2e/public.spec.ts`   | GitHub Actions `E2E (preview)`                   | 5 idiomas + bandeiras SVG + persistência; redirect de rotas protegidas; erro genérico no login; resposta igual na recuperação; open redirect; overflow em 7 larguras; cabeçalhos noindex/XFO | escrito, **não executado ainda** |
| `e2e/account.spec.ts`  | idem, exige secrets `E2E_STUDENT_EMAIL/PASSWORD` | login, sessão após reload, logout, aluno sem acesso ao admin                                                                                                                                 | escrito, pula sem secrets        |
| `supabase/tests/*.sql` | banco real (rollback)                            | RLS 17/17, start_course 4/4, modo privado 6/6                                                                                                                                                | executado 2026-12-15             |

O workspace de desenvolvimento não alcança `pages.dev`/`supabase.co` (proxy), por isso o E2E roda na CI.

## Manual (exige caixa de entrada real) — ainda não executado

| #   | Passo                                               | Esperado                                                 |
| --- | --------------------------------------------------- | -------------------------------------------------------- |
| A1  | `/signup` com e-mail novo + senha ≥ 8               | mensagem "Conta criada!…"; e-mail de confirmação chega   |
| A2  | Tentar login antes de confirmar                     | erro genérico (Supabase recusa e-mail não confirmado)    |
| A3  | Clicar no link do e-mail                            | volta para `/login` em pages.dev (não localhost)         |
| A4  | Login                                               | home com sessão; ícones de perfil/sair                   |
| A5  | Abrir curso publicado sem estar na lista de acesso  | aviso "Acesso antecipado", sem aulas                     |
| A6  | Incluir o e-mail em `access_allowlist` e recarregar | botão "Começar curso" e player funcionam                 |
| R1  | `/forgot-password` com e-mail existente             | mesma mensagem que para e-mail inexistente; e-mail chega |
| R2  | Link do e-mail → `/reset-password`                  | definir nova senha; "Senha atualizada."                  |
| R3  | Login com a senha nova / antiga                     | nova funciona, antiga falha                              |

Bloqueio conhecido: sem SMTP próprio o Supabase usa o remetente padrão, com limite baixo de envio
por hora e possível spam — por isso A1/R1 dependem da configuração SMTP (ver CONTINUITY_CHECKPOINT).
