# Prompts do Codex — Retorna

Execute somente um prompt por vez. Modelos são sugestões conforme disponibilidade na sua conta.


---

# P01 — Bootstrap e arquitetura

**Modelo sugerido:** Astra High, se disponível.

Antes de começar, leia `AGENTS.md` e os três arquivos de `docs/`, confira o Git e a última etapa concluída. Trabalhe na base existente, não recomece nem avance para outro prompt. Se o pré-requisito falhar, corrija a base ou reporte bloqueio. Faça as instalações e verificações da aplicação exclusivamente por Docker. Implemente, execute os testes pertinentes, revise `git diff`, atualize `docs/IMPLEMENTATION.md` e o README quando necessário. Não crie mocks para o fluxo real, não mude premissas do relatório e não exponha segredos. Prepare um commit local atômico da etapa após validar, somente com seus arquivos; não faça push ou deploy. Se não puder testar/commitar, informe explicitamente. Ao final, reporte arquivos/funcionalidades, comandos com resultado real, critérios atendidos, teste manual e pendências.

Inicie a implementação P01 do plano. Este repositório contém inicialmente apenas documentação e prompts. Leia o relatório consolidado nos requisitos de `docs/SPECIFICATION.md`; não altere o escopo.

Entregas:
- Inspecione o estado do Git e proponha a estrutura simples indicada em INFRASTRUCTURE. Crie monorepo com backend FastAPI, SQLAlchemy síncrono, Alembic, Pydantic, uv e frontend Next.js App Router/TypeScript, pnpm, Tailwind/shadcn e Lucide. Escolha versões estáveis compatíveis; fixe lockfiles e imagens base. Não instale dependências no host.
- Crie Dockerfiles, Compose local com PostgreSQL persistente, volume local de anexos (a implementação chega no P05), configuração via env, .gitignore e Makefile. Banco de testes isolado; Alembic com migração base; conexão DB e health live/ready; rota frontend leve e smoke same-origin `/api/v1`. Documente e teste comunicação via DNS Compose. Não exponha o Postgres nem a API para o público.
- Estabeleça estrutura visual responsiva, tema e componentes base, login como estrutura sem autenticação falsa. Não adicionar telas com indicadores/ações simulados fora do escopo da etapa. Defina contratos de erros, timezones, money, lint/format e organização de testes.
- Registre decisões de modelagem e plano de migrações no documento de progresso. Não pré-implemente dezenas de entidades sem necessidade; use próximos prompts para evoluir o esquema.

Aceite: ambiente inicial reproduzível; `make up`, `make migrate`, `make health`, lint, teste inicial, typecheck e build executados em Docker; API e frontend comunicam-se, DB readiness funciona. Se ainda não houver E2E de domínio, deixe claro. README inicial com comandos reais. Commit local: `chore(projeto): inicializa monorepo e ambiente Docker`.


---

# P02 — Autenticação e administração

**Modelo sugerido:** Sol High, se disponível.

Antes de começar, leia `AGENTS.md` e os três arquivos de `docs/`, confira o Git e a última etapa concluída. Trabalhe na base existente, não recomece nem avance para outro prompt. Se o pré-requisito falhar, corrija a base ou reporte bloqueio. Faça as instalações e verificações da aplicação exclusivamente por Docker. Implemente, execute os testes pertinentes, revise `git diff`, atualize `docs/IMPLEMENTATION.md` e o README quando necessário. Não crie mocks para o fluxo real, não mude premissas do relatório e não exponha segredos. Prepare um commit local atômico da etapa após validar, somente com seus arquivos; não faça push ou deploy. Se não puder testar/commitar, informe explicitamente. Ao final, reporte arquivos/funcionalidades, comandos com resultado real, critérios atendidos, teste manual e pendências.

Execute P02 a partir do bootstrap aprovado. Implemente F01 e a base de escopo da empresa/perfis prevista na especificação.

