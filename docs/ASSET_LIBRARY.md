# Biblioteca de assets — Academy

| Nome                                         | Caminho                                            | Origem                         | Licença             | Uso                  | Formato     |
| -------------------------------------------- | -------------------------------------------------- | ------------------------------ | ------------------- | -------------------- | ----------- |
| Logo GamePro                                 | `apps/web/public/gamepro-logo.png`                 | enviado pelo dono (2026-12-15) | propriedade GamePro | header               | PNG 657×100 |
| Ícone GamePro                                | `apps/web/public/gamepro-icon.png`                 | enviado pelo dono              | propriedade GamePro | favicon, capa padrão | PNG 512×512 |
| Bandeiras (5)                                | `apps/web/src/assets/flags/*.svg`                  | desenho original               | própria             | seletor de idioma    | SVG         |
| Arte tática (radar, grade, mira, luzes CT/T) | `apps/web/src/components/vgl/TacticalBackdrop.tsx` | composição original em código  | própria             | home (hero)          | SVG inline  |
| Chakra Petch, IBM Plex Sans/Mono             | `@fontsource/*` (self-hosted)                      | Google Fonts / IBM             | OFL-1.1             | toda a UI            | WOFF2/WOFF  |

## Arte do CS2 (decisão do dono, 2026-12-15)

> "Academy usa a arte do CS2, como já acontece na fase de desenvolvimento do CS2 PRO."

Mesmas condições do CS2 PRO (`cs2-pro-hub/docs/reference/CS2_ASSETS.md`): arte autêntica em fase de desenvolvimento,
origem registrada, arquivos substituíveis pelo registro `apps/web/src/lib/cs2/assets.ts` (telas não usam caminhos
diretos), uso decorativo (`aria-hidden`), **revisar licenças ou substituir antes de lançamento comercial**.
Copiados de `GameProAcademy/cs2-pro-hub@24fdf40` `public/cs2/` → `apps/web/public/assets/gamepro/` (88 arquivos, 1,2 MB).
Teste `apps/web/src/lib/cs2/assets.test.ts` garante que todo arquivo registrado existe.

| Grupo                                   | Caminho                       | Origem primária (segundo o CS2 PRO)    | Licença                           | Uso na Academy                                                                                                               |
| --------------------------------------- | ----------------------------- | -------------------------------------- | --------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Arte de mapas (10, 960×540 WebP)        | `assets/gamepro/maps/art/`    | `MurkyYT/cs2-map-icons`                | sem licença; propriedade da Valve | hero da home (Mirage), login/cadastro/recuperação (Inferno), banner do curso e capa padrão dos cards (mapa estável por slug) |
| Emblemas de mapas (10, WebP)            | `assets/gamepro/maps/emblem/` | idem                                   | idem                              | faixa "Pool de mapas" na home, selo nos cards                                                                                |
| Operadores (2, WebP 1010×672 / 505×336) | `assets/gamepro/agents/`      | imagem de referência do dono (recorte) | autoria não verificada            | hero da home (≥ 1024 px, `srcset`)                                                                                           |
| Ícones de armas (48 SVG)                | `assets/gamepro/weapons/`     | `lexogrine/cs2-react-hud`              | código MIT; arte do HUD do CS2    | registrados (`weaponIcon`), ainda sem uso em tela                                                                            |
| HUD e logos CT/T (18)                   | `assets/gamepro/hud/`         | idem                                   | idem                              | registrados (`HUD`), ainda sem uso em tela                                                                                   |

## Histórico: antes da decisão (2026-12-15, mesma data)

O CS2 PRO documenta (`cs2-pro-hub/docs/reference/CS2_ASSETS.md`) que sua arte de mapas, armas, HUD e operadores é
**propriedade da Valve sem licença aberta**, usada por decisão do dono apenas na fase de desenvolvimento, com a regra
"antes de um lançamento comercial, revisar as licenças ou substituir os arquivos". A missão da Academy (§5.3) exige
licença verificada antes de incorporar. Por isso a Academy usa composições originais.

Para adotar arte do jogo é preciso uma decisão do dono (como no CS2 PRO) ou fontes licenciadas. Bancos de imagens
(Pexels/Unsplash/Pixabay) não foram consultados nesta sessão — o workspace não alcança esses sites e o download de
imagens exige verificação individual de licença.

## Telas de autenticação (Missão 2.0)

| Arquivo                                       | Origem                                           | Uso                                 | Observação                                                                                                           |
| --------------------------------------------- | ------------------------------------------------ | ----------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `apps/web/src/assets/auth/login-cover.jpg`    | CS2 PRO `src/assets/login-cover.jpg` (1600×1066) | capa do layout de login/cadastro    | foto de evento de e-sports; **procedência/licença não documentada no CS2 PRO** — revisar antes do lançamento público |
| `apps/web/src/assets/auth/gamepro-symbol.png` | CS2 PRO `src/assets/gamepro-symbol.png`          | símbolo da marca no cartão          | marca própria GamePro                                                                                                |
| `apps/web/public/email/gamepro-logo.png`      | logo oficial `apps/web/public/gamepro-logo.png`  | cabeçalho dos e-mails transacionais | URL absoluta exigida por clientes de e-mail                                                                          |
