# Fase 0 — Auditoria inicial (2026-12-15)

Somente leitura. Fatos comprovados, hipóteses e evidência ausente separados.

## Fatos comprovados

| Área                            | Evidência                                        | Resultado                                                                                                                                 |
| ------------------------------- | ------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------- |
| GitHub CLI                      | `gh auth status` no workspace                    | Token `GH_TOKEN` inválido → sem push por CLI                                                                                              |
| GitHub (conector)               | `list_repos query=GameProAcademy`                | Só `GameProAcademy/cs2-pro-hub` (público, can_push)                                                                                       |
| GitHub (navegador embutido)     | `/organizations/GameProAcademy/repositories/new` | Sessão logada; nome `gamepro-academy` **disponível**                                                                                      |
| Railway                         | `whoami`                                         | Conta `ia@gamepro.academy`, workspace **GamePro CS2** (`2f5c3e3f-…`), plano Hobby                                                         |
| Railway projetos pré-existentes | `list-projects`                                  | `CS2 Pro Parser Worker` (aa2176ec-…), `cs2-pro-parser-lab` (6499df1e-…), `br-a5-recovery-drill-temp` (dffd5add-…) — **nenhum foi tocado** |
| Railway custo                   | `get-bill` período 16/11–16/12                   | Uso US$ 2,82 de US$ 5,00 incluídos; sem limite de uso configurado                                                                         |
| Supabase                        | `list_organizations` / `list_projects`           | Org `GamePro` (`ppjihrwxaoynmdocpafm`), **0 projetos** antes da missão                                                                    |
| Cloudflare                      | `whoami`, `GET /zones`                           | Usuário `site@gamepro.gg`; única zona `gamepro.gg` (Free)                                                                                 |
| Cloudflare R2                   | `GET /r2/buckets`                                | HTTP 403 code 10042 "Please enable R2 through the Cloudflare Dashboard"                                                                   |
| Cloudflare Pages                | `GET /pages/projects`                            | Nenhum projeto                                                                                                                            |
| Hostinger (conta conectada)     | `domains_portfolio_list`                         | uoustore.com, nuvweb.com, buks.space, gamepro.network, glowz.co — **gamepro.academy ausente**                                             |
| DNS gamepro.academy             | dns.google NS                                    | `ns1/ns2.dns-parking.com` (Hostinger)                                                                                                     |
| DNS e-mail                      | dns.google MX                                    | `5 mx1.hostinger.com`, `10 mx2.hostinger.com` — preservar no corte                                                                        |
| hub.gamepro.academy             | dns.google A                                     | `88.223.87.237`, `147.79.72.187` (WordPress atual)                                                                                        |
| hub.gamepro.academy (HTTP)      | `curl` do workspace                              | Bloqueado pelo proxy do ambiente (não é falha do site)                                                                                    |
| Export WXR citado               | uploads da sessão                                | `gamepro.WordPress.2026-12-15(1).xml` **não foi anexado**                                                                                 |

## Decisões do dono (sessão de 2026-12-15)

- Repo: criar pelo navegador embutido.
- Supabase: criar o projeto da Academy na org `GamePro` (free).
- Custos: Railway novo projeto autorizado; R2 autorizado (ativação exige cartão no painel → ação do dono).
- DNS/WordPress: o dono fornecerá dados (registros DNS e export completo do Tutor LMS/banco).

## Evidência ausente / bloqueios

1. Conta Hostinger dona de `gamepro.academy` não conectada → DNS de homologação e auditoria TXT/SPF/DKIM/DMARC completa pendentes.
2. Sem acesso ao wp-admin nem ao banco do WordPress → inventário real de cursos/aulas/usuários **não pode ser afirmado**.
3. R2 desativado na conta Cloudflare.
4. Push para GitHub pendente da criação do repositório.

## Hipóteses (não verificadas)

- `gamepro.academy` está em outra conta Hostinger (NS dns-parking + MX Hostinger).