- Modele empresa, usuário, papel e sessão revogável; migração incremental. Senhas Argon2id, cookies seguros, expiração/logout, desativação de usuário; autorize no servidor. Implementar proteção CSRF para mutações, verificação de origem, limite básico de tentativas, erros sem revelar existência de conta. Não usar JWT em localStorage ou mock de autenticação.
- Provisionamento seguro de uma empresa e admin fictícios por comando de seed/idempotente, senha via input/variável não versionada. Nunca registrar senha ou incluir credencial pública. Perfis admin/atendente/técnico com matriz de permissões explícita, escopo por empresa obtido da sessão. Impedir desativação do último admin.
- Login/logout, área protegida, navegação responsiva, configurações básicas de empresa, gestão de usuários. Reutilize layout; ações sem permissão devem ser escondidas ou desabilitadas com explicação, mas segurança está na API. Teste no mobile e desktop.

Aceite: login real, persistência após reload, logout revoga sessão, sessão expirada/usuário desativado falham, acesso anônimo e perfil indevido negados; CSRF/mutação de origem indevida negada; nenhum segredo em Git. Rode testes unitários e de integração, lint, typecheck/build; smoke login/logout no navegador se possível. Commit: `feat(auth): implementa sessao empresa e permissoes`.


---

# P03 — Clientes, equipamentos e catálogo

**Modelo sugerido:** Sol High, se disponível.

Antes de começar, leia `AGENTS.md` e os três arquivos de `docs/`, confira o Git e a última etapa concluída. Trabalhe na base existente, não recomece nem avance para outro prompt. Se o pré-requisito falhar, corrija a base ou reporte bloqueio. Faça as instalações e verificações da aplicação exclusivamente por Docker. Implemente, execute os testes pertinentes, revise `git diff`, atualize `docs/IMPLEMENTATION.md` e o README quando necessário. Não crie mocks para o fluxo real, não mude premissas do relatório e não exponha segredos. Prepare um commit local atômico da etapa após validar, somente com seus arquivos; não faça push ou deploy. Se não puder testar/commitar, informe explicitamente. Ao final, reporte arquivos/funcionalidades, comandos com resultado real, critérios atendidos, teste manual e pendências.

Execute P03 (F02). Entregue a primeira fatia operacional do painel.

- Modele Customer, Equipment e CatalogItem com company_id, vínculos, constraints, timestamps, arquivamento, migração. Equipamento genérico (categoria, marca, modelo, identificador opcional), sem exigir placa ou CPF. Catálogo de serviços, peças e materiais, preço Decimal/NUMERIC, status ativo. Validar associação de equipamento ao cliente correto, empresa autorizada e entradas monetárias. Impedir remoção destrutiva de registros referenciados.
- API com busca/filtros/paginação; telas completas de listagem, detalhe, criação e edição, estados vazio/erro e validações. Históricos podem mostrar vazio enquanto não existem OS; não inventar registros de serviço ou números. Deixe contrato claro para integração P04. Perfis conforme F01.
- Amplie seed idempotente com clientes, veículos/equipamentos fictícios e catálogo de oficina, climatização e assistência técnica; dados totalmente sintéticos. Não usar imagens ou contatos pessoais reais. Verifique layouts de tabela/cards em 390px e desktop.

Aceite: cadastrar, editar, consultar e arquivar clientes/equipamentos/itens via UI, busca e filtros funcionais, dados persistidos, relações corretas e autorização cruzada validada. Testes de money/associação e acesso negado. Teste API e navegador; lint/test/typecheck/build. Commit: `feat(cadastros): implementa clientes equipamentos e catalogo`.


---

# P04 — Orçamentos, OS e fluxos configuráveis

**Modelo sugerido:** Astra High, se disponível.

Antes de começar, leia `AGENTS.md` e os três arquivos de `docs/`, confira o Git e a última etapa concluída. Trabalhe na base existente, não recomece nem avance para outro prompt. Se o pré-requisito falhar, corrija a base ou reporte bloqueio. Faça as instalações e verificações da aplicação exclusivamente por Docker. Implemente, execute os testes pertinentes, revise `git diff`, atualize `docs/IMPLEMENTATION.md` e o README quando necessário. Não crie mocks para o fluxo real, não mude premissas do relatório e não exponha segredos. Prepare um commit local atômico da etapa após validar, somente com seus arquivos; não faça push ou deploy. Se não puder testar/commitar, informe explicitamente. Ao final, reporte arquivos/funcionalidades, comandos com resultado real, critérios atendidos, teste manual e pendências.

