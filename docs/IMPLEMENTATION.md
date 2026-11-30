# Plano de implementação e registro de progresso

## Princípio

Dez prompts principais em ordem. Cada etapa entrega uma fatia funcional e verificável (backend + frontend quando aplicável), não uma promessa de que o código estará pronto após exatamente dez interações. Use `AGENTS.md` e `SPECIFICATION.md` como contrato; `INFRASTRUCTURE.md` para ambiente/deploy. Se um prompt precisar de correções, resolva antes de avançar. Preserve estado funcional e registre resultados reais. Não mudar valores do relatório final.

## Cronograma de implementação

| Etapa | Entrega | Modelo sugerido, se disponível no seu Codex | Commit sugerido |
|---|---|---|---|
| P01 | Bootstrap, Docker, arquitetura, layout, health e pipeline de verificação local | Astra High (ou modelo de engenharia mais capaz, esforço alto) | `chore(projeto): inicializa monorepo e ambiente Docker` |
| P02 | Autenticação, usuários, empresa e permissões | Sol High | `feat(auth): implementa sessao empresa e permissoes` |
| P03 | Clientes, equipamentos, catálogo e seed básico | Sol High | `feat(cadastros): implementa clientes equipamentos e catalogo` |
| P04 | Orçamentos, OS e modelos de etapas personalizáveis | Astra High | `feat(ordens): implementa orcamentos e fluxos configuraveis` |
| P05 | Checklists, anexos e storage local/R2 | Astra High | `feat(ordens): adiciona checklists e evidencias` |
| P06 | Portal público seguro e aprovação digital | Astra High | `feat(portal): adiciona acompanhamento e aprovacao` |
| P07 | Recorrência, dashboard, notificações e fiscal simulados | Sol High | `feat(recorrencia): implementa retornos indicadores e simulacoes` |
| P08 | Landing, seed integral, UX/responsividade | Astra High | `feat(demo): finaliza experiencia responsiva e dados demonstrativos` |
| P09 | Auditoria funcional, visual e de segurança; correções mínimas | Astra Extra High | `fix(qualidade): corrige falhas da auditoria do prototipo` |
| P10 | CI/CD, imagens, Compose produção, runbook e smoke | Astra High | `ci(deploy): prepara publicacao e implantacao na VPS` |

Os nomes dos modelos são sugestões adotadas na conversa, não garantia de disponibilidade no menu ou de limites. Se não estiverem disponíveis, use o modelo mais adequado disponível com esforço alto para arquitetura/segurança e médio/alto para CRUDs; não gaste Extra High em tarefas triviais. Uma sessão por etapa é aceitável: os arquivos e commits preservam contexto. Não paralelizar mudanças nos mesmos modelos, migrações ou componentes de UI.

## Gates

- **Após P01:** `make up`, health, lint/test/typecheck/build disponíveis e funcionais; migrations base, ambiente reproduzível. Não exigir UI funcional de domínios ainda não implementados.
- **Após P04:** login, CRUDs, fluxo personalizável, orçamento/OS e histórico persistentes; snapshots de fluxo e preços preservados. Sem integração real.
- **Após P06:** fluxo vertical funcional, checklist, upload, portal, aprovação e transições. Autorização pública/privada testada. Estes são diferenciais obrigatórios.
- **Após P08:** recorrência e dashboard com dados persistidos, seed realista, simulações marcadas, landing, desktop/mobile. Demonstrar ciclo completo de ponta a ponta localmente.
- **Após P09:** bateria de testes, E2E desktop/mobile, screenshots sem clipping/overflow, revisão de segurança, demo restaurável. Bloqueios críticos devem ser corrigidos antes de expor ao público.
- **Após P10:** imagens construídas, Compose e workflows validados, runbook sem placeholders não identificados. Deploy real somente depois de o usuário fornecer/configurar segredos e autorizar; validar smoke e disponibilidade em produção, ou registrar explicitamente não implantado.

## Prioridade em caso de prazo curto

Não cortar personalização de etapas, checklist, evidências, portal/decisão digital, recorrência e responsividade. Se precisar, reduzir: dashboards secundários (manter indicadores centrais), layout Kanban (lista responsiva suficiente), edição de configurações pouco usadas, catálogo sofisticado, landing longa, pesquisa/relatórios avançados e histórico visual de simulações. Nunca substituir persistência central por mocks nem rotular simulação como integração real. Não sacrificar autenticação, autorização, integridade de dinheiro e privacidade. Documentar qualquer redução e pedir decisão somente se implicar remover requisito essencial. Implementar local antes de cuidar do deploy remoto.

## Registro de execução (preencher a cada etapa)

