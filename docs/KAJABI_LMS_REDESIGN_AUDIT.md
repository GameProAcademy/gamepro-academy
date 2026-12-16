# GamePro Academy 3.0 — Auditoria para a reformulação LMS (referência Kajabi)

Data: 2026-12-16 · Base: `main` @ `5b6faaa` (árvore limpa, `git status` vazio) · CS2 PRO clone: `git status` 0 linhas.

Este documento separa **fatos comprovados** (com arquivo/linha/consulta), **hipóteses** e **evidência ausente**.

## 1. Estado de partida (fatos)

| Item              | Evidência                                                                                                                                    |
| ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| Último commit     | `5b6faaa docs(migration): capas e reprodução verificadas em produção…`                                                                       |
| Deploy API        | Railway `baac18bc` SUCCESS (commit `2103fe4`)                                                                                                |
| Domínio           | `gamepro.academy` já público desde 15/12 (autorizado pelo dono). Esta missão **não** altera DNS/domínio/privacidade.                         |
| Rotas do aluno    | `apps/web/src/App.tsx`: `/`, `/courses`, `/courses/:slug`, `/learn/:slug`, `/learn/:slug/:lessonId`, `/profile`, `/verify/:code`, `/p/:slug` |
| Dados de catálogo | `apps/web/src/lib/catalog.ts` (`fetchCatalog`, `fetchCourseTree`, `fetchProgress`, `fetchMyEnrollments`, `resolveEntryLesson`)               |
| Player            | `components/player/VideoPlayer.tsx` → iframe via `embedUrl()` (`packages/shared/src/video.ts`); Dailymotion pelo player `xppp6`              |
| Quiz              | `components/quiz/QuizPanel.tsx` + RPCs `get_quiz`/`submit_quiz` (security definer, gabarito só no servidor)                                  |
| Certificado       | RPC `issue_certificate` (exige `course_progress.percent = 100`), PDF client-side `lib/certificatePdf.ts`, `/verify/:code`                    |
| Gamificação       | RPCs `my_gamification`, `leaderboard`; XP derivado de fatos (`private.xp_facts`)                                                             |
| Progresso         | RPC `save_lesson_progress` (trigger `lesson_progress_require_quiz`), view `course_progress` (security_invoker)                               |

### Dados reais em produção (consulta SQL de 16/12)

- 25 cursos, 5 categorias com vínculos reais (Treinamento Counter-Strike 5, Conhecimentos Estratégicos 8, Habilidades Extras 10, Docs 1, Bonus 1) — nomes só em pt-BR.
- `lesson_attachments`: **0 linhas**; tabela e RLS (`lesson_attachments_enrolled`) existem, mas **não há API nem UI** de downloads.
- `quizzes`: 0 · `certificates`: 0 · `enrollments`: 3 · `courses.instructor_id` preenchido: 0 · `course_translations.objectives` preenchido: 0 · `lessons.duration_seconds > 0`: 0.
- `quizzes` não tem política SELECT para alunos → o cliente **não consegue** saber quais aulas têm quiz sem chamar `get_quiz` aula a aula.

### Funcionalidades inexistentes (fatos)

- **Comentários**: nenhuma tabela, rota ou componente (`grep -rn comment` em `apps/` e migrations sem resultado funcional). Não há "sistema atual" a preservar.
- **Bloqueio/drip de conteúdo**: não existe no modelo (só `required` e a regra de quiz obrigatório).
- **Notificações**: não existem.
- **Retomar posição do vídeo**: a coluna `position_seconds` existe, mas os players são iframes de terceiros sem SDK carregado; a posição real não é observável sem carregar o SDK (script externo, CSP `script-src 'self'`).

## 2. Pesquisa Kajabi (fontes verificadas)

Fontes lidas em 16/12/2026: Help Center Kajabi — _Customize a course with Premier_, _Customize a course with the Momentum template_, _Courses overview_, _Add downloads to a course lesson_, _Use a Kajabi mobile app_, _Course templates_, _Lesson player auto advance_. Também pesquisei no Reddit e em fóruns, mas não encontrei material verificável sobre as telas do aluno, então nada dessas fontes foi usado.

Padrões **verificados**:

- **Premier, página do curso**: hero com informações do produto e botão "Start", corpo de boas-vindas opcional, _Product Syllabus_ com módulos e aulas, sidebar opcional com progresso do curso (aulas concluídas + imagem do curso) e instrutor.
- **Premier, página da aula**: breadcrumbs de volta ao curso e ao módulo; player com botões Next/Back e _auto advance_; corpo com "Mark as complete" e downloads; comentários; sidebar com downloads. A aula conta para o progresso por "Mark as complete" ou quando 90% do vídeo é reproduzido.
- **Momentum**: sidebar à esquerda com módulos e aulas; cabeçalho "welcome back" com texto de progresso e um botão que alterna entre iniciar/retomar/recomeçar; abas Dashboard/Modules; foco no consumo do conteúdo.
- **Downloads**: lista por aula; o aluno vê o nome de exibição; o acesso dura enquanto o aluno tiver acesso ao curso e à aula.
- **App mobile**: biblioteca com "Recently viewed"; barra para retomar a última aula; progresso por módulo (contagem e checkmark); cadeado em conteúdo bloqueado; card "Up next".

Padrões **não verificados** (descartados ou apenas inferidos): posição exata dos downloads no Momentum, ordenação da biblioteca, cores. Nada foi copiado (código, imagens ou marca).

## 3. Decisões

| Área                                   | Reaproveitar                                           | Reconstruir                                                                                                                            |
| -------------------------------------- | ------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------- |
| Header (`Layout.tsx`)                  | LanguageSelector, AcademyBrand, auth                   | Nav Início / Meus cursos / Explorar; menu do perfil; admin só para staff                                                               |
| Biblioteca (`HomePage`, `CatalogPage`) | `fetchCatalog`, capas via API                          | Hero "Bem-vindo de volta", Continuar aprendendo, Meus cursos com estados, Concluídos + certificado, filtros (status, categoria), busca |
| Curso (`CoursePage`)                   | `fetchCourseTree`, `fetchProgress`                     | Hero com capa, abas Visão geral/Conteúdo/Certificado, accordion de módulos com progresso                                               |
| Player (`LearnPage`)                   | VideoPlayer, QuizPanel, PdfViewer, regras de conclusão | Layout Momentum: breadcrumbs, sidebar sticky com accordion e progresso por módulo, drawer no mobile, Downloads, próxima aula           |
| Downloads                              | tabela `lesson_attachments`, RLS, upload `attachment`  | **Novo**: API de listagem e URL assinada (120 s, `content-disposition: attachment`); gestão no editor de aula                          |
| Quiz                                   | backend inalterado                                     | intro (questões, tentativas, nota mínima), indicador na sidebar (RPC nova que expõe só _quais_ aulas têm quiz)                         |

**Migration necessária** (`20261216000100_student_library.sql`), aditiva e sem alterar RLS existente:

- `public.my_library()` — `security invoker`; lê apenas linhas do próprio usuário (RLS) e devolve, por curso matriculado: última aula, próxima aula calculada no servidor, contagens, conclusão e código do certificado. Evita N consultas no cliente.
- `public.course_quiz_lessons(uuid)` — `security definer`; exige matrícula ativa e devolve só os `lesson_id` que têm quiz. Não expõe perguntas nem gabarito.

**Fora do escopo (com motivo)**:

- Comentários: não existem e não serão criados como placeholder.
- Auto advance e retomar posição: exigem eventos do player (SDK de terceiros fora da CSP atual).
- Velocidade e legendas: ficam nos controles nativos de cada provedor.
