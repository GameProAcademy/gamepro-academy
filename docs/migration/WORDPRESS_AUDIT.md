# Auditoria WordPress (somente leitura) — hub.gamepro.academy

Data: 2026-12-15. Método: sessão wp-admin já logada no navegador embutido do dono; apenas requisições
**GET** (REST `wp/v2`, listas `edit.php`, exportador nativo `export.php?download=true&content=<tipo>`),
processadas **dentro da página**. Nenhuma escrita, atualização, ativação/desativação ou alteração de
configuração. Nenhum dado pessoal de aluno foi extraído (apenas contagens).

## Plataforma (fato)

| Item                                 | Valor                                                                                                                                                                                                                                                          |
| ------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| WordPress                            | 7.1.5 (7.2 disponível — **não atualizado**, por regra)                                                                                                                                                                                                         |
| Tema                                 | Hello Elementor 3.4.5                                                                                                                                                                                                                                          |
| LMS                                  | Tutor LMS 4.0.4 + Pro 3.9.2 + Certificate Builder 1.1.2                                                                                                                                                                                                        |
| Tradução                             | TranslatePress Multilingual 3.1.4 + Business 1.7.6                                                                                                                                                                                                             |
| Comércio                             | WooCommerce 10.6.3, WooCommerce Subscriptions 8.5.0, Brazilian Market 4.0.2, FunnelKit (Builder + Pro)                                                                                                                                                         |
| Outros ativos                        | Elementor 4.2.2 / Pro 3.33.1, FluentCommunity 2.1.02 + Pro, Uncanny Automator + Pro, Free Members, Wordfence 9.0.1, Redis Object Cache, Progressify PWA, WP Dark Mode, Code Snippets, All-in-One WP Migration, plugin próprio "GamePro - My Courses PRO FINAL" |
| Usuários (`/wp/v2/users` X-WP-Total) | 26                                                                                                                                                                                                                                                             |

## Conteúdo Tutor (fato, via exportador nativo)

| Tipo                           | Total | Observação                                                                           |
| ------------------------------ | ----- | ------------------------------------------------------------------------------------ |
| `courses`                      | 145   | 121 publicados, 24 na lixeira                                                        |
| `topics` (módulos)             | 373   | 309 pertencem a cursos publicados                                                    |
| `lesson`                       | 2.911 | 2.216 em cursos publicados; **695 fora** (cursos na lixeira/duplicados — não migrar) |
| `tutor_quiz`                   | 0     | sem quizzes                                                                          |
| `attachment`                   | 131   | mídia (capas etc.)                                                                   |
| Aulas com texto (>20 chars)    | 4     | conteúdo é essencialmente vídeo                                                      |
| Aulas com `_tutor_attachments` | 1     |                                                                                      |

### Idiomas = cursos separados

Cada idioma é um **curso Tutor independente** com sufixo no título e tag de idioma:
BR 25, PT 24, EN 24, ES 24, FR 24 (publicados). Ex.: `17656 [BR]`, `17116 [PT]`, `15449 [EN]`,
`16568 [ES]`, `16020 [FR]` = "Counter-Strike 2 PRO | In-Game 1". Categorias também são duplicadas
por idioma (ex.: "Treinamento Counter-Strike", "Counter-Strike Training", "Entraînement Counter-Strike").

→ Na Academy viram **1 curso + até 5 `course_translations`** (exigência da missão). O agrupamento
não pode ser feito só por título: os nomes são traduzidos ("Mindset de Campeão" ↔ "Champion Mindset").

### Divergência estrutural entre idiomas (fato)

- `In-Game 4`: BR tem **7 módulos / 62 aulas**; PT, EN, ES, FR têm **1 módulo / 1 aula**.
- `Mindset de Campeão`: BR 11 aulas; demais 10.
- `Fundamentos do Sucesso`: BR/PT 9 aulas com vídeo; EN/ES/FR 9 aulas, só 4 com vídeo.
- Cursos de habilidades (Capcut, ChatGPT, Edição de Vídeo, Facebook/Google Ads, Midjourney, Pinterest,
  TikTok, WordPress, YouTube): vídeo **só em BR** (e PT em Capcut/ChatGPT); EN/ES/FR/PT têm a estrutura
  com **0 vídeos**.
- Cursos "Bonus" EN/ES/FR (19276, 19280, 19279): 0 módulos.

→ Mapear aula↔aula entre idiomas por posição é **inseguro** nesses casos; traduções sem vídeo entram
como `untranslated`/`draft`, nunca como publicadas.

## Vídeos (fato, campo `_video` das 2.911 aulas)

| Origem                    | Aulas  | Formato                                                                                     |
| ------------------------- | ------ | ------------------------------------------------------------------------------------------- |
| Dailymotion (embed HTML)  | 729    | `geo.dailymotion.com/player/xppp6.html?video=<id>`; ids de **19 chars** (727) e 7 chars (2) |
| Bunny Stream (embed HTML) | 517    | `player.mediadelivery.net/...`                                                              |
| YouTube                   | 116    | 59 com URL, 57 com fonte "youtube" mas sem URL                                              |
| Google Drive / Docs       | 48     |                                                                                             |
| Shortcode                 | 5      | sem URL                                                                                     |
| Sem vídeo                 | ~1.481 |                                                                                             |

Correções feitas a partir disto: parser Dailymotion aceita ids até 32 chars; adaptador **Bunny**
(`libraryId/guid`) adicionado; CSP libera `player.mediadelivery.net`; migration
`20261215000200_video_providers.sql`. Google Drive/Docs e shortcodes: **sem adaptador** (risco,
decisão do dono: re-hospedar no Dailymotion ou anexar como material).

## Não verificado / evidência ausente

- Matrículas e progresso: `edit.php?post_type=tutor_enrolled` retorna 500 (tipo sem UI); Tutor REST
  (`/tutor/v1/*`) exige chave de API (403). Contagem de matrículas **desconhecida**.
- Relação WooCommerce (produtos/assinaturas) ↔ acesso aos cursos: não auditada; a Academy 1.0 não tem
  pagamentos — definir como matrículas serão concedidas.
- Dados do TranslatePress (tabelas próprias): não acessíveis sem banco; a tradução real está nos cursos
  separados, então provavelmente irrelevante para a migração (hipótese).
- 221 aulas cujo `post_parent` não é um tópico exportado (todas fora de cursos publicados).
- Certificados emitidos: não auditados.