| Etapa | Estado | Commit real | Comandos executados / resultados | Pendências |
|---|---|---|---|---|
| P01 | Concluída | `:/inicializa monorepo e ambiente Docker` | `make build up migrate health test lint typecheck e2e` em Docker. Revisão `0001_baseline`, quatro verificações HTTP 200, 4 testes pytest e 12 testes Playwright aprovados em seis dimensões. Lint, formatação e tipos aprovados. | E2E de domínio previsto para as etapas funcionais. |
| P02 | Concluída | `:/implementa sessao empresa e permissoes` | `make lint test typecheck build up migrate health e2e` em Docker. 15 testes pytest e 18 Playwright em seis tamanhos de tela. Migração `0002_auth` aplicada e quatro verificações HTTP 200. | Provisionamento no banco local por `make seed` com senha escolhida no terminal. |
| P03 | Concluída | `:/implementa clientes equipamentos e catalogo` | `make lint typecheck build up migrate health test e2e` em Docker. Revisão `0003_registry`, quatro verificações HTTP 200, 23 testes pytest e 20 testes Playwright. Fluxo de cadastros aprovado no desktop e em 390 px. | Integração do histórico com OS e cópias dos preços nos orçamentos na P04. |
| P04 | Concluída | `:/implementa orcamentos e fluxos configuraveis` | `make lint typecheck test build up migrate health e2e` em Docker. 28 testes pytest, esquema sem divergência e revisão `0004_orders` aplicada. Quatro verificações HTTP 200. No Playwright, 20 aprovados e quatro combinações omitidas pela configuração do cenário completo, exercitado em 1920 e 390 px. | Primeiro acesso no banco de desenvolvimento requer `make seed` para escolher a senha. A decisão pelo portal pertence à P06. |
| P05 | Concluída | `:/adiciona checklists e evidencias` | `make lint typecheck test build e2e` em Docker. 36 testes pytest, esquema sem divergência e 20 testes Playwright aprovados. O checklist e a galeria foram exercitados nas seis dimensões. Houve quatro omissões previstas no cenário de cadastros. `make up migrate health down up health` em pilha isolada com volumes preservados. A revisão `0005_evidence` manteve as OS da P04, a API aceitou 10 MiB e rejeitou um byte acima, e o download autenticado manteve o mesmo SHA-256 após recriação. | R2 real a verificar no deploy. O adapter S3 foi exercitado com stub. A entrega de evidências ao cliente pertence à P06. |
| P06 | Concluída | `:/adiciona acompanhamento e aprovacao` | `make lint typecheck test build e2e` em Docker. 41 testes pytest e 20 testes Playwright aprovados, com quatro omissões previstas no cenário de cadastros. Portal exercitado em 1920 e 390 px. `make up migrate health` em pilha isolada, com quatro HTTP 200 e migração de dados da P05. Caddy 2.10.2 local validado com foto pública, link inválido e falha de upstream. | Conferência do Caddy real, HTTPS e R2 na implantação autorizada. |
| P07 | Concluída | `:/implementa retornos indicadores e simulacoes` | `make lint typecheck test build up migrate health e2e` em Docker. 47 testes pytest e esquema sem divergência. 20 testes Playwright aprovados e quatro omissões previstas no cenário de cadastros. O fluxo de retorno e simulações passou em 1920 e 390 px. A atualização de `0006_portal` para `0007_recurrence` preservou os registros anteriores em banco isolado. Quatro verificações HTTP 200 e seed repetido com os mesmos quatro retornos. | — |
| P08 | Concluída | `:/finaliza experiencia responsiva e dados demonstrativos` | `make lint typecheck test build up migrate health` em Docker. 48 testes pytest, esquema sem divergência e quatro respostas HTTP 200. `make e2e` em rede Docker interna com 26 testes aprovados e quatro omissões previstas no cenário separado de cadastros. Fluxo do §7 em 1920 e 390 px. Revisão visual em seis tamanhos. `make demo-build`, `make demo-up` e `make reset-demo` verificados em pilha descartável, com inicialização e reset usando as imagens locais. | — |
| P09 | Concluída em ambiente local | `:/corrige falhas da auditoria do prototipo` | `make lint test typecheck build` em Docker, 49 testes pytest e esquema Alembic sem divergência. `make e2e` com 26 aprovados, quatro combinações de cadastros previstas como omitidas e 75 capturas inspecionadas. `make up migrate health`, seed repetido, reinício, Caddy local e demo offline conferidos. | HTTPS, proxy, PostgreSQL e R2 reais, restauração e limites do ambiente público a validar na implantação autorizada. |
| P10 | Preparada para implantação | `:/prepara publicacao e implantacao na VPS` | `make lint typecheck test build` em Docker, 49 testes pytest, nenhuma divergência Alembic e build adicional do frontend com o DNS de produção. `make e2e` com 26 aprovados e quatro omissões previstas. Compose, actionlint, ShellCheck e blocos Bash do guia aprovados. Smoke Docker com TLS local, dois SHAs, backup/restauração e rollback compatível, com recusa de revisão incompatível. `make demo-build` e `make demo-up` em namespace sem rede após preparação. | Publicar no GHCR, confirmar acesso e topologia vivos, configurar DNS/Caddy/DB/R2, executar seed e validar HTTPS, login, OS, R2, monitoramento e cópia dos objetos no destino. |

