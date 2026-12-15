# Recursos — certificado PDF, quizzes, gamificação, editor visual (2026-12-15)

Commit `916bfee`. Migration `20261215000800_quizzes_gamification.sql` (aplicada no Supabase `yojkjzrcjmhrzqsfpkwp`).

## Certificado em PDF

- Gerado **no navegador** a partir do registro público de verificação (`verify_certificate`): o PDF nunca afirma
  mais do que o banco. Sem servidor, sem armazenamento, sem custo. Código revogado/inexistente não gera PDF.
- A4 paisagem, identidade GamePro (lockup do app, cantos lima, radar vetorial original), QR para `/verify/<código>`,
  metadados (autor, assunto com o código, idioma). Fontes OFL do app (Chakra Petch 700, IBM Plex Sans/Mono) com
  subconjuntos latin + latin-ext + cirílico + grego + vietnamita mesclados (fontTools) → nomes como "Łukasz Żółć"
  e "Иван Петров" renderizam corretamente (teste `apps/web/src/lib/certificatePdf.test.ts`).
- Onde: fim do curso (após emitir), página pública `/verify/:code`, perfil → "Meus certificados".
- Custo de bundle: chunk separado (~1,2 MB, fontkit) carregado só ao clicar em baixar.

## Quizzes (um por aula)

- Tabelas `quizzes`, `quiz_questions(+translations)`, `quiz_options(+translations)`, `quiz_attempts`. RLS ligada; o aluno
  **não lê** perguntas/alternativas diretamente — só via `get_quiz` (sem gabarito) e `submit_quiz` (correção no banco).
- Escolha única ou múltipla (correta só se o conjunto marcado for exatamente o conjunto correto), nota mínima,
  tentativas (ilimitadas ou 1–50, protegidas por lock contra corrida), textos em 5 idiomas com fallback pt-BR.
- Gabarito e explicações aparecem só após aprovação ou fim das tentativas.
- Aula com quiz só é concluída passando (trigger `lesson_progress_require_quiz` — vale também para chamadas diretas
  a `save_lesson_progress`). Reeditar o quiz preserva o histórico de tentativas.
- Admin: editor dentro do editor de aula (`QuizEditor`), validação compartilhada (zod em `packages/shared`) e
  novamente na API `PUT /v1/admin/lessons/:id/quiz` (permissão `courses.manage`), gravação atômica `admin_save_quiz`
  (somente service role).

## Gamificação

- XP **derivado** de fatos já registrados (não existe tabela de pontos gravável pelo cliente):
  aula concluída 10 · quiz aprovado 25 · quiz gabaritado +15 · curso concluído 100 · certificado 50.
- Níveis (XP acumulado): 0, 100, 250, 500, 900, 1400, 2000, 2800, 3800, 5000 (nível 10 = máximo) — `apps/web/src/lib/gamification.ts`.
- Conquistas: primeira aula, 10 aulas, primeiro quiz, quiz 100%, primeiro curso, 3 cursos, certificado, 5 dias de estudo.
  Ícones decorativos do registro CS2 (`lib/cs2/assets.ts`).
- Ranking **opt-in** (`profiles.leaderboard_opt_in`, desligado por padrão): mostra só nome de exibição e XP; nunca e-mail/ID.

## Editor visual de páginas

- Documentos por blocos em `page_versions` (cada salvamento cria uma versão; publicar aponta
  `page_translations.published_version_id`). Por idioma; "copiar blocos do pt-BR" para traduzir.
- Blocos: destaque (arte de mapa ou radar), texto, lista de cursos (destaques/recentes/escolhidos), aviso, vídeo
  (mesmos parsers das aulas), números. **Não existe bloco de HTML.** Links só `/caminho` interno ou `https://`
  (`safeHref` bloqueia `javascript:`, `data:`, `//`, `http:`). Validação no editor, na API e de novo na renderização.
- Admin `/admin/pages` (permissão `pages.manage`), prévia ao vivo lado a lado, rascunho/publicar/despublicar/excluir,
  auditoria. Página pública em `/p/:slug` (RLS expõe apenas o que foi publicado).

## Evidência

| Teste                                                    | Resultado                                                             |
| -------------------------------------------------------- | --------------------------------------------------------------------- |
| SQL `supabase/tests/quizzes_gamification.sql` (rollback) | 14/14 + 3/3 (aprovação conclui a aula, regravação preserva histórico) |
| Unitários shared (quiz/página/safeHref)                  | 26/26                                                                 |
| API (permissões, validação antes de gravar, auditoria)   | 37/37                                                                 |
| Web (PDF 3 alfabetos, níveis, i18n)                      | 24/24                                                                 |
| E2E público local                                        | 30/30                                                                 |

## Verificação ao vivo (2026-12-15 11:36Z, conta admin do dono)

- Criar página → editar (destaque, números, aviso) → prévia ao vivo → salvar rascunho → publicar → `/p/teste-editor-visual`
  renderizou os 3 blocos. Auditoria registrou `create`, `save`, `publish`. Página de teste excluída em seguida.
- **Bug pré-existente encontrado e corrigido**: a regra de slug de `pages` no schema inicial (`'^[a-z0-9-/]{1,120}$'`)
  é uma regex inválida — toda criação de página falhava (PostgREST 400 / API 500). Migration
  `20261215000900_fix_pages_slug_check.sql`; teste `supabase/tests/pages.sql` 6/6.
- Corrigida também a corrida do painel admin que mostrava "sem acesso" ao abrir `/admin/*` direto antes de os papéis
  carregarem (`b1d176c`).