Execute P04 (F03 e F04, exceto acesso público/decisão pelo portal, que vem em P06). Priorize esta etapa: é o núcleo do produto.

- Modele orçamento e itens com snapshots dos preços/descrições, estados, totais calculados no servidor e imutabilidade após envio. Validar quantidade, valor e precisão; revisão é nova versão/novo orçamento, não mutação silenciosa. Registrar decisão manual com origem, reservando decisão pelo portal para P06.
- Modele workflow template e etapas ordenadas; admin cria/edita/arquiva, personaliza nomes, cores, visibilidade, reordena por drag-and-drop e alternativa acessível. Seed de três fluxos; OS copia snapshot na criação e não muda com o template. Etapas ocultas nunca vazam futuramente ao portal.
- Modele OS, cliente/equipamento, orçamento/serviço, snapshot de etapas, etapa atual, histórico append-only, diagnóstico, prazo, motivo de espera, observações internas/públicas e instruções. Estados de orçamento/ciclo da OS independentes de nomes de etapa. Use uma ação explícita de iniciar execução cobrada quando houver orçamento exigindo aprovação (bloqueie se pendente/rejeitado); finalização/cancelamento explícitos. Não use nome da etapa como regra; defina serviço sem orçamento de forma explícita. Prepare invariantes para checklist em P05 e recorrência P07. Transições autorizadas, histórico com autor/data, finalizar/cancelar idempotentes e concorrência protegida.
- UI completa de orçamento/itens/totais, envio e detalhe, configurações de fluxo e OS com timeline, filtros, mudanças de etapa e ações. Use lista responsiva; Kanban só se não atrasar. Catálogo com snapshots. Seed de OS em diferentes estados.

Aceite: criar fluxo personalizado (inclusive reordenar), criar orçamento e OS usando-o, atualizar etapa e verificar histórico; alterar modelo/preço do catálogo não muda OS/orçamento antigo; usuário sem permissão falha, preço calculado no servidor, orçamento enviado não editável, aprovação pendente/rejeitada bloqueia execução cobrada e finalização, estados encerrados não aceitam alterações operacionais. Testes de transação, permissões, snapshot e UI. Commit: `feat(ordens): implementa orcamentos e fluxos configuraveis`.


---

# P05 — Checklists, anexos e storage

**Modelo sugerido:** Astra High, se disponível.

Antes de começar, leia `AGENTS.md` e os três arquivos de `docs/`, confira o Git e a última etapa concluída. Trabalhe na base existente, não recomece nem avance para outro prompt. Se o pré-requisito falhar, corrija a base ou reporte bloqueio. Faça as instalações e verificações da aplicação exclusivamente por Docker. Implemente, execute os testes pertinentes, revise `git diff`, atualize `docs/IMPLEMENTATION.md` e o README quando necessário. Não crie mocks para o fluxo real, não mude premissas do relatório e não exponha segredos. Prepare um commit local atômico da etapa após validar, somente com seus arquivos; não faça push ou deploy. Se não puder testar/commitar, informe explicitamente. Ao final, reporte arquivos/funcionalidades, comandos com resultado real, critérios atendidos, teste manual e pendências.

Execute P05 (F05 e F06), sem deixar estes requisitos obrigatórios para depois.

- Modelos de checklist por serviço, itens ordenados e obrigatórios; administração, seleção na OS aberta, snapshot por OS, preenchimento com observação, autor/data e progresso. Não trocar modelo preenchido silenciosamente. Integre a regra de finalização: itens obrigatórios pendentes bloqueiam no servidor, independentemente da UI ou nome da etapa. Teste troca/edição de modelo e estado encerrado.
- Implemente contrato de storage, LocalStorage (volume persistente) e S3Storage (boto3 com endpoint/region configuráveis). Produção R2 privado; sem MinIO, sem chamar R2 real nos testes. Teste adapter local e chamadas boto3 com stub, documente como validar R2 no deploy. Metadados e chaves privadas no PostgreSQL; valide autorização por OS e empresa, tamanho real, tipos permitidos, limites, falhas e limpeza de objetos órfãos. Para imagens, validar conteúdo e remover EXIF/reencodar quando necessário; PDF download. Não aceitar SVG/HTML, chaves de usuário, diretório arbitrário ou bucket público. Use download via API após autorização.
- UI de checklist e galeria com envio pelo desktop/mobile, seleção de câmera quando suportada, legendas/categorias, alternância de visibilidade explicitamente autorizada, remoção com confirmação e registro, erro/progresso do upload. Ainda não criar exposição pública até P06. Adicione testes para não acessar anexos de outra OS e para arquivos inválidos/limites.

