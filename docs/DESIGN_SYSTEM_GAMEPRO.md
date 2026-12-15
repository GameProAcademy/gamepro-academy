# Design System GamePro — Academy

Fonte de verdade da implementação: `apps/web/src/index.css` (tokens `@theme`, utilitários, motion).
Referência consultada **somente leitura**: `GameProAcademy/cs2-pro-hub` no commit `24fdf40` (clone raso local, sem push).

## 1. Evidências (confirmado)

| Item                       | Valor                                                                                                                                                             | Evidência                                                                                                                          |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| Fonte de títulos           | Chakra Petch (400–700)                                                                                                                                            | `cs2-pro-hub/src/styles.css:22` (`--font-display`); `src/routes/__root.tsx:117` carrega `family=Chakra+Petch:wght@400;500;600;700` |
| Fonte de texto             | IBM Plex Sans (400–600)                                                                                                                                           | `styles.css:23`; `__root.tsx:117`                                                                                                  |
| Fonte mono/métricas        | IBM Plex Mono (400–500)                                                                                                                                           | `styles.css:24`; `__root.tsx:117`                                                                                                  |
| Aplicação                  | `h1–h4` e `.font-display` → display, `letter-spacing: -0.01em`; corpo → sans                                                                                      | `styles.css:181–188`                                                                                                               |
| Números                    | `num-display`: display + `tabular-nums`, `letter-spacing: -0.02em`                                                                                                | `styles.css` utilitário `num-display`                                                                                              |
| Fundo / card / elevado     | `oklch(0.16 0.012 250)` / `oklch(0.205 0.014 252)` / `oklch(0.25 0.016 252)`                                                                                      | `styles.css:88–92`                                                                                                                 |
| Primária (lime GamePro)    | `oklch(0.9 0.19 131)`; hover `oklch(0.75 0.185 133)` (#7ccf3a)                                                                                                    | `styles.css:96–100`                                                                                                                |
| Contexto (ciano)           | `oklch(0.78 0.11 195)` — informação técnica/secundária                                                                                                            | `styles.css` `--context`                                                                                                           |
| CT / T                     | `oklch(0.71 0.14 245)` / `oklch(0.83 0.14 92)` — nunca cor de papel, sempre com rótulo                                                                            | `styles.css` `--side-ct/--side-t`                                                                                                  |
| Atenção / sucesso / perigo | `oklch(0.75 0.16 52)` (sempre com ícone) / `0.72 0.15 155` / `0.65 0.19 25`                                                                                       | `styles.css`                                                                                                                       |
| Neutro                     | `oklch(0.45 0.02 252)` — "não medido", nunca zero                                                                                                                 | `styles.css` `--neutral`                                                                                                           |
| Gradiente primário         | `linear-gradient(60deg, #a4ee65, #23ad27)`                                                                                                                        | `styles.css` `--gradient-primary`                                                                                                  |
| Sombras                    | `--shadow-card`, `--shadow-elevated`, `--shadow-glow` (lime 25%/35%)                                                                                              | `styles.css:150–155`                                                                                                               |
| Raio                       | base `0.5rem`; lg/xl `12px`                                                                                                                                       | `styles.css:14–20, 86`                                                                                                             |
| Grid tático                | linhas 1px `oklch(1 0 0 / 4%)`, célula 44px                                                                                                                       | utilitário `grid-backdrop`                                                                                                         |
| Motion                     | `vgl-rise` 0.45s `cubic-bezier(0.2,0.7,0.2,1)`, escalonado 55ms; `vgl-lift` 0.18s, −2px; `vgl-sweep` só para atividade real; tudo off em `prefers-reduced-motion` | `styles.css:284–345, 414`                                                                                                          |
| Regra de interação         | primário verde, hover verde mais escuro                                                                                                                           | `styles.css` bloco "GamePro interaction rule"                                                                                      |

## 2. Não confirmado

- Tamanhos tipográficos por nível (H1–H6, labels, captions): o CS2 PRO usa utilitários Tailwind por componente,
  sem escala central; não extraí uma escala única. Na Academy: H1 `text-4xl/6xl` (hero), H2 `text-xl`, corpo `text-base`.
- Fonte efetivamente renderizada no navegador do CS2 PRO (não inspecionei o app em execução).
- Breakpoints próprios: ambos usam os padrões do Tailwind 4 (`sm 640`, `md 768`, `lg 1024`, `xl 1280`, `2xl 1536`).

## 3. Tokens da Academy (`apps/web/src/index.css`)

`--font-display|sans|mono`, `--color-ink|graphite|slate-panel|line|line-strong|muted-fg`,
`--color-lime-brand(-hover|-strong)`, `--color-context|success|warning|danger|side-ct|side-t|neutral`,
`--radius-card` 12px, `--radius-control` 8px, `--ease-vgl`, `--duration-fast` 180ms, `--duration-normal` 450ms,
`--gradient-primary|surface`, `--shadow-card|elevated|glow`.

Utilitários: `surface-panel`, `surface-elevated`, `shadow-glow`, `text-gradient-primary`, `num-display`,
`grid-backdrop`, `hud-label`, `.vgl-rise`, `.vgl-lift`, `.vgl-sweep`, `.vgl-grow`.

## 4. Componentes gamer

- `TacticalBackdrop`: arte **original** (SVG): radar com anéis e varredura, grade, marcações de mira, luzes CT/T. `aria-hidden`.
- `Crosshair`, `HudLabel`: marcador de seção em mono caixa-alta com mira.
- Cards (`CourseCard`, `Card`): `surface-panel` + borda `line` + `vgl-lift`.
- Botões: primário lime com `hover:lime-brand-hover`; outline com borda `line-strong`.

## 5. Regras

- Glow só para hierarquia (CTA principal, foco), nunca em tudo.
- Cores de lado (CT/T) apenas decorativas ou acompanhadas de rótulo.
- Fontes self-hosted (`@fontsource`, OFL-1.1); nenhuma dependência de runtime do CS2 PRO.
- Layout: container até 1600px; grids até 5 colunas em `2xl`.
