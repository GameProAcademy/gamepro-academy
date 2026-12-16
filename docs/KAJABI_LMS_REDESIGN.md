# GamePro Academy 3.0 — Reformulação LMS (referência Kajabi Premier + Momentum)

Data: 2026-12-16. Auditoria e fontes: `docs/KAJABI_LMS_REDESIGN_AUDIT.md`.
Commits: `7ca10e0` (implementação), `68f22f7` (guarda temporária no E2E de downloads, decisão do dono).

## 1. Padrões aproveitados (verificados nas fontes oficiais)

| Origem     | Padrão                                                         | Onde está na Academy                                                          |
| ---------- | -------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| Momentum   | Cabeçalho "welcome back", progresso e botão iniciar/retomar    | `HomePage` → `StudentHome` (hero com nome, 4 métricas, "Continuar estudando") |
| Momentum   | Sidebar com módulos e aulas, foco no conteúdo                  | `LearnPage` (sidebar sticky à esquerda, rolagem própria; drawer no mobile)    |
| Momentum   | Abas no curso (Dashboard/Modules)                              | `CoursePage`: Visão geral / Conteúdo do curso / Certificado (`?tab=`)         |
| Premier    | Hero com capa e botão de início                                | `CoursePage` hero (capa retrato, fundo desfocado da própria capa)             |
| Premier    | Syllabus por módulos e aulas; sidebar com progresso do curso   | `components/lms/Curriculum.tsx` (accordion), card "Seu progresso"             |
| Premier    | Breadcrumbs, Next/Back, Mark as complete, Downloads            | `LearnPage` (breadcrumbs, navegação, conclusão, `LessonDownloads`)            |
| App Kajabi | "Recently viewed", retomar a última aula, progresso por módulo | "Continue aprendendo" (ordem por atividade), contagem por módulo              |
| App Kajabi | Card "Up next"                                                 | botão "Próxima aula" com o título da próxima aula                             |

Nada foi copiado do Kajabi (código, imagens, marca). Identidade, tokens e fontes da GamePro foram mantidos: Chakra Petch, IBM Plex Sans e IBM Plex Mono, com lima sobre preto.

## 2. Componentes

**Criados**

- `components/lms/LibraryParts.tsx`: `CourseCover`, `StateChip`, `Meter`, `LibraryCourseCard`, `ContinueCard`, `SectionHeader`, `CardSkeletons`.
- `components/lms/Curriculum.tsx`: accordion de módulos com estados concluída / atual / próxima / quiz / bloqueada.
- `components/lms/LessonDownloads.tsx`: materiais da aula, com URL assinada pedida no clique.
- `components/lms/CertificateCard.tsx`: certificado com QR gerado localmente, PDF e verificação.
- `pages/admin/AttachmentsEditor.tsx`: gestão de materiais no editor de aula.
- `lib/library.ts` e `lib/useLibrary.ts`.

**Substituídos ou reescritos**

- `CourseCard.tsx` foi removido; `LibraryCourseCard` o substitui, inclusive no page builder.
- Reescritos: `HomePage`, `CatalogPage`, `CoursePage`, a renderização de `LearnPage`, o cabeçalho de `Layout` e `VideoPlayer` (camada de carregamento).

**Ajustados**

- `QuizPanel`: questões, nota mínima e tentativas restantes; progresso das respostas; confirmação antes de enviar.
- `ProfilePage`: novas seções "Em andamento" e "Cursos concluídos".

## 3. Rotas

| Rota                     | Mudança                                                                                                                   |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------- |
| `/`                      | Visitante: hero de marketing e prévia do catálogo. Aluno: biblioteca (hero, continuar, meus cursos, concluídos, explorar) |
| `/my-courses` (**nova**) | Biblioteca do aluno (só cursos iniciados); exige sessão                                                                   |
| `/courses`               | Explorar: busca, categoria, nível e status na URL; contagem por status                                                    |
| `/courses/:slug`         | Hero e abas; currículo bloqueado para visitantes                                                                          |
| `/learn/:slug/:lessonId` | Layout Momentum                                                                                                           |