## Decisões técnicas e desvios

Registrar aqui somente decisões efetivamente tomadas, incompatibilidades resolvidas, alterações de contrato, riscos remanescentes e testes não executados. Não apagar pendências antigas sem resolução. Formato: etapa/data, decisão, motivo, consequências.

### P01 · 28 de novembro de 2026

Entregas em `backend/{app,alembic,tests}`, `frontend/{app,components,lib,tests}`, Dockerfiles, lockfiles, `compose.yaml`, `.env.example`, `Makefile`, `scripts/health.mjs` e README. A referência Git da matriz resolve o próprio commit da etapa com `git rev-parse --short ":/inicializa monorepo e ambiente Docker"`.

Na conferência da falha real, o PostgreSQL local foi parado. A chamada pelo frontend retornou 200 em liveness e 503 em readiness. Após religar o banco, a readiness voltou a 200. O ciclo `make down up health e2e` manteve a revisão aplicada e passou novamente nos 12 testes de navegador. As capturas do Chromium em 1366 × 768 e 360 × 800 também foram conferidas visualmente.

- A revisão `0001_baseline` estabelece a cadeia Alembic e grava apenas a versão em `alembic_version`. O próximo passo de modelagem, na P02, será empresa, usuário e sessão. Cada domínio posterior acrescentará sua própria revisão, com FKs, restrições e escopo de empresa. Preços aprovados, etapas, checklist e histórico terão snapshots ou registros próprios nas etapas correspondentes.
- As rotas de saúde são síncronas. Liveness independe do banco e readiness executa uma leitura curta no PostgreSQL. O Next encaminha a API pelo DNS interno, mantendo o prefixo e a origem do navegador. O banco dos testes fica em uma rede exclusiva e usa armazenamento temporário.
- O contrato de erro, as convenções de valores monetários, datas civis e timestamps estão no README. O frontend usa fonte local, campos de login desabilitados e um aviso sobre a disponibilidade da autenticação.
- As imagens base são fixadas por digest e as dependências, por lockfile. O ESLint 9 foi mantido para respeitar as versões aceitas pelos plugins da configuração do Next. Essa série encerrou o suporte upstream. Reavaliar quando as dependências aceitarem o ESLint 10.

### P02 · 28 de novembro de 2026

- A revisão `0002_auth` acrescenta `companies`, `users` e `login_sessions` à base da P01. Cada usuário pertence a uma empresa e tem e-mail de login único. As alterações administrativas bloqueiam a linha da empresa na transação e conferem novamente a autorização antes de gravar. Isso preserva o último administrador ativo sob concorrência.
- A API usa Argon2id para senhas e armazena apenas o digest SHA-256 do identificador da sessão. O token CSRF é derivado da sessão via HMAC e a API confere a origem configurada nas mutações. A autorização usa o perfil atual da conta. Desativação e redefinição de senha encerram as sessões do usuário. O limite de login é local por processo e combina cotas por e-mail e global.
- A implementação está em `backend/app/auth/`, com testes em `backend/tests/test_auth*.py`. O frontend usa páginas protegidas no grupo `frontend/app/(workspace)/`, sidebar no desktop e menu no celular. Os testes de navegador usam `compose.e2e.yaml` e `scripts/e2e.sh` com PostgreSQL temporário em uma pilha sem porta publicada. O README documenta as permissões, as rotas e o provisionamento interativo.

### P03 · 28 de novembro de 2026

- A revisão `0003_registry` cria clientes, equipamentos e itens do catálogo. O vínculo do equipamento é fixado na criação e protegido por FK composta com a empresa. Arquivamento e reativação preservam IDs e referências. A API exige arquivar equipamentos ativos antes do cliente e reativar o cliente antes do equipamento.
- Administradores e atendentes gerenciam clientes e equipamentos. Somente administradores alteram o catálogo, e atendentes podem consultar itens e preços. O acesso técnico aos dados necessários à execução será feito pelas OS. A API reutiliza a validação de empresa, permissão, origem e CSRF da P02.
- `backend/app/registry/` reúne modelos, rotas, validação, paginação e seed. O frontend em `frontend/app/(workspace)/[directory]/` e `frontend/components/registry/` apresenta tabelas no desktop e cards no celular. O seed tem três clientes, quatro equipamentos e sete itens do catálogo com IDs estáveis e preserva as edições existentes.
- O README descreve as rotas, o vínculo `company_id, customer_id, equipment_id` e os preços decimais. Os detalhes exibem o estado vazio do histórico. A etapa P04 passará a consultar as OS vinculadas e manterá as cópias dos preços ao emitir orçamentos.

