# Telas de autenticação — GamePro Academy (Missão 2.0)

Referência: CS2 PRO `GameProAcademy/cs2-pro-hub@24fdf40` (somente leitura) — `src/routes/login.tsx`,
`register.tsx`, `reset-password.tsx`, `src/components/layout/AuthLayout.tsx`, `components/ui/password-input.tsx`,
`lib/passwordStrength.ts`; telas ao vivo `https://gamepro.network/login` e `/register` (só visualizadas).

Implementação: `apps/web/src/components/auth/AuthKit.tsx` + `apps/web/src/pages/AuthPages.tsx`.
Textos: namespace `cs2auth.*` nos 5 idiomas (copiados do CS2 PRO; 3 frases de produto adaptadas à Academy:
`login_subtitle`, `register_subtitle`, `brand_tagline`; mínimo de senha 8).

| Rota               | Comportamento                                                                                                                                                                                                                  |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `/login`           | Layout dividido (cartão + capa), mostrar/ocultar senha, validação de e-mail antes da requisição, erro genérico (sem enumeração), `?next=` só caminhos relativos (`safeNext`), modo "Esqueci minha senha" no mesmo cartão       |
| `/forgot-password` | Abre `/login` no modo recuperação; resposta idêntica para qualquer e-mail; 429 mostra erro genérico                                                                                                                            |
| `/register`        | Nome, nickname, e-mail, senha + confirmação lado a lado, medidor de força ao vivo, aviso de senhas diferentes; grava `display_name`/`nickname`/`locale` nos metadados → perfil (migration `20261215000700_signup_profile.sql`) |
| `/signup`          | Redireciona para `/register` (links antigos)                                                                                                                                                                                   |
| `/reset-password`  | Sessão de recuperação detectada (getSession + onAuthStateChange); sem sessão → "link inválido ou expirado" + atalho para pedir outro                                                                                           |

Sessão/Auth: exclusivamente o Supabase da Academy (`yojkjzrcjmhrzqsfpkwp`). Nenhum endpoint, token, cookie ou callback do CS2 PRO.

## Diferenças intencionais em relação ao CS2 PRO

Recursos que existem só no CS2 PRO e **não** foram trazidos (não existem na Academy): login/cadastro FACEIT,
Turnstile, etapa MFA, precheck de ciclo de vida da conta, campos opcionais (país/nível/plataforma/objetivo),
consentimento de marketing/termos e links legais (a Academy ainda não tem páginas legais). Seletor de idioma:
mantém as bandeiras SVG da Academy (exigência anterior, coberta por E2E) em vez do globo compacto.
Mínimo de senha 8 (CS2 PRO: 6). Link "Criar conta" abaixo do cartão de login (o CS2 PRO não tem; sem ele não haveria
caminho para o cadastro na Academy).

## Evidência

- Capturas locais 1440 px e 390 px (login, cadastro, redefinição) — build de produção com env pública.
- E2E `e2e/public.spec.ts` "auth screens follow the CS2 PRO layout and behaviour" (redirect /signup, layout,
  alternância de tipo, medidor, divergência, validação, link inválido) + overflow 0 em 7 larguras para /login,
  /register, /reset-password: 28/28 local (desktop + Android).
