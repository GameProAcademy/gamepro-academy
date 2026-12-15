# E-mails transacionais — GamePro Academy

Origem: templates do CS2 PRO (`GameProAcademy/cs2-pro-hub@24fdf40`, `src/lib/email/` — tema, layout, componentes,
locale e a família de autenticação de `email.templates.ts`), copiados para `packages/email` **sem alteração visual**.

Diferenças em relação ao original (únicas):

1. Cabeçalho: logotipo em texto "GAMEPRO / CS2 PRO INSIGHTS" → imagem oficial do logo GamePro + rótulo "ACADEMY"
   (`packages/email/src/email.brand.ts`, imagem em `apps/web/public/email/gamepro-logo.png`, 659×142, exibida a 164 px).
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
