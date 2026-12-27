# Aulas ricas e liberação programada (drip)

## Conteúdo rico por aula

Cada tradução de aula pode ter um documento de blocos em `lesson_translations.content`
(esquema em `packages/shared/src/lessonBlocks.ts`). Blocos: título, texto (markdown leve), imagem,
áudio (narração com player e velocidade), vídeo próprio, destaque, citação, números animados, passos,
cartões que viram, checklist, reflexão (salva no aparelho), respiração guiada, autoavaliação 0–10,
escolha com feedback, comparação, linha do tempo, fontes e divisor.

- Mídia nunca é URL: só chaves `media/AAAA/MM/<uuid>.<ext>` no bucket privado.
- O aluno recebe URLs assinadas (6 h) em `GET /v1/lessons/:id/media?locale=` apenas para as chaves
  daquela aula, depois das mesmas checagens da aula (acesso, publicação, matrícula e liberação).
- No admin, a aula tem o campo "Conteúdo rico (JSON)" e um envio de mídia que devolve a chave.
- Produção em lote: `PUT /v1/admin/media` com token de uso único (só o sha-256 fica no banco, em
  `media_ingest_tokens`, com validade curta). Nunca colocar o token em código ou logs.

## Liberação programada

`modules.release_after_days` (0 = imediato). Conta a partir da matrícula do aluno no curso
(`enrollments.enrolled_at`, criada quando ele abre o curso). Staff vê tudo.

A mesma regra (`lesson_released_for`) vale em: RLS do conteúdo e dos downloads, quizzes, progresso
(gatilho em `lesson_progress`), PDF e mídia da API. O aluno vê o título da aula, um cadeado e a data
de liberação. No admin, o campo "dias" fica ao lado do status do módulo.
