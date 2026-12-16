# Admin › Alunos

Rota: `/admin/students` (permissão `users.manage`, só o papel **admin** tem). Toda ação vai para o
audit log.

## O que tem

- **Indicadores**: total, ativos em 7 e 30 dias (último login), novos em 30 dias, nunca acessaram,
  inativos.
- **Lista**: busca por nome, e-mail ou IP exato; filtro por status; ordenação (cadastro, último
  login, nome, progresso); paginação de 50; papéis que não sejam "aluno" aparecem como selo.
- **Exportar CSV** (respeita busca/filtro; BOM para abrir acentuado no Excel; células que começam
  com `= + - @` são neutralizadas contra fórmula).
- **Novo aluno**: e-mail, nome, idioma, cursos para matricular e, opcionalmente, o e-mail de
  definir senha (o mesmo modelo de "Esqueci minha senha"; nenhum design novo).
- **Ficha do aluno**: conta e acesso (cadastro, e-mail confirmado, último login, IP e navegador do
  último login, IP e navegador do cadastro, nº de logins), dados editáveis (nome, idioma, nota
  interna), cursos com progresso (aulas concluídas, %, último acesso, certificado), quizzes
  (tentativas, melhor nota, aprovado), histórico dos últimos 50 acessos.
- **Ações**: desativar/reativar (com motivo), enviar e-mail de senha, matricular, remover do curso
  (matrícula `revoked`; o progresso fica guardado), zerar progresso de um curso (tentativas de quiz
  e certificados são mantidos).

## Como o IP é registrado

| Dado           | Origem                                                                                                                 | Observação                                                                                                                                  |
| -------------- | ---------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| IP do login    | `auth.sessions.ip` (gravado pelo Supabase Auth) → gatilho `on_auth_session_created`                                    | Cada sessão nova = 1 login. O gatilho nunca bloqueia o login.                                                                               |
| IP do cadastro | `POST /v1/public/signup-event` chamado pela página de cadastro; o IP vem de `X-Real-IP`, definido pelo edge do Railway | Aceito só uma vez e só até 15 min após a criação da conta. Sem esse registro, vale o IP do primeiro login (marcado como "primeiro acesso"). |

`X-Forwarded-For` não é usado para isso porque o cliente pode forjar o primeiro valor.

## Dados e privacidade

- `public.student_admin` e `public.user_access_log`: RLS ligado e **sem políticas** — só a
  service role da API lê/escreve. O aluno não vê o próprio histórico de IP nem a nota interna.
- Funções `admin_*` executáveis só pela `service_role`.
- IP e navegador são dados pessoais (LGPD): use para segurança e suporte.

## Desativar

Bane a conta no Supabase Auth (`ban_duration`) e apaga as sessões, então o aluno não entra nem
renova a sessão. Um token já emitido continua válido até expirar (até 1 hora). Progresso,
matrículas e certificados ficam intactos; "Reativar" devolve o acesso.