Aceite: criar modelo, preencher no celular, bloquear finalizar quando incompleto, concluir e finalizar quando válido; foto fictícia anexada de forma persistente e consultável; arquivo privado, ausência de credenciais no frontend; arquivo inválido e acesso indevido bloqueados. Teste persistência após reinício sem destruir volumes, local e stub S3. Commit: `feat(ordens): adiciona checklists e evidencias`.


---

# P06 — Portal público e aprovação digital

**Modelo sugerido:** Astra High, se disponível.

Antes de começar, leia `AGENTS.md` e os três arquivos de `docs/`, confira o Git e a última etapa concluída. Trabalhe na base existente, não recomece nem avance para outro prompt. Se o pré-requisito falhar, corrija a base ou reporte bloqueio. Faça as instalações e verificações da aplicação exclusivamente por Docker. Implemente, execute os testes pertinentes, revise `git diff`, atualize `docs/IMPLEMENTATION.md` e o README quando necessário. Não crie mocks para o fluxo real, não mude premissas do relatório e não exponha segredos. Prepare um commit local atômico da etapa após validar, somente com seus arquivos; não faça push ou deploy. Se não puder testar/commitar, informe explicitamente. Ao final, reporte arquivos/funcionalidades, comandos com resultado real, critérios atendidos, teste manual e pendências.

Execute P06 (F07 + decisão digital F04). Implemente o segundo lado do fluxo central, responsivo no navegador, sem cadastro do consumidor.

- Token de acompanhamento aleatório criptograficamente forte, escopo por OS, digest persistido, TTL e revogação/rotação; gerar/copy link e QR local por operador autorizado. Token só é exibido na criação/rotação; não guardar claro nem usar IDs sequenciais como autorização. Respostas inválidas genéricas. Não incluir token nos logs (Caddy/Next/FastAPI), referrer, analytics ou screenshots de teste publicados. Revogar tokens substituídos; documentar consequência. Limitar tentativas e mutações sensíveis.
- Projeção pública explícita: número da OS, empresa, identificação mínima do serviço/equipamento, etapa pública/timeline, orçamento enviado e sua decisão, informações autorizadas de prazo/atraso/entrega, evidências marcadas públicas. Não serializar ORM inteiro. Se etapa interna, mostrar última informação pública ou neutra. Rota e anexos públicos validam token e associação à OS. Cache-Control no-store, Referrer-Policy no-referrer, noindex, sem recursos de terceiros. Garantir que privados e dados internos nunca apareçam.
- Aprovar/rejeitar orçamento específico enviado pelo portal, com confirmação e registro de data/origem. Controlar concorrência, idempotência, versões, token expirado/revogado, origem de requisições e replay; não chamar assinatura digital jurídica. Refletir decisão no painel e liberar/impedir execução conforme regras.
- UI do portal desktop/mobile, timeline e galeria legíveis, ações de aprovação e atualização por revalidação/refresh, erros e loading. Painel permite copiar/rotacionar link. E2E com dois contextos de navegador (empresa e consumidor) e dois perfis.

Aceite: abrir portal pelo link, ver somente informações autorizadas, aprovar/rejeitar e verificar reflexo no painel, atualizar etapa pelo técnico e confirmar portal, imagem pública funciona e privada não, token inválido/revogado/OS errada falha; evitar caches e logs de token. Verificar UI 390px e desktop. Commit: `feat(portal): adiciona acompanhamento e aprovacao`.


---

# P07 — Recorrência, dashboard e simulações

**Modelo sugerido:** Sol High, se disponível.

