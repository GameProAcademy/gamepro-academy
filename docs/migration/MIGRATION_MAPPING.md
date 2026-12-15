# Mapeamento de migração WordPress/Tutor → Academy

Decisões do dono em 2026-12-15 (base: docs/migration/WORDPRESS_AUDIT.md).

| Tema                          | Decisão                                                                                                                                                                                                                                                | Implementação                              |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------ |
| Idiomas                       | **BR é a base.** Estrutura (módulos/aulas/ordem) vem do curso `[BR]`. Outro idioma é casado por posição **somente** quando o nº de módulos e de aulas por módulo é idêntico ao BR; caso contrário a tradução fica `untranslated` e entra no relatório. | importador (a escrever)                    |
| Cursos PT/EN/ES/FR sem par BR | não ocorre nos publicados exceto Bonus EN/ES/FR (0 aulas) → ignorados e listados                                                                                                                                                                       | importador                                 |
| Vídeos                        | **Tudo para Dailymotion.** Dailymotion importa direto; Bunny (517), YouTube (116), Drive/Docs (48), shortcode (5) entram **sem vídeo**, status `draft`, numa lista de re-hospedagem com id de origem e link do WordPress.                              | importador + relatório                     |
| Acesso                        | **Tudo liberado para contas verificadas.** `app_settings.access_mode = "open"`; RPC `start_course` cria a matrícula sob demanda (e-mail confirmado + curso publicado).                                                                                 | migration `20261215000300_open_access.sql` |
| Usuários (26)                 | sem migrar senhas; convite por e-mail/redefinição quando o dono autorizar                                                                                                                                                                              | fase posterior                             |
| Rastreabilidade               | `courses.source_system = 'wp-tutor'`, `source_id` = id do curso BR; `modules.source_id`/`lessons.source_id` = ids de tópico/aula BR                                                                                                                    | schema já pronto                           |

## Correspondência de entidades

| Tutor                                     | Academy                                                                    |
| ----------------------------------------- | -------------------------------------------------------------------------- |
| `courses` [BR] (+ irmãos por idioma)      | `courses` + `course_translations` (pt-BR, pt-PT, en, es, fr)               |
| `topics`                                  | `modules` + `module_translations`                                          |
| `lesson`                                  | `lessons` + `lesson_translations` (título, vídeo por idioma)               |
| `course-category` (duplicadas por idioma) | `categories` com `names` jsonb por locale                                  |
| `[PT]`                                    | `pt-PT` · `[BR]` → `pt-BR` · `[EN]` → `en` · `[ES]` → `es` · `[FR]` → `fr` |
