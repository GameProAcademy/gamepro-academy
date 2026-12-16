# Quizzes

## Admin › Cursos › Quizzes (`/admin/quizzes`)

- **Lista**: todos os quizzes, agrupados por curso, com aula, módulo, nº de perguntas, nota mínima,
  tentativas, idiomas escritos (bandeiras: cheia = todas as perguntas, apagada = nenhuma) e status.
- **Novo quiz**: escolha o curso e
  - _Criar quiz final no fim do curso_: cria o módulo "Avaliação final" com a aula "Quiz final"
    (títulos nos 5 idiomas) **em rascunho** (`POST /v1/admin/quizzes`); ou
  - _Criar quiz na aula escolhida_: aulas existentes sem quiz.
- **Editar** (`/admin/quizzes/:lessonId?course=…`): abas de idioma + editor de perguntas
  (estrutura comum, textos por idioma; vazio = usa pt-BR). "Publicar aula" publica módulo e aula.
- **Excluir** (`DELETE /v1/admin/quizzes/:lessonId[?lesson=1]`): remove o quiz (tentativas dos
  alunos ficam no histórico); opcionalmente a aula e o módulo, se ficar vazio.

Permissão: `courses.manage`. Toda ação vai para o audit log.

## Regras

- Uma aula com perguntas só é concluída quando o aluno passa (trigger `require_quiz_pass`).
  Passar no quiz já marca a aula como concluída (`submit_quiz`).
- A correção é feita no banco; o navegador nunca recebe as respostas certas antes de passar.

## Quizzes finais da trilha Treinamento Counter-Strike

Conteúdo gravado direto no banco e editável em Admin › Cursos › Quizzes (5 idiomas, 7–8 perguntas por curso, do fácil
ao muito difícil, nota mínima 70%, tentativas ilimitadas). Fatos conferidos em dezembro de 2026
(economia, bomba/defuse, MR12, patentes e CS Rating, pool Active Duty com Cache no lugar da
Overpass desde 08/07/2026, Trade Up de facas/luvas de out/2025, Trade Protection de jul/2025,
taxa de 15% do Mercado Steam). Revise quando a Valve mudar essas regras.

O gabarito **não** fica no repositório (que é público): a fonte é o banco, lido só pelo admin
e corrigido no servidor.