Antes de começar, leia `AGENTS.md` e os três arquivos de `docs/`, confira o Git e a última etapa concluída. Trabalhe na base existente, não recomece nem avance para outro prompt. Se o pré-requisito falhar, corrija a base ou reporte bloqueio. Faça as instalações e verificações da aplicação exclusivamente por Docker. Implemente, execute os testes pertinentes, revise `git diff`, atualize `docs/IMPLEMENTATION.md` e o README quando necessário. Não crie mocks para o fluxo real, não mude premissas do relatório e não exponha segredos. Prepare um commit local atômico da etapa após validar, somente com seus arquivos; não faça push ou deploy. Se não puder testar/commitar, informe explicitamente. Ao final, reporte arquivos/funcionalidades, comandos com resultado real, critérios atendidos, teste manual e pendências.

Execute P07 (F08, F09, F10). Complete o ciclo de negócio do Retorna.

- Modele manutenções/retornos com vínculo OS/cliente/equipamento, data civil local, intervalo opcional, serviço, valor estimado e estado. Na finalização, oferecer criar retorno; permitir manual; lista/agenda próximos 7/30/90 dias, vencidos e status. Identificar inativos pelo limiar configurável (default 180 dias, sem histórico separado). Converter retorno em nova OS vinculada de modo idempotente; concluir retorno quando novo atendimento for finalizado. Histórico consistente, sem duplicar OS/receita.
- Dashboard com consultas reais do banco: faturamento gerencial dos serviços finalizados no período, ticket médio, top serviços, OS abertas/distribuição, gráfico mensal e retornos previstos/estimados. Definir filtros e métricas conforme F09, testar com valores conhecidos, garantir que canceladas/rejeitadas e oportunidades não contem como faturamento. Não usar dados do relatório financeiro para a oficina.
- Notificações e fiscal: persistir histórico de mensagem e canal simulados (lembrete e atualização), data/autor/associação, sem enviar; simular emissão de NF-e/NFS-e só para OS finalizada, idempotente, identificador que não pareça chave fiscal real. UI sempre mostra “Simulação”, sem integração real. Não implementar billing, automações externas, Celery/Redis, cron de envio.
- Telas completas, filtros por período e UX mobile; estenda seed com dados relativos à data. Testar retorno criado/finalizado, métricas, valores sem estimativa e permissão para fiscal.

Aceite: finalizar OS com aprovação/checklist válidos → agendar retorno → localizar na agenda/dashboard → gerar nova OS uma única vez → consultar histórico; gráficos/indicadores recalculados; lembrete/fiscal simulados e persistidos. Testes e smoke do fluxo com dados conhecidos. Commit: `feat(recorrencia): implementa retornos indicadores e simulacoes`.


---

# P08 — Landing page, seed e responsividade

**Modelo sugerido:** Astra High, se disponível.

Antes de começar, leia `AGENTS.md` e os três arquivos de `docs/`, confira o Git e a última etapa concluída. Trabalhe na base existente, não recomece nem avance para outro prompt. Se o pré-requisito falhar, corrija a base ou reporte bloqueio. Faça as instalações e verificações da aplicação exclusivamente por Docker. Implemente, execute os testes pertinentes, revise `git diff`, atualize `docs/IMPLEMENTATION.md` e o README quando necessário. Não crie mocks para o fluxo real, não mude premissas do relatório e não exponha segredos. Prepare um commit local atômico da etapa após validar, somente com seus arquivos; não faça push ou deploy. Se não puder testar/commitar, informe explicitamente. Ao final, reporte arquivos/funcionalidades, comandos com resultado real, critérios atendidos, teste manual e pendências.

Execute P08 (F11, F12 e cenário de demonstração). O núcleo deve já estar funcional. Faça acabamento e assegure experiência real de demonstração, não crie funcionalidades alheias ao escopo.