### P04 · 29 de novembro de 2026

- A revisão `backend/alembic/versions/0004_orders.py` cria modelos de fluxo, orçamentos, itens, OS e eventos. Cada OS copia as etapas em uma lista ordenada com nome, cor e visibilidade. Uma transição que envolva etapa interna só pode gerar evento interno. O banco impede alterações e exclusões de eventos do histórico.
- `backend/app/orders/` calcula subtotais com `Decimal` e arredondamento por item. O envio fixa a versão. A decisão manual registra origem, autor e instante. Uma revisão antes do início da execução cria outro rascunho e atualiza o vínculo da OS aberta na mesma transação, preservando itens, valor e decisão da versão anterior.
- Início, finalização e cancelamento são ações explícitas. A API serializa mutações por empresa e verifica novamente a permissão dentro da transação. A repetição do mesmo encerramento conserva o instante e o único evento original. O encerramento oposto e as alterações operacionais posteriores retornam conflito.
- `frontend/components/orders/` e as rotas `/configuracoes/fluxos`, `/orcamentos` e `/ordens` permitem realizar o ciclo no painel. A lista responsiva tem busca e filtros. Os detalhes dos clientes e equipamentos consultam as OS vinculadas. O seed inclui oficina com as oito etapas do relatório, assistência técnica e climatização, com exemplos de OS nos três estados.
- `backend/tests/test_orders.py` usa schemas temporários de PostgreSQL com as migrações reais para testar escopo de empresa, papéis, transações, snapshots, revisões e concorrência. `frontend/tests/orders-flow.ts` exercita o fluxo com arraste no desktop e botão de reordenação no celular. O cenário do técnico em `frontend/tests/auth.spec.ts` verifica acesso à OS e restrição de orçamento nas seis dimensões.

### P05 · 29 de novembro de 2026

- A revisão `backend/alembic/versions/0005_evidence.py` cria modelos por serviço, itens próprios da OS e anexos vinculados por FKs compostas. As OS anteriores mantêm o fluxo de finalização sem checklist associado. O seed cria uma OS separada com o checklist de bancada.
- `backend/app/orders/checklists.py` copia nome, descrições, ordem e obrigatoriedade para a OS. Administradores e atendentes podem selecionar ou substituir o modelo enquanto o checklist estiver intacto e a OS aberta. Qualquer verificação registrada impede a troca. A finalização verifica os itens obrigatórios sob o mesmo bloqueio de gravação da OS.
- `backend/app/evidence/` limita bytes durante a leitura multipart, valida o conteúdo, recodifica fotos sem EXIF e mantém as chaves privadas no banco. A API autentica e autoriza uploads e downloads por empresa e OS. A chave é reservada antes da gravação do arquivo. A remoção torna o arquivo imediatamente inacessível e preserva responsável e data. Uma falha na exclusão física pode ser tratada pelo comando de limpeza documentado no README.
- `frontend/components/orders/` oferece edição do modelo, checklist e progresso na OS e galeria com seleção de câmera, arquivos e envio com progresso. O encaminhamento local em `frontend/app/api/v1/orders/[orderId]/attachments/route.ts` transmite o formulário diretamente à API e preserva a mesma origem do navegador. Administradores e atendentes podem registrar a autorização de compartilhamento. O acesso do cliente pertence à P06.

### P06 · 29 de novembro de 2026

