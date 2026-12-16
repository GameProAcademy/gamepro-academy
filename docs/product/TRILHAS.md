# Trilhas de Aprendizado e página inicial editável (2026-12-16)

## Modelo

- Uma trilha é uma categoria de curso: tabela `public.categories` (slug, position, names jsonb com nome por idioma) e `course_categories` (relação N:N). A estrutura já existia; não houve migration de esquema.
- Um curso pode estar em várias trilhas. Os cursos de uma trilha seguem a ordem geral dos cursos (`courses.position`).

## Admin (pt-BR)

- **Cursos › Trilhas** (`/admin/tracks`): criar (o slug sai do nome em pt-BR), renomear nos 5 idiomas, alterar o identificador, ordenar, remover (os cursos não são apagados) e marcar quais cursos fazem parte da trilha.
- **Editor do curso**: card "Trilhas de Aprendizado" para escolher as trilhas do curso.
- **API** (permissão `courses.manage`, todas as ações auditadas): `GET|POST /v1/admin/tracks`, `PATCH|DELETE /v1/admin/tracks/:id`, `PUT /v1/admin/tracks/order`, `PUT /v1/admin/tracks/:id/courses`, `PUT /v1/admin/courses/:id/tracks`.

## Página inicial

- **Topo fixo**:
  - aluno logado: boas-vindas e **Continue aprendendo**, sempre presentes;
  - visitante: apresentação.
- **Daqui para baixo**:
  - mostra a página com slug reservado **`inicio`** do construtor (Admin › Páginas › Página inicial) em sua versão publicada;
  - enquanto ela não estiver publicada, aparece uma fileira por trilha, na ordem de Trilhas.
- **Blocos novos do construtor**:
  - `track`: uma trilha; o título é opcional e, se ficar vazio, vale o nome da trilha no idioma do aluno;
  - `all_tracks`: todas as trilhas.
- **Fileiras**:
  - rolagem horizontal com setas; a seta esquerda fica desativada no primeiro card;
  - cada card abre a aula onde o aluno parou (`my_library.next_lesson_id`) ou a primeira aula;
  - visitantes passam antes pelo login.
- **Capas**: só carregam quando o card chega perto da tela. A API serve as capas com cache em memória e limite de requisições próprio (3000/min).

## Conteúdo

- Descrições dos 25 cursos nos 5 idiomas: migration de dados `20261216000200_course_descriptions.sql`, com a fonte em `docs/content/course_descriptions.json`.
- Objetivos e Pré-requisitos saíram da interface. As colunas continuam no banco, vazias.
- Nomes das trilhas existentes traduzidos nos 5 idiomas.

## Visual

- Largura máxima de 1300 px.
- Listas nativas (`select`) agora escuras (`color-scheme: dark`).
- Seletor de idiomas reproduzindo o do CS2 PRO: globo, bandeira e seta; lista com destaque ciano e check.
- Favicon a partir do ícone enviado pelo dono.