## 4. Backend (mínimo necessário)

- Migration `20261216000100_student_library.sql`, aditiva e sem mudança de RLS:
  - `my_library()` (`security invoker`): devolve por curso a próxima aula, as contagens, a data de conclusão e o certificado.
  - `course_quiz_lessons()` (`security definer`): exige matrícula e devolve só ids de aula.
- Teste SQL `supabase/tests/student_library.sql` (9 casos) rodado no banco real dentro de transação abortada:
  - 9 de 9 PASS;
  - nenhum resíduo depois (`lib-curso` 0, usuários de teste 0).
- API, rotas novas de downloads:
  - `GET /v1/lessons/:id/attachments`
  - `GET /v1/attachments/:id/url`: 120 s, `content-disposition: attachment`, `no-store`, só chaves `attachment/`
  - `GET|POST /v1/admin/lessons/:id/attachments`: tipo e tamanho lidos dos bytes armazenados, nome validado
  - `DELETE /v1/admin/attachments/:id`: apaga o objeto se ele não estiver referenciado
  - Matrícula verificada com a mesma regra da política RLS `lesson_attachments_enrolled`; `isReferenced` passou a considerar anexos.

## 5. Funcionalidades preservadas

Continuam inalterados:

- autenticação, acesso (`my_access`) e matrícula (`start_course`);
- a conclusão só acontece por ação explícita ou por aprovação no quiz (trigger `lesson_progress_require_quiz`); abrir uma aula registra o acesso com `completed=false`;
- o gabarito nunca chega ao cliente;
- o XP continua derivado do backend;
- o PDF e a verificação pública do certificado;
- o page builder e os editores.

## 6. Limitações (fatos)

- **Comentários**: não existem na plataforma, então não foram criados placeholders.
- **Auto advance e retomar posição do vídeo**: o player é um iframe do provedor, sem SDK de eventos; carregar o SDK exigiria abrir a CSP `script-src` para terceiros. Avançar continua manual (concluir e ir para a próxima aula).
- **Velocidade e legendas**: são controles nativos de cada provedor.
- **Dados vazios na produção**: duração das aulas (0 de 495), objetivos (0), instrutor (0), anexos (0), quizzes (0). As telas só mostram esses campos quando existem.
- **Vídeos Bunny**: inexistentes na origem (ver `docs/migration/IMPORT_REPORT.md`); oito cursos em pt-BR dependem deles.

## 7. Testes e publicação

- Gates locais (`pnpm verify`): format, lint, typecheck, testes e auditoria de dependências passaram.
  - API: 47 testes, 7 deles novos (downloads).
  - Web: 30 testes, 6 deles novos.
  - Shared: 26 · e-mail: 13.
- SQL `student_library.sql`: 9/9 no banco real, em transação abortada.
- CI:
  - #50 (`7ca10e0`): 46 de 48 E2E passaram. As 2 falhas vieram do teste de downloads, que esperava a API nova antes de ela ir ao ar.
  - #51 (`68f22f7`, com guarda temporária aprovada pelo dono): todos os jobs verdes, publicado.
  - #52 (`673f939`, guarda removida): 48/48 E2E, incluindo downloads ✓, deploy ✓ e smoke ✓.
- Railway: deploy `b7b02fb2` (commit `68f22f7`) SUCCESS; a rota de downloads responde 401 sem token.

## 8. Capturas (produção, conta admin, 16/12)

Ficam em `docs/qa/screenshots-3.0/`:

- 01 biblioteca 1440
- 02 explorar 1440
- 03 explorar 390
- 04 curso 1440
- 05 aba certificado (bloqueado)
- 06 player 1440
- 07 player 390
- 08 drawer 390
- 09 editor de aula com downloads

Quiz, certificado emitido e downloads com arquivo não foram capturados: a produção não tem nenhum desses conteúdos.