- A revisão `backend/alembic/versions/0006_portal.py` acrescenta `public_access_tokens` com vínculo por empresa e OS, expiração, revogação e unicidade do link ainda não revogado. A credencial tem 256 bits aleatórios e o banco guarda seu digest SHA-256. A rotação revoga o acesso anterior na mesma transação. A migração atribui referências públicas opacas às evidências existentes e mantém o motivo de espera privado até publicação explícita.
- `backend/app/portal/` projeta os campos autorizados da OS, do orçamento enviado, dos eventos públicos e das evidências compartilhadas. A etapa interna usa a última etapa publicada ou uma mensagem neutra. A API revalida o token e a associação da evidência em cada acesso. O bloqueio por empresa serializa decisões pelo portal com decisões manuais, revisões, encerramentos e revogações. O resultado fica na versão decidida com data e origem.
- `frontend/app/acompanhar/` apresenta status, orçamento, timeline e galeria sem exigir cadastro ou sessão do cliente. O painel em `frontend/components/orders/` permite gerar, copiar, rotacionar e revogar o link, com QR local e validade padrão de 30 dias. A interface mostra o resultado da decisão com atualização manual da OS ou do orçamento.
- Os testes em `backend/tests/test_portal.py` e `frontend/tests/portal-flow.ts` verificam privacidade, aprovação e rejeição, concorrência com decisão manual, replay, expiração, escopo, mudança de etapa e revalidação da galeria. O smoke test no Caddy reproduziu a atualização a partir de `0005_evidence` com OS e foto preexistentes e validou os cabeçalhos no portal, na API, na foto e na falha de upstream. Os tokens de ensaio ficaram ausentes dos logs de Caddy, Next e FastAPI. A interface foi conferida visualmente no desktop e a 390 px.

### P07 · 29 de novembro de 2026

- A revisão `backend/alembic/versions/0007_recurrence.py` cria retornos, registros de notificações, simulações fiscais, limiar de inatividade por empresa e valor opcional para OS sem orçamento. As OS preexistentes mantêm o valor em branco quando não têm orçamento. As FKs dos retornos incluem o cliente, o equipamento e a empresa das OS associadas.
- `backend/app/recurrence/` permite agendar manualmente ou vincular a próxima manutenção à OS finalizada. O bloqueio de escrita da empresa e a unicidade dos vínculos preservam a mesma OS em tentativas concorrentes. A nova OS passa pelo fluxo normal de orçamento e checklist. O encerramento atualiza o retorno na mesma transação e mantém os dois atendimentos no histórico. A agenda usa `DATE` e a inatividade deriva da última finalização, com limiar inicial de 180 dias.
- Os indicadores consultam o PostgreSQL e usam os limites civis de São Paulo. Somam o orçamento aprovado ou o valor registrado para serviço sem orçamento na finalização do atendimento. O ticket médio usa as OS finalizadas que têm valor informado. O gráfico agrega as finalizações do período por mês, e a previsão acompanha os retornos agendados para os próximos 30 dias. Agenda, períodos, tipos de valor e permissões estão documentados no README.
- Em `frontend/app/(workspace)/` e `frontend/components/recurrence/`, a área da empresa tem agenda, ficha e conversão do retorno, aba de inativos, dashboard com Recharts e histórico das simulações. Administrador e atendente agendam retornos e simulam mensagens. A simulação de NF-e ou NFS-e é restrita ao administrador e a uma OS finalizada, com um identificador local por OS. Os registros de simulação ficam no PostgreSQL.
- O seed inclui atendimentos passados e retornos agendados, vencidos e sem valor definido, com datas relativas ao primeiro provisionamento de cada exemplo. `backend/tests/test_recurrence.py` verifica os vínculos, o escopo e as permissões, o limite de inatividade, a concorrência e métricas para valores conhecidos. `frontend/tests/recurrence-flow.ts` continua o cenário do portal após a aprovação e cobre a operação no desktop e em 390 px.
- A conferência local gerou o OpenAPI das novas rotas e verificou a agenda e o dashboard com dados do seed em 1920 e 360 px. O fluxo no navegador também cobre agendamento manual sem estimativa e cancelamento com confirmação.

### P08 · 29 de novembro de 2026