- Landing responsiva com marca e proposta, público-alvo, benefícios e ciclo de atendimento, preços Starter R$79/mês, Pro R$149/mês, Enterprise sob consulta e add-on a partir de R$49/mês. Não exibir R$599 como preço fixo, não inventar limites, não adicionar pagamento real. CTA login/demo sem senha administrativa pública. Sinalize protótipo.
- Harmonize UI do painel e portal: tipografia, cores, espaçamento, estados vazios/erro/loading, formulários, feedback, navegação; sem botões falsos. Em 390px e 360px, tabelas adaptadas, menu drawer, ações acessíveis ao toque, checklist e upload. Validar resoluções 1920x1080, 1366x768, 1280x720, 768x1024, 390x844. Não depender de fontes/recursos externos essenciais; evite texto pequeno no projetor.
- Seed idempotente integral, dados sintéticos e datas relativas, empresa Oficina Horizonte, usuários dos três perfis, modelos, catálogo, OS em estágios úteis, históricos, checklists, evidências fictícias geradas localmente (sem rostos/placas/dados reais), retornos, gráficos. Provisionar senha por input/variável local. `make reset-demo` somente em ambiente local, protegido contra produção e execução indevida; em produção seed explícito e não destrutivo. Documentar comando de login seguro e registros para demonstração, sem credenciais reais.
- Escreva roteiro de 3–4 minutos em README ou docs (empresa+cliente em duas janelas, customização, aprovação, técnico mobile, checklist/foto, transição, finalização, recorrência), opção local offline e dados pré-criados para evitar digitação excessiva. Capture screenshots apenas sem tokens/senhas/dados sensíveis.

Aceite: fluxo integral SPEC §7 em navegadores desktop/mobile, visual coerente, landing correta, seed reproduzível, reset protegido e sem perda de dados alheios. Rodar build/test/E2E e revisar screenshots de telas-chave (não só gerar). Commit: `feat(demo): finaliza experiencia responsiva e dados demonstrativos`.


---

# P09 — Auditoria funcional, visual e de segurança

**Modelo sugerido:** Astra Extra High, se disponível.

Antes de começar, leia `AGENTS.md` e os três arquivos de `docs/`, confira o Git e a última etapa concluída. Trabalhe na base existente, não recomece nem avance para outro prompt. Se o pré-requisito falhar, corrija a base ou reporte bloqueio. Faça as instalações e verificações da aplicação exclusivamente por Docker. Implemente, execute os testes pertinentes, revise `git diff`, atualize `docs/IMPLEMENTATION.md` e o README quando necessário. Não crie mocks para o fluxo real, não mude premissas do relatório e não exponha segredos. Prepare um commit local atômico da etapa após validar, somente com seus arquivos; não faça push ou deploy. Se não puder testar/commitar, informe explicitamente. Ao final, reporte arquivos/funcionalidades, comandos com resultado real, critérios atendidos, teste manual e pendências.

Execute P09 como auditoria independente do código existente, corrigindo somente defeitos necessários. Não redesenhe a arquitetura ou corte os diferenciais para passar testes. Faça inspeção ativa e evidência verificável.

- Compare todos F01–F12 com implementação; percorra o fluxo integral em ambiente limpo, com DB/storage de teste, verificando persistência, seed e dados relativos. Verifique money, snapshots (workflow, checklist e orçamento), decisões concorrentes/duplicadas, finalização, criação de retorno idempotente, dados do dashboard e permissões.
- Teste segurança: sessão/CSRF, papéis e escopo empresa, referências cruzadas, token inválido/expirado/revogado, rota pública sem dados internos ou etapas ocultas, anexos privados/públicos, validação de arquivo, limites e logs/headers/cache. Verifique arquivos versionados e configuração de produção para segredos; não realizar ataque a serviços reais ou VPS. Revise exposição de portas, uso de root, SQL/inputs e dependências; documente limites honestamente. Corrija vulnerabilidades relevantes ao protótipo, sem prometer auditoria profissional completa.
- Testes Playwright desktop/mobile com empresa/técnico/cliente; screenshots de login, dashboard, cadastros, configuração de fluxo, OS, checklist, galeria, recorrência e portal nas resoluções especificadas. Inspecione imagens e DOM/overflow/foco; corrija problemas de contraste, layout, fontes, botões e usabilidade. Se não puder inspecionar imagens, declare isso, não afirme revisão visual realizada.
- Execute lint, testes de integração, typecheck, builds e E2E; verifique fresh migrations, reinício, demo local preparada offline. Liste precisamente cobertura, resultados, riscos restantes e critérios não satisfeitos. Atualize checklist P09 e documentação de demo. Não use bypass, remova testes legítimos nem maquie métricas para aprovação.

