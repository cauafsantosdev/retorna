# AGENTS.md — Retorna

## Missão

Construir um protótipo demonstrativo funcional do Retorna, um SaaS B2B de gestão de serviços e manutenções recorrentes. O produto acadêmico é um anteprojeto; este código é um protótipo adicional, não um SaaS comercial completo. Priorize o ciclo cliente/equipamento → orçamento → OS → acompanhamento → entrega → próxima manutenção → retorno.

## Fonte de verdade e escopo

- Leia `docs/SPECIFICATION.md`, `docs/IMPLEMENTATION.md` e `docs/INFRASTRUCTURE.md` antes de trabalhar. As decisões deste pacote consolidam o relatório final revisado (seções 2, 3, 5.4 e 7) e o escopo aprovado para a demonstração.
- Use o [README](README.md) para a apresentação pública. Registre instruções locais em [Desenvolvimento](docs/DEVELOPMENT.md), contratos em [API](docs/API.md), o roteiro em [Demonstração](docs/DEMO.md) e procedimentos da VPS em [Implantação](docs/DEPLOYMENT.md). Preserve os [prompts individuais](prompts/) como registro do processo.
- Em caso de conflito, não invente requisitos nem modifique os documentos acadêmicos; explique o conflito e mantenha o escopo demonstrativo. Não represente recursos simulados como serviços reais. Não adicione faturamento acadêmico ou projeções financeiras ao dashboard da empresa demonstrativa.
- Execute somente a etapa solicitada; preserve entregas anteriores e não faça refatorações amplas sem necessidade. Se houver restrição de tempo ou ambiente, priorize o fluxo central e registre explicitamente os itens pendentes.

## Stack e arquitetura

- Monorepo: `backend/` (FastAPI, Python, SQLAlchemy 2 síncrono, Pydantic, Alembic, uv), `frontend/` (Next.js App Router, TypeScript estrito, pnpm, Tailwind CSS, shadcn/ui, Lucide). PostgreSQL. Use versões estáveis compatíveis e lockfiles versionados; não dependa de tags `latest`.
- Frontend: TanStack Query para dados remotos quando útil; React Hook Form e Zod para formulários; dnd-kit para reordenação acessível (ofereça também botões subir/descer); Recharts para gráficos. Não duplique regras de negócio críticas no frontend.
- API REST prefixada `/api/v1`. Use módulos por domínio, serviços para regras de negócio e transações; evite arquitetura excessiva. Armazenamento com interface pequena: volume local no desenvolvimento e boto3/S3 compatível com R2 em produção.
- Docker desde o primeiro commit: executar instalações de dependências, migrações, testes, lint e builds de aplicação em containers. Git, Docker e ferramentas do sistema já existentes podem ser usados no host. Não instalar Python/Node ou serviços da aplicação no host. Não introduzir Redis, Celery, Kubernetes, Terraform, microsserviços ou MinIO.
- Código, identificadores e docstrings em inglês (Google style para funções/classes não triviais); UI, mensagens ao usuário, dados fictícios e documentação operacional em português-BR. Commits em português, formato `tipo(escopo): descrição`.

## Segurança e dados

- Use somente dados fictícios; não inclua CPF, telefone, e-mail, placa ou foto de pessoa real. Segredos e `.env` reais nunca entram no Git. `.env.example` só contém variáveis, placeholders e valores locais não sensíveis. Nunca imprima tokens, senhas, URLs assinadas ou conteúdo de `.env.prod` em logs.
- Autenticação por sessão opaca, revogável, expiração e cookie HttpOnly, SameSite=Lax e Secure em HTTPS; hash de senha Argon2id. Cookies/sessões não são tokens de armazenamento local. Autorize operações no servidor por perfil e escopo de empresa; frontend não é barreira de segurança. Defina e teste proteção CSRF para mutações autenticadas, com verificação de origem confiável e token quando aplicável. Negue por padrão.
- Portal de acompanhamento usa token aleatório criptograficamente forte (>= 128 bits de entropia), digest persistido, revogação/rotação e escopo por OS. Não usar ID sequencial como autorização. Respostas públicas com projeção explícita de campos permitidos; nunca serializar entidades internas diretamente. Não registrar token no log, nem expor em referer/analytics; usar `Referrer-Policy: no-referrer`, `Cache-Control: no-store`, `noindex` e ausência de recursos de terceiros na página pública. Limitar tentativas de autenticação e ações sensíveis; não depender de segredo na interface.
- Evidências privadas por padrão. Autorização para upload e leitura; acesso público somente se o anexo tiver sido explicitamente compartilhado naquela OS. Validar conteúdo (tipo real, não só extensão), tamanho e quantidade; rejeitar SVG/HTML/executáveis. Chaves aleatórias de objeto; não usar nomes de arquivos como caminho. Preservar privacidade, evitar metadados sensíveis em imagens; não publicar buckets.
- Restrições e integridade no banco (FKs, unicidade, transações). Valores monetários com Decimal/NUMERIC, arredondamento em centavos; timestamps UTC, exibição America/Sao_Paulo e pt-BR. Datas de manutenção são datas civis locais. Histórico, orçamento aprovado, etapas e checklist da OS não podem ser reescritos por edição de modelos. Não destruir dados históricos.

## Experiência de uso

- Desktop e mobile completos para área da empresa e portal do cliente; não é aplicativo nativo. UI em português, visual claro, azul-escuro e verde-petróleo, contraste adequado, navegação por teclado e toque, foco visível. Não criar botões que não funcionam.
- Exibir estados de carregamento, vazio, erro, confirmação e feedback de sucesso. Formulários com rótulos e erros por campo; ações destrutivas com confirmação. Tabelas em mobile viram cards ou listas; sem overflow horizontal de página.
- Use dados persistidos para dashboard e fluxos reais; seed é fictício, reproduzível e relativo à data de execução. Notificações e fiscal devem ter rótulos inequívocos de simulação. Não realizar chamadas externas reais a Meta/SES/IntegraNotas/Asaas/Mercado Pago.
- Não fazer overengineering: um backend modular e um frontend. Se houver redução de escopo, nunca cortar fluxos personalizáveis, checklist, fotos/evidências, acompanhamento público ou recorrência sem autorização.

## Rotina de trabalho

1. Inspecione o repositório, status do Git, instruções e implementação existente; não sobrescreva mudanças do usuário.
2. Implemente a etapa inteira, incluindo backend, migrações, frontend e testes pertinentes. Não declare sucesso por build ou mock isolado.
3. Rode os comandos de verificação disponíveis em Docker (`make lint`, `make test`, `make typecheck`, `make build`, smoke checks conforme etapa; E2E nas etapas com UI). Se um teste não puder rodar, explique por quê e não afirme aprovação.
4. Atualize a matriz de progresso de `docs/IMPLEMENTATION.md` com arquivos, testes efetivamente executados e pendências. Preserve decisões de escopo e critérios.
5. Revise `git diff`, segredos, migrations e efeitos fora do escopo. Não faça push, deploy remoto, alteração de infraestrutura ou acesso à VPS sem autorização explícita. Prepare um commit local atômico somente se solicitado pelo usuário/prompt; se não puder, deixe a mensagem sugerida. Nunca inclua mudanças alheias.
6. Responda de forma objetiva com entregas, comandos e resultados reais, como testar manualmente e bloqueios. Não espere por aprovação de decisões menores: use defaults deste pacote; só peça informação quando imprescindível.