- A landing em `frontend/app/page.tsx` mostra a proposta, os públicos, o ciclo de serviço, Starter a R$ 79/mês, Pro a R$ 149/mês, Enterprise sob consulta e automações e integrações a partir de R$ 49/mês. O CTA abre o login. A foto `frontend/app/bancada.webp` foi gerada com ImageGen e é servida localmente.
- A marca em `frontend/components/brand.tsx`, o drawer e os atalhos em `frontend/components/workspace-shell.tsx` e `frontend/components/orders/` facilitam navegação e toque. A revisão em `frontend/components/registry/` e `frontend/app/acompanhar/` ajusta filtros, navegação por foco e orçamento no portal. Foram conferidas capturas da landing, painel, clientes, menu, OS, checklist, upload e portal em 1920 × 1080, 1366 × 768, 1280 × 720, 768 × 1024, 390 × 844 e 360 × 800, conforme aplicável. O Playwright verificou foco, rolagem, ausência de overflow e reflow equivalente a 200% no projetor. O celular foi emulado no Chromium.
- `backend/app/auth/seed.py`, `backend/app/{demo,registry/seed,orders/seed}.py` e o seed de recorrência provisionam os três perfis, dados históricos relativos, uma OS com orçamento enviado e timeline, checklist parcialmente preenchido e evidências públicas e privadas geradas localmente. O teste de seed em `backend/tests/test_demo.py` exercitou retomada após interrupção de escrita no armazenamento, sigilo inicial da evidência pendente e preservação de edições, senhas, estado dos usuários e dados de outra empresa. O esquema segue na revisão `0007_recurrence`.
- O reset em `scripts/demo.sh` e `compose.demo.yaml` usa o projeto descartável `retorna-demo-local`, acessível somente pelo loopback. O teste recriou os dados da apresentação e preservou uma empresa e um arquivo de controle em um projeto de desenvolvimento independente. Foram conferidos bloqueios por ausência de terminal, confirmação incorreta, ambiente de produção, Docker remoto e colisão com container alheio. A inicialização e o reset foram executados em um namespace sem rede, com imagens preparadas. A CLI de seed também recusou execução implícita e senha compartilhada ou repetida no modo de produção.
- O README inclui o roteiro de 3–4 minutos em duas janelas, as contas fictícias e o procedimento offline. `frontend/tests/{demo.spec,portal-flow,recurrence-flow}.ts` e `scripts/e2e.sh` exercitam a apresentação com registros persistidos, do cadastro de cliente e equipamento até o retorno e as simulações. As capturas são opcionais e excluem formulários de senha, links e QR Codes em exibição.

Prompt da imagem de bancada usado no ImageGen

> Use case: photorealistic-natural. Editorial hero photograph for Retorna, a Brazilian service and maintenance management site. Wide 4:3 composition: from slightly above, anonymous technician's navy-sleeved forearms and hands using a compact precision screwdriver to service an open generic laptop on a light clean workbench. A few neatly placed hand tools, parts tray, teal workshop cabinets softly out of focus, natural daylight, understated deep navy and petroleum teal palette, realistic textures. Frame out faces and any identity. No logos, lettering, screens with text, paperwork, serial numbers, plates, or watermarks.

### P09 · 29 de novembro de 2026

A auditoria começou na `37424cf`, com as etapas P01–P08 concluídas e a árvore de trabalho limpa. A revisão Alembic de referência é `0007_recurrence`. O ambiente de integração usa PostgreSQL e armazenamento local descartáveis. O ensaio de reinício usa volumes próprios para conferir a persistência.

| Critério | Evidência conferida |
|---|---|
| F01 · Acesso e perfis | `test_auth*.py` e `auth.spec.ts` conferem sessão HttpOnly, revogação, expiração, desativação, CSRF e origem, último administrador e escopo de empresa. Configuração de cookie Secure e exigência de HTTPS verificadas nos testes de produção. |
| F02 · Cadastros | `test_registry.py` e `registry.spec.ts` verificam busca, filtros, persistência, preço, arquivamento e vínculo cliente/equipamento. Os detalhes consultam o histórico de OS pela API. |
| F03 · Fluxos | `test_orders.py` e `orders-flow.ts` verificam arraste, botões de reordenação, snapshot, transições e histórico. `auth.spec.ts` confere a entrada e a devolução de foco do editor e reordenação por teclado nas seis dimensões. |
| F04 · Orçamentos e OS | `test_orders.py` e `test_portal.py` verificam centavos, versões e valores preservados, concorrência, repetição de decisão, rejeição e regras de início e encerramento. O E2E percorre criação, envio, aprovação e entrega com registros persistidos. |
| F05 · Checklist | `test_checklists.py` e `checklists-flow.ts` conferem snapshot, autoria, preservação de checklist iniciado e bloqueio de finalização com item obrigatório pendente. |
| F06 · Evidências | `test_evidence.py`, `test_storage.py`, `test_portal.py` e E2E conferem tipo real, limite do formulário e da galeria, rejeição de tipos proibidos, sanitização de imagens, download, privacidade e recuperação de falhas. Via Next, um PDF privado de 10 MiB retornou 201 e um byte a mais retornou 413. Após recriar os containers, os hashes SHA-256 das duas evidências do seed permaneceram iguais. |
| F07 · Portal | `test_portal.py` e `portal-flow.ts` conferem expiração, rotação, revogação, escopo, cotas, decisão versionada, QR local e ausência de informações internas, etapas ocultas e anexos privados. O Caddy 2.10.2 local respondeu 200 para portal e imagem pública, 404 para credencial inválida e 502 genérico na falha do upstream, sempre com cabeçalhos de privacidade. A credencial de ensaio ficou ausente dos logs da API, Next e Caddy. |
| F08 · Recorrência | `test_recurrence.py` e `recurrence-flow.ts` conferem datas civis, filtros, inatividade, vínculo com a OS original e conversão concorrente idempotente. O retorno fica concluído na finalização do novo serviço. |
| F09 · Dashboard | `test_recurrence.py` confere valores conhecidos, fronteiras de horário de São Paulo, agregações, OS abertas e estimativas separadas. `demo.spec.ts` verifica o dashboard e o gráfico no navegador. Em um ensaio adicional no Chromium, o valor do tooltip coincidiu com o decimal fornecido pela API. |
| F10 · Simulações | `test_recurrence.py` e `recurrence-flow.ts` conferem permissões, persistência, rótulos e idempotência fiscal. |
| F11 · Landing | `demo.spec.ts` confere o CTA, os preços, Enterprise sob consulta, imagem local e ausência de chamadas para outra origem na landing e na área de trabalho ensaiada. |
| F12 · Responsividade | Chromium em 1920 × 1080, 1366 × 768, 1280 × 720, 768 × 1024, 390 × 844 e 360 × 800. Foram inspecionadas 75 capturas de login, landing, painel, clientes, equipamentos, catálogo, editor de fluxo, OS, checklist, galeria, agenda, portal e menu móvel. O DOM foi verificado quanto à largura da página, reflow a 640 px no cenário de projetor, foco, operação por teclado e contraste da borda do campo. O ciclo integral foi exercitado em 1920 e 390 px. |