Aceite: nenhuma falha crítica no fluxo central, testes obrigatórios executados ou impedimentos explícitos, E2E e screenshots verificadas quando disponíveis. Se bloqueio crítico permanecer, indique “não pronto para exposição pública”. Commit: `fix(qualidade): corrige falhas da auditoria do prototipo`.


---

# P10 — CI/CD e deploy VPS/R2

**Modelo sugerido:** Astra High, se disponível.

Antes de começar, leia `AGENTS.md` e os três arquivos de `docs/`, confira o Git e a última etapa concluída. Trabalhe na base existente, não recomece nem avance para outro prompt. Se o pré-requisito falhar, corrija a base ou reporte bloqueio. Faça as instalações e verificações da aplicação exclusivamente por Docker. Implemente, execute os testes pertinentes, revise `git diff`, atualize `docs/IMPLEMENTATION.md` e o README quando necessário. Não crie mocks para o fluxo real, não mude premissas do relatório e não exponha segredos. Prepare um commit local atômico da etapa após validar, somente com seus arquivos; não faça push ou deploy. Se não puder testar/commitar, informe explicitamente. Ao final, reporte arquivos/funcionalidades, comandos com resultado real, critérios atendidos, teste manual e pendências.

Execute P10 apenas após aprovação do gate P09. Leia INFRASTRUCTURE.md. Prepare os artefatos reais de produção e um runbook, mas NÃO acesse VPS, altere Caddy/DB/R2, faça push ou inicie deploy sem autorização explícita posterior e confirmação dos dados reais. Não peça nem exiba segredos em chat; use placeholders e secrets configurados fora do Git.

- Dockerfiles finais multi-stage, não root, lockfiles congelados, health checks, Next standalone quando compatível; `compose.prod.yaml` com backend/frontend e migração única, sem Postgres/MinIO/Caddy próprios, redes externas configuráveis, sem portas públicas extras, limites iniciais 0,5 vCPU/512 MiB cada, tags SHA/digests. `.env.prod.example` alinhado ao código, Makefile com deploy/health, sem seed/reset em startup. Validar Compose sem imprimir env.
- GitHub Actions CI para lint/test/typecheck/build/E2E com DB isolado e storage local, imagens GHCR por SHA; deploy manual controlado via workflow_dispatch se conexão SSH/Tailscale disponível e aprovada, known_hosts validado, concorrência, credenciais com mínimo acesso. Caso runner não alcance VPS, manter procedimento manual pela estação autorizada, não abrir firewall. Nenhum secret de produção no CI de PR.
- Runbook: bucket privado R2 e token restrito, DB/role exclusivos no Postgres existente, verificar redes/alias e hostname/DNS, Caddy fragmento preserva /api/v1, política de log sem tokens, env protegido, pull das imagens, backup anterior, migration única, up -d, smoke/health e teste de upload/download R2 com arquivo fictício. Rollback por tag anterior e estratégia de migration/restore segura. Integração Uptime Kuma/monitoramento só como procedimento autorizado. Nada de prune/down -v/downgrade destrutivo ou alterações em serviços compartilhados.
- Prepare demonstração local offline (imagens previamente construídas, seed local, sem serviço externo obrigatório) e checklist pré-apresentação. Revise instruções executáveis e comandos que o usuário precisa preencher; indique quais valores faltam: hostname, alias real Postgres, redes, GHCR/repo, bucket e acesso SSH/Tailscale. Não presuma retornoapp.com.br ou acesso disponível.

Aceite: CI e Compose validados localmente até onde ambiente permite, builds/health aprovados, runbook reproduzível, nenhuma credencial versionada. Reporte separadamente “preparado para deploy” e “implantado e verificado”; somente marque implantado após ação explicitamente autorizada e smoke HTTPS + login + OS + R2 no destino. Commit: `ci(deploy): prepara publicacao e implantacao na VPS`.
