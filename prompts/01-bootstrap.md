# P01 — Bootstrap e arquitetura

**Modelo sugerido:** Astra High, se disponível.

Antes de começar, leia `AGENTS.md`, `docs/SPECIFICATION.md`, `docs/IMPLEMENTATION.md` e `docs/INFRASTRUCTURE.md`, confira o Git e a última etapa concluída. Trabalhe na base existente, não recomece nem avance para outro prompt. Se o pré-requisito falhar, corrija a base ou reporte bloqueio. Faça as instalações e verificações da aplicação exclusivamente por Docker. Implemente, execute os testes pertinentes, revise `git diff`, atualize `docs/IMPLEMENTATION.md` e a documentação técnica afetada quando necessário. Não crie mocks para o fluxo real, não mude premissas do relatório e não exponha segredos. Prepare um commit local atômico da etapa após validar, somente com seus arquivos; não faça push ou deploy. Se não puder testar/commitar, informe explicitamente. Ao final, reporte arquivos/funcionalidades, comandos com resultado real, critérios atendidos, teste manual e pendências.

Inicie a implementação P01 do plano. Este repositório contém inicialmente apenas documentação e prompts. Leia o relatório consolidado nos requisitos de `docs/SPECIFICATION.md`; não altere o escopo.

Entregas:
- Inspecione o estado do Git e proponha a estrutura simples indicada em INFRASTRUCTURE. Crie monorepo com backend FastAPI, SQLAlchemy síncrono, Alembic, Pydantic, uv e frontend Next.js App Router/TypeScript, pnpm, Tailwind/shadcn e Lucide. Escolha versões estáveis compatíveis; fixe lockfiles e imagens base. Não instale dependências no host.
- Crie Dockerfiles, Compose local com PostgreSQL persistente, volume local de anexos (a implementação chega no P05), configuração via env, .gitignore e Makefile. Banco de testes isolado; Alembic com migração base; conexão DB e health live/ready; rota frontend leve e smoke same-origin `/api/v1`. Documente e teste comunicação via DNS Compose. Não exponha o Postgres nem a API para o público.
- Estabeleça estrutura visual responsiva, tema e componentes base, login como estrutura sem autenticação falsa. Não adicionar telas com indicadores/ações simulados fora do escopo da etapa. Defina contratos de erros, timezones, money, lint/format e organização de testes.
- Registre decisões de modelagem e plano de migrações no documento de progresso. Não pré-implemente dezenas de entidades sem necessidade; use próximos prompts para evoluir o esquema.

Aceite: ambiente inicial reproduzível; `make up`, `make migrate`, `make health`, lint, teste inicial, typecheck e build executados em Docker; API e frontend comunicam-se, DB readiness funciona. Se ainda não houver E2E de domínio, deixe claro. README inicial com comandos reais. Commit local: `chore(projeto): inicializa monorepo e ambiente Docker`.