- Em `backend/app/errors.py` e `backend/app/main.py`, falhas inesperadas usam diagnóstico genérico nos logs, inclusive se a transmissão falhar depois do início da resposta. `backend/tests/test_errors.py` confere mensagens e logs sem detalhes da exceção original.
- Em `frontend/next.config.ts`, agenda e notificações recebem explicitamente `no-store`, `noindex` e referrer de mesma origem. Os ajustes em `frontend/app/globals.css` e `frontend/components/orders/workflows.tsx` tornam os campos e o foco do editor mais visíveis. `frontend/components/recurrence/revenue-chart.tsx` mantém o valor decimal original no tooltip. As verificações e capturas são reproduzíveis em `frontend/tests/`.
- `make lint test typecheck build` executou Ruff, ESLint, Prettier, 49 testes pytest, mypy com 70 arquivos, geração de tipos Next, TypeScript e os dois builds. `make e2e` aprovou 26 cenários. As quatro omissões são as dimensões fora de desktop e 390 px no cenário separado de cadastro completo, conforme a configuração anterior.
- `make up migrate health` em uma pilha nova aplicou a cadeia até `0007_recurrence`, sem diferenças em `alembic check`, com quatro HTTP 200. O seed repetido conservou OS, orçamento de R$ 177,30, datas relativas e arquivos. A recriação dos containers manteve o banco e os objetos. `make demo-build`, `make demo-up` e `make reset-demo` foram verificados com imagens preparadas, namespace de rede isolado para os dois últimos comandos e frontend alcançável pelo loopback.
- A revisão de `compose.yaml`, Dockerfiles e configuração confirmou apenas o frontend publicado em loopback e processos de aplicação como UIDs 10001 e 1000. Consultas auditadas usam parâmetros via SQLAlchemy. A busca por padrões de chaves e tokens nos arquivos versionados e histórico Git ficou sem ocorrências. `pnpm audit --json` analisou 507 dependências e `pip-audit 2.10.0` analisou 56 pacotes instalados no container de verificação, sem avisos nas bases consultadas.
- Limites de verificação: cotas por processo, validação de PDF sem antivírus, testes de S3 com stub e Chromium com emulação de toque. Câmera física, outros navegadores, pacotes do sistema das imagens e carga de produção ficaram fora da verificação. O fragmento do Caddy foi conferido por HTTP local. HTTPS, topologia, credenciais, backup/restauração e R2 do ambiente real dependem da implantação autorizada. `compose.prod.yaml` e CI/CD pertencem à P10.

#### Checklist P09

- [x] Conferir F01–F12, fluxo integral persistido, seed relativo, centavos, snapshots e concorrência.
- [x] Conferir permissões, CSRF, credenciais públicas, anexos, SQL, dependências, portas, processos e logs.
- [x] Executar lint, tipos, integração, builds, migração limpa, reinício e demonstração offline.
- [x] Exercitar E2E e inspecionar capturas nas seis dimensões previstas.
- [ ] Validar as condições do ambiente público na implantação autorizada.

### P10 · 29 de novembro de 2026

