# E-mails transacionais — GamePro Academy

Origem: templates do CS2 PRO (`GameProAcademy/cs2-pro-hub@24fdf40`, `src/lib/email/` — tema, layout, componentes,
locale e a família de autenticação de `email.templates.ts`), copiados para `packages/email` **sem alteração visual**.

Diferenças em relação ao original (únicas):

1. Cabeçalho: logotipo em texto "GAMEPRO / CS2 PRO INSIGHTS" → imagem do **mesmo lockup do app** (símbolo + GAMEPRO /
   ACADEMY, componente `apps/web/src/components/Brand.tsx`), renderizado em 3x por `packages/email/scripts/render-logo.mjs`
   (`apps/web/public/email/gamepro-academy-logo.png`, 417×156, exibido a 139×52).
2. Texto operacional: "CS2 PRO INSIGHTS / analisar suas partidas" → "GamePro Academy / seus cursos" (5 idiomas).

## Inventário de eventos (2026-12-15)

| Evento                  | Quem dispara                                                | Serviço                                    | Template           | Idiomas |
| ----------------------- | ----------------------------------------------------------- | ------------------------------------------ | ------------------ | ------- |
| Confirmação de cadastro | `supabase.auth.signUp` (`apps/web/src/pages/AuthPages.tsx`) | Supabase Auth + SMTP configurado pelo dono | `confirm_signup`   | 5       |
| Recuperação de senha    | `resetPasswordForEmail`                                     | idem                                       | `recovery`         | 5       |
| Magic link              | não usado pela UI (template preparado)                      | idem                                       | `magic_link`       | 5       |
| Convite                 | não usado (template preparado)                              | idem                                       | `invite`           | 5       |
| Troca de e-mail         | não exposto na UI (template preparado)                      | idem                                       | `email_change`     | 5       |
| Reautenticação          | não usado (template preparado)                              | idem                                       | `reauthentication` | 5       |

Eventos de plataforma (matrícula, conclusão, certificado, avisos administrativos): **não existe envio** na Academy
hoje (sem transporte nem disparo). Não foram criados e-mails para eventos inexistentes.

Idioma: os templates trocam pelo metadado `locale` do usuário (`{{ if eq .Data.locale "en" }}…{{ else }}pt-BR`).
O cadastro grava `options.data.locale = i18n.language`.

## Regenerar

`pnpm --filter @gamepro/email export:auth` → `docs/email/supabase-auth/multilang/*.html|subject.txt` e
`docs/email/preview/*.<locale>.html`. Não editar o HTML à mão.

## Aplicado no provedor (2026-12-15 10:36Z)

Supabase Auth do projeto `yojkjzrcjmhrzqsfpkwp`, via Management API (sessão do dashboard do dono), a partir dos
arquivos do commit `11dcb4d`: `mailer_subjects_*` e `mailer_templates_*_content` de confirmation, magic_link, invite,
recovery, email_change e reauthentication. Releitura: os 12 campos idênticos ao enviado; logo presente nos 6 HTML;
nenhuma ocorrência de "CS2 PRO", "INSIGHTS" ou "gamepro.network"; site_url, SMTP, autoconfirm, redirects e rate limit
inalterados. Notificações de segurança do Supabase (senha/e-mail alterados, MFA etc.) **não** foram alteradas nem ativadas.

Teste de envio: recuperação solicitada para a conta de teste do dono `ia@gamepro.academy` em 10:37:00Z —
`/recover` 200, log `user_recovery_requested` sem erro de SMTP. **Recebimento na caixa e renderização no cliente
de e-mail dependem de confirmação do dono** (não há acesso à caixa). Logo público confirmado em
`https://gamepro-academy.pages.dev/email/gamepro-logo.png` (659×142). **Substituído em 2026-12-15 11:xxZ** pelo lockup do app (o dono apontou que o logo não era idêntico ao do app).

## Correção do logo (2026-12-15 ~11:55 UTC, pedido do dono)

O dono recebeu o e-mail com o lockup de símbolo e apontou que o logo do app é a **imagem do logo GamePro
(`apps/web/public/gamepro-logo.png`) com "ACADEMY" ao lado em verde lima**. `components/Brand.tsx` voltou a esse
lockup (cabeçalho, telas de auth) e o PNG do e-mail foi renderizado de novo a partir dele (684×120 @3x, exibido 228×40).
