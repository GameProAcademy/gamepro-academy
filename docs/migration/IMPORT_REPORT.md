# Relatório da importação WordPress/Tutor → Academy (2026-12-15)

Fonte: wp-admin de hub.gamepro.academy (sessão do dono, somente GET: exportador nativo `export.php`),
cruzado com o backup `.wpress` enviado pelo dono (`database.sql`, analisado só no espaço de trabalho,
nunca versionado). WordPress **não foi alterado**.

## Resultado

| Item                         | Valor                                                                                                            |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| Cursos (grupos BR + idiomas) | 25 · **23 publicados** · 2 em rascunho                                                                           |
| Módulos                      | 68                                                                                                               |
| Aulas                        | 495 · **491 publicadas**                                                                                         |
| Traduções de aula gravadas   | 971 (pt-BR 495 + idiomas com vídeo próprio)                                                                      |
| Vídeos pt-BR                 | Dailymotion 243 · Bunny 248 · sem vídeo tocável 4                                                                |
| Conferência com o backup     | mesmas 495 aulas por curso; impressão digital dos vídeos pt-BR idêntica (md5 `c2eaa70c3d813f1390bb87cb96552161`) |

Regras: ver `supabase/migrations/20261215001000_wp_import.sql`. Rastreabilidade: `courses.source_system =
'wp-tutor'`, `source_id` = id do curso BR; `modules.source_id`/`lessons.source_id` = ids WordPress.

## Em rascunho (não aparecem no catálogo)

| Curso                                     | Motivo                                                                                       |
| ----------------------------------------- | -------------------------------------------------------------------------------------------- |
| A Era do Vídeo Game (13777)               | única aula usa vídeo do Google Drive (sem player suportado)                                  |
| Counter-Strike 2 PRO \| In-Game 5 (17711) | única aula BR usa Google Docs viewer; os outros idiomas têm Dailymotion, mas a aula base não |

Aulas publicadas sem vídeo pt-BR: "Dor nas Costas Nunca Mais" (Alongamentos, 17748 — Google Docs) e 1 aula de
Google Ads (18016, sem vídeo no WordPress) ficaram em rascunho; o restante do curso está publicado.

## Traduções não aplicadas (estrutura diferente do BR)

Nesses idiomas o aluno vê títulos e vídeos do pt-BR (o curso mantém o título traduzido):

- In-Game 2 — es (2,3,2,5 vs BR 3,2,5,2)
- In-Game 4 — pt-PT, en, es, fr (1 aula vs BR 62)
- Mindset de Campeão — pt-PT, en, es, fr (10 vs BR 11 aulas)
- Midjourney — pt-PT (20 vs 21)
- Conteúdo Bônus — en, es, fr (sem módulos no WordPress)

## Vídeos de outros idiomas sem player suportado

Alongamentos, Respiração e Mobilidade: en/es/fr 15 aulas cada com embed externo (Google Docs) e 1 shortcode
por idioma (incl. pt-PT) — essas aulas usam o vídeo pt-BR. Muitos cursos de habilidades não têm vídeo nos
outros idiomas no próprio WordPress (ex.: en 296 aulas sem vídeo).

## Capas

Origem: `_thumbnail_id` → `_wp_attached_file` (backup) gravado em `courses.source_cover_url`; cópia para o R2
pelo botão "Importar capas" do painel (`POST /v1/admin/import/wp-covers`: só `https://hub.gamepro.academy/wp-content/uploads/…`,
sem redirecionamento, ≤ 5 MB, assinatura real JPEG/PNG/WebP/AVIF).

## Não migrado ainda

Alunos (26), matrículas/progresso, certificados emitidos, vínculo WooCommerce — estão no backup; aguardam decisão.

## Capas e reprodução — verificação em produção (2026-12-15)

- Capas: 25/25 cursos com `cover/2026/12/<uuid>.jpg` no R2 (importadas 18:46:04–18:46:15Z). Desde e7e3801 a API serve os bytes
  (`/v1/public/covers/*`, 200, `image/jpeg`, cache imutável) em vez de 302 para URL assinada do R2; catálogo em gamepro.academy
  mostra as capas (verificado no navegador, deploy Railway baac18bc).
- Dailymotion: os ids privados (`k…`) dão 403 no player genérico (`www.dailymotion.com/embed` → `geo.dailymotion.com/player.html`).
  Desde 2103fe4 o embed usa o player da GamePro `xppp6` (o mesmo do hub); aula 30 de "ChatGPT" reproduz em gamepro.academy.
- Bunny (`player.mediadelivery.net`): 404 nas 6 bibliotecas (639404, 647333, 647354, 647379, 647704, 612163), inclusive abrindo
  o embed direto e no próprio hub (ex.: hub ?p=17922 e ?p=17379 mostram 404). Não é bloqueio de domínio da Academy: os vídeos não
  existem mais na origem. Em pt-BR, 8 cursos publicados dependem só de Bunny: edicao-de-video (51), tik-tok (47), wordpress (37),
  facebook-ads (32), youtube (26), pinterest (21), midjourney (21), google-ads (12 de 13); mais 1 aula de counter-strike-2-pro-in-game-1.
  Decisão pendente do dono (despublicar ou reenviar vídeos).