- A base foi `fb46482`. O CI em `.github/workflows/ci.yml` executa a bateria no Docker em PRs, pushes em `main` e acionamento manual. A release em `.github/workflows/release.yml` exige sucesso do CI de `main` no SHA exato, publica os dois alvos de runtime no GHCR e usa SSH estrito somente sob opção explícita. O repositório `cauafsantosdev/retorna`, a branch padrão `main` e a visibilidade privada foram conferidos em modo somente leitura.
- `lexos` (`d89f690d8079`) e `nexdwatch` (`4201e16eb493`) usam imagens GHCR por SHA, aliases de serviço, diretório por projeto, `.env.prod` e `.release.env`. NexdWatch também separa a migração. O fluxo mais recente de aplicação, `music-store-ai-agent` (`e8a4db1a9726`), separa Docker CI de release manual, verifica o CI no SHA exato, usa `production`, publica sem deploy por padrão e oferece envio do Compose via SSH com host key validada. O `vps-infra` (`2cd0dbe84ab9`) confirma os caminhos convencionados, redes externas, serviço `postgres`, import de `caddy/sites/*.caddy` e backup compartilhado. As configurações vivas precisam ser confirmadas na VPS. [Lexos](https://github.com/cauafsantosdev/lexos/blob/d89f690d8079/.github/workflows/ci-cd.yml) · [NexdWatch](https://github.com/cauafsantosdev/nexdwatch/blob/4201e16eb493/.github/workflows/ci-cd.yml) · [Music Store](https://github.com/cauafsantosdev/music-store-ai-agent/blob/e8a4db1a9726/.github/workflows/release.yml) · [VPS Infra](https://github.com/cauafsantosdev/vps-infra/blob/2cd0dbe84ab9/docs/DEPLOYMENT.md)
- `compose.prod.yaml`, `.env.prod.example`, `backend/Dockerfile` e `frontend/Dockerfile` entregam runtime standalone, serviços sem portas publicadas, processos não root, rootfs somente para leitura e limites de 0,5 vCPU e 512 MiB. O backend de runtime copia somente o ambiente de dependências de produção, o código e as migrações. O proxy mantém páginas e API na mesma origem. O fragmento Caddy está em `deploy/Caddyfile.retorna.example`.
- `scripts/deploy.sh`, `scripts/ship-release.sh`, `scripts/public-health.sh` e `Makefile` guardam o Compose por SHA, usam lock local e registram estado pendente para retomada. A release faz backup dedicado e executa Alembic uma vez. O rollback exige compatibilidade do head, sem downgrade automático. O seed ocorre em comando explícito e o guia da P10 usa validação/reload apenas do Caddy para a mudança de rota. [Guia operacional](DEPLOYMENT.md)
- No ensaio local, o registro Docker substituiu o GHCR e o Caddy 2.11.4 emitiu um certificado de CA local. Os três health checks, login com cookie seguro, API de OS e página SSR passaram por HTTPS. O portal inválido respondeu 404 e a falha de proxy retornou 502 com cabeçalhos privados. O valor de ensaio ficou ausente dos logs consultados. A primeira migração chegou a `0007_recurrence`. O segundo SHA passou nos health checks, o rollback voltou ao primeiro SHA e a incompatibilidade de esquema bloqueou outra troca. Um dump do Retorna foi restaurado em PostgreSQL isolado. O fluxo de evidências real em R2 e Actions/GHCR/SSH no destino permanecem por validar.

## Checklist de aceite da demo

- [x] Login/logout e perfis com autorização no servidor. Provisionamento seguro da conta demo validado em banco de teste.
- [x] Cadastro/consulta de cliente, equipamento e serviço; histórico consistente.
- [x] Criar/editar/reordenar modelo de fluxo, escolher na OS, manter snapshot.
- [x] Criar orçamento com itens e total calculado; enviar, aprovar/rejeitar versão pelo portal.
- [x] Abrir OS, diagnóstico, prazo/motivo, histórico e etapas personalizadas.
- [x] Técnico no celular completa checklist; finalização bloqueada se item obrigatório pendente.
- [x] Upload de foto/arquivo pelo navegador, visibilidade privada/pública com autorização real.
- [x] Link/QR seguro, portal responsivo, acesso revogável, sem vazamento interno.
- [x] Cliente acompanha status e evidências autorizadas; decisão refletida no painel.
- [x] Finalizar, programar próxima manutenção, listar vencidos/inativos, criar novo atendimento a partir de retorno.
- [x] Dashboard e histórico recalculam a partir de registros e exibem a estimativa das oportunidades em indicador próprio.
- [x] Simulações fiscal e de mensagens identificadas e persistidas localmente.
- [x] Landing com preços corretos e Enterprise sob consulta.
- [x] Desktop, celular, tablet e projetor verificados visualmente. Fluxo completo E2E.
- [x] Seed integral, reset local protegido e roteiro offline conferidos. Build e health locais validados.
- [ ] Build e health em produção, backup e rollback a validar na implantação autorizada.
