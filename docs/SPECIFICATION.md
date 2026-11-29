# Especificação funcional — protótipo Retorna

## 1. Contexto e precedência

O relatório final revisado descreve o Retorna como anteprojeto B2B para oficinas mecânicas, assistências técnicas, manutenção de equipamentos, climatização e refrigeração. A empresa contratante paga a assinatura; gestores, atendentes e técnicos operam o sistema, e o consumidor acompanha apenas a sua ordem de serviço. O relatório (seções 2, 3 e 5.4) prevê web responsiva, etapas configuráveis, histórico, recorrência, indicadores e integrações, sem fixar linguagem/framework. A seção 7 prevê PostgreSQL/RDS, AWS São Paulo, ECS/Fargate, S3 e serviços externos. A implementação abaixo é a decisão demonstrativa aprovada nesta conversa; não altera o produto planejado, os números do relatório ou a arquitetura definitiva. A VPS e R2 são ambiente de demonstração, não implantação comercial AWS.

**Proposta de valor:** “O Retorna não apenas gerencia o serviço de hoje; ele ajuda a garantir o próximo.” Retorno previsto é oportunidade, nunca receita garantida.

## 2. Critérios globais

- Aplicação utilizável por navegador em PC, tablet e celular para a empresa e o cliente. Todos os fluxos principais funcionam com dados persistidos, não dados estáticos de interface.
- Uma empresa fictícia ativa, com modelo de dados preparado para escopo de empresa; sem onboarding multiempresa, isolamento comercial multi-tenant completo ou múltiplas unidades. Todas as consultas e mutações internas devem, mesmo assim, usar o `company_id` autorizado; não confiar em `company_id` enviado pelo cliente. Não implementar cadastro público de empresas/usuários.
- Perfis: **administrador** (usuários, empresa, catálogo, modelos, operações); **atendente** (clientes/equipamentos, orçamentos, OS, agenda, notificações); **técnico** (consultar dados necessários à execução, atualizar OS/checklist/evidências, finalizar conforme regras). Definir permissões explícitas por ação no backend e refletir na UI. Somente administrador administra usuários e modelos; técnico não altera preços, aprovação, faturamento nem permissões. Clientes públicos não têm conta nem acesso ao painel.
- Marca: Retorna; azul-escuro, verde-petróleo, fundo claro; fonte legível e sem excesso de efeitos. Exibir que é protótipo demonstrativo. Idioma pt-BR, moeda BRL, timezone America/Sao_Paulo; preços/contagens de dashboard se referem à empresa fictícia, não às projeções do SaaS.

## 3. Escopo funcional e critérios de aceite

### F01 — Acesso, administração e empresa (P02)

Login/logout por sessão autenticada revogável; conta de demonstração provisionada por comando seguro. Administrador cadastra/edita/desativa usuários e atribui perfil; editar identificação e contato fictício da empresa. Não permitir desativar o último administrador ativo. Não exibir hashes ou segredos. Usuário desativado perde acesso. Testar acesso não autenticado e perfis negados. Sem recuperação por e-mail, MFA de usuários do app ou cadastro público. (MFA do ambiente de hospedagem é recomendada independentemente.)

### F02 — Clientes, equipamentos e catálogo (P03)

CRUD com busca, filtros, paginação, detalhes e histórico; arquivamento em vez de exclusão destrutiva quando referenciado. Cliente com nome, contatos fictícios e observações internas. Equipamento vinculado ao cliente, com categoria/tipo, marca, modelo, identificador opcional e observação; não assumir veículo como único caso. Catálogo simples de serviços, peças e materiais com preço unitário, tipo e estado ativo. Alterações do catálogo não alteram valores de orçamentos já emitidos. Histórico por cliente e equipamento deriva das OS vinculadas. Testar impossibilidade de associar equipamento de outro cliente/empresa. Não implementar estoque, compras, ERP ou importação de planilhas.

### F03 — Fluxos configuráveis (P04, obrigatório)

Admin cria múltiplos modelos de fluxo, nome, descrição, etapas ordenadas, cor de apresentação e visibilidade ao cliente; reordenação por drag-and-drop e alternativa por botões. Ativar/arquivar modelo. Exigir ao menos uma etapa válida e ordem consistente; impedir remover/sobrescrever o fluxo de OS em andamento. Copiar etapas para a OS na criação; alterações no modelo afetam somente novas OS. Mostrar as oito etapas exemplificativas do relatório no seed, com possibilidade de nomes/quantidades diferentes: Recebido, Em avaliação, Orçamento enviado, Aguardando aprovação ou peças, Em execução, Em testes, Pronto para retirada ou entrega, Finalizado. Outros modelos fictícios para assistência técnica e climatização. Não implementar editor de DAG, automações condicionais arbitrárias nem motor BPMN.

**Regra:** etapa visual e estado de negócio são distintos. `status` de ciclo de vida (aberta/finalizada/cancelada), estado do orçamento (rascunho/enviado/aprovado/rejeitado), e etapa atual do fluxo não dependem do texto de uma etapa. Permitir transição entre etapas do snapshot pelo operador autorizado, com histórico append-only de origem/destino, autor e timestamp; etapa de espera com motivo opcional, previsão de conclusão opcional, observação pública separada da interna. Uma etapa intitulada “Finalizado” não deve encerrar a OS sem a ação explícita de finalizar; não permitir atualização operacional após encerramento, exceto leitura. Publicar somente etapas e eventos explicitamente visíveis. Se a etapa atual for interna, mostrar a última informação pública autorizada ou mensagem neutra, sem revelar nome interno.

### F04 — Orçamentos e ordens (P04 + P06)

Orçamento com itens de serviço/peça/material, descrição, quantidade positiva, preço em centavos, total calculado no servidor com Decimal/NUMERIC, status, validade opcional e snapshots de valores. Editar somente rascunho; reenvio/revisão exige nova versão/novo orçamento, nunca alterar valores aprovados. A aprovação ou rejeição pelo portal deve corresponder a uma única versão enviada, registrar data/hora e decisão; proteger contra duplicidade, concorrência e replay de decisão. Não tratar decisão como assinatura digital jurídica. O painel pode registrar decisão manual identificando a origem, sem falsificar decisão do cliente. OS associada a cliente, equipamento, serviço e orçamento (quando houver); pode ser aberta antes da aprovação para diagnóstico, mas não iniciar execução cobrada ou finalizar orçamento exigindo aprovação enquanto estiver pendente/rejeitado. Para serviços sem orçamento, registrar explicitamente essa condição. Cancelamento explícito com motivo e sem faturamento; finalização única com regras de checklist e aprovação. Registrar diagnóstico, informações internas, informações autorizadas, prazo estimado, motivo de espera e instruções de retirada/entrega. Histórico imutável de transições; filtros por status e cliente, busca, lista de OS e visualização em quadro quando viável. Não implementar emissão fiscal real nem gestão de estoque.

### F05 — Checklists técnicos (P05, obrigatório)

Admin cria modelos reutilizáveis por tipo/serviço, itens ordenados e obrigatoriedade. Seleção de modelo ao criar/editar OS aberta, copiando snapshot (descrição, ordem e obrigatoriedade); não substituir silenciosamente checklist já preenchido. Técnico marca verificação, registra observação e autor/data da conclusão. Mostrar progresso; itens obrigatórios incompletos bloqueiam finalização no servidor. Se não houver checklist selecionado, finalização segue outras regras; seed deve demonstrar um checklist associado. Edição posterior do modelo não altera OS existente. Checklist interno não aparece no portal por padrão. Não implementar formulários condicionais complexos.

### F06 — Evidências e anexos (P05, obrigatório)

Upload persistente por OS pelo PC ou celular, inclusive seleção de câmera quando suportada pelo navegador (`capture` como melhoria, não dependência). Categorias recebimento, diagnóstico, antes, depois, documentos, outras evidências; legenda, autor, data e visibilidade. Galeria, abrir/baixar, remover com confirmação (preservar registro de remoção). Tipos iniciais JPEG, PNG, WebP e PDF, até 10 MiB por arquivo e 20 ativos por OS, ambos configuráveis; limitar antes de carregar todo o arquivo, verificar tipo real e sanitizar/reencodar imagens quando apropriado (retirar EXIF). Sem documentos HTML/SVG ou execução de arquivos. PDF servido como download; imagens autorizadas podem ser visualizadas. Não inventar antivírus completo. Metadados PostgreSQL e conteúdo local/R2 privado. Evitar objetos órfãos em falhas de gravação; exclusões não devem apagar referências de outra OS. Visibilidade pública desligada inicialmente; portal recebe somente anexos marcados públicos e autorizados. Não usar bucket público.

### F07 — Portal individual seguro (P06, obrigatório)

Link `/acompanhar/[token]` individual por OS, responsivo, sem menu interno. Admin/atendente gera link, copia e pode revogar/rotacionar; guardar digest, não token em claro; token novo exibido na criação/rotação, nunca recuperado do digest. Oferecer QR Code gerado localmente, sem serviço externo. Acesso a token inválido, expirado/revogado ou de OS errada falha com resposta genérica. Portal mostra marca da empresa, número da OS, identificação mínima do serviço/equipamento, etapa pública, timeline pública datada, orçamento enviado/aprovado com valores cobrados, previsão de conclusão quando informada, instruções autorizadas e evidências públicas. Não exibir contatos de outros clientes, notas internas, custo de peças interno, usuário e-mail, ID de banco, observações privadas ou detalhes de etapas ocultas. Aprovar/rejeitar orçamento com confirmação, resultado persistido e atualização no painel; suportar refresh/revalidação. Não usar polling agressivo; atualização manual e revalidação ao foco são suficientes, polling moderado opcional. Página pública sem cache compartilhado nem indexação. Link é credencial de posse e não prova de identidade jurídica.

### F08 — Recorrência e histórico (P07, obrigatório)

Ao finalizar OS, oferecer programação da próxima manutenção (data, serviço, intervalo opcional, valor estimado, observação). Também permitir cadastrar retorno manualmente para cliente/equipamento. Mostrar agenda/lista com próximos 7/30/90 dias, vencidos, agendados, concluídos e cancelados; datas locais, filtros e ordenação. Identificar clientes inativos por limiar configurável (default 180 dias desde última OS finalizada; indicar sem histórico separadamente). Converter retorno em nova OS vinculada de forma idempotente, mantendo histórico; retorno marcado atendido quando novo serviço finalizado, não apenas criado. Não contabilizar oportunidade como receita. Nenhum agendador de envio externo real; lembretes internos e geração manual de mensagem simulada por ação explícita.

### F09 — Dashboard (P07)

Indicadores calculados via API e banco: valor dos serviços finalizados no período (faturamento gerencial demonstrativo, não recebimento/contabilidade), ticket médio dos serviços finalizados, top serviços, OS abertas, distribuição por etapa/estado, retornos previstos e estimativa dos retornos pendentes; gráfico mensal do faturamento. Períodos úteis (mês atual, últimos 30/90 dias, personalizado se viável); documentar os limites e considerar timezone. Canceladas/rejeitadas não contam como faturamento; quantias sem preço definido não entram como receita estimada e devem ser identificadas. Valores de orçamento e histórico não duplicados; testes com dataset pequeno de resultado conhecido. Exibir estados vazios e evitar números estáticos. Não confundir faturamento de oficina com receitas de assinaturas do Retorna ou VPL/TIR acadêmicos.

### F10 — Integrações simuladas e histórico (P07)

Histórico de notificações com canal, assunto/conteúdo fictício, OS/retorno associado, data, responsável e status `SIMULADO`. Gerar mensagem de atualização e lembrete de retorno por ação explícita, podendo criar automaticamente um registro local quando etapa pública muda, sem envio. Simular emissão fiscal em OS finalizada (tipo NF-e/NFS-e apenas como representação, identificador local não confundível com chave fiscal, registro vinculado). Idempotência na simulação fiscal. Texto visível “Simulação — nenhuma mensagem enviada / nenhum documento fiscal válido emitido”. Não gerar DANFE ou chave que pareça real. Sem Meta, SES, IntegraNotas, webhooks públicos, compra de mensagens, certificados A1 ou cobrança real. API REST interna é funcional e documentada.

### F11 — Landing page e planos (P08)

Página pública com proposta, público-alvo, funcionalidades, fluxo central e CTA de demonstração/login. Starter R$79/mês; Pro R$149/mês; Enterprise **sob consulta**; automações e integrações a partir de R$49/mês. R$599 é somente ticket médio hipotético no estudo financeiro, não preço comercial fixo. Não inventar recursos exclusivos, limites, contratação efetiva ou garantias de resultado. Menção ao teste de 14 dias apenas como proposta comercial, se necessária, sem checkout, trial ativo, cobrança, upgrade/downgrade ou controle por plano. Acesso à demonstração via login; nunca expor senha de admin publicamente.

### F12 — Responsividade e design (todas; auditoria P08–09)

Área da empresa: sidebar desktop, drawer mobile; cards de dashboard empilhados, filtros acessíveis, tabelas adaptadas; formulários em coluna única mobile; OS permite checklist, câmera/upload, alteração de etapa e finalização por toque. Portal: timeline vertical, ações de orçamento e galeria claras no celular e desktop. Testar desktop 1920x1080, notebook 1366x768, projetor 1280x720, tablet 768x1024, mobile 390x844 e largura mínima 360px. Verificar foco, contraste, zoom, rolagem e ausencia de overflow; evitar texto minúsculo, campos difíceis de tocar e layouts dependentes de hover. Usar assets locais; sem imagens externas indispensáveis.

## 4. Matriz do que fica de fora

| Recurso do planejamento | Decisão |
|---|---|
| Serviços, clientes, equipamentos, orçamentos, aprovação, OS, histórico, etapas personalizáveis, checklist, fotos, portal, recorrência, dashboard, autenticação e perfis | Funcional e persistente |
| Lembretes, notificações externas e emissão fiscal | Simulação claramente marcada; registros locais funcionais |
| Planos, add-on e proposta comercial | Demonstração em landing page, sem contratação |
| Campanhas automatizadas de reativação, pesquisa de satisfação, importação assistida de dados, trilha de auditoria completa, relatórios gerenciais avançados/exportação | Fora; lista de inativos, indicadores básicos e histórico de eventos centrais permanecem funcionais |
| Multi-tenancy comercial completo, múltiplas unidades Enterprise, billing/checkout, trials ativos, cobranças Asaas/Mercado Pago, pacotes/franquias, controle por plano, APIs públicas/webhooks, NF-e/NFS-e real, Meta WhatsApp e SES reais | Fora |
| App nativo, hardware, ERP completo, expansão comercial, implantação AWS definitiva, HA Multi-AZ, testes de carga produtivos, auditoria de conformidade plena | Fora; não afirmar readiness comercial |

## 5. Modelo conceitual mínimo (ajustar nomes sem alterar invariantes)

`Company`, `User`, `Session`; `Customer`, `Equipment`, `CatalogItem`; `WorkflowTemplate`, `WorkflowTemplateStep`, `WorkOrder`, `WorkOrderStep` (snapshot), `WorkOrderEvent`; `Quote`, `QuoteItem`, `QuoteDecision`; `ChecklistTemplate`, `ChecklistTemplateItem`, `WorkOrderChecklistItem` (snapshot); `Attachment`; `PublicAccessToken`; `MaintenanceReminder`; `NotificationLog`, `FiscalSimulation`. Usar FK, escopo de empresa, timestamps e restrições. Não construir tabelas de SaaS multi-tenant comercial ou faturamento de assinaturas. Identificadores públicos opacos; números de OS amigáveis apenas para exibição. Documentar escolhas em `docs/IMPLEMENTATION.md`.

## 6. Rotas web sugeridas

`/`, `/login`, `/dashboard`, `/clientes`, `/clientes/[id]`, `/equipamentos`, `/catalogo`, `/orcamentos`, `/orcamentos/[id]`, `/ordens`, `/ordens/[id]`, `/recorrencia`, `/notificacoes`, `/configuracoes`, `/configuracoes/usuarios`, `/configuracoes/fluxos`, `/configuracoes/checklists`, `/acompanhar/[token]`. Subrotas de criação/edição ou dialogs conforme UX; todas as ações devem funcionar. API prefixo `/api/v1`; documentar OpenAPI e rotas.

## 7. Cenário de demonstração e critério de aceite integral

Seed idempotente, somente dados sintéticos, com uma empresa “Oficina Horizonte” (nome fictício), três perfis, equipamentos diversos, catálogo, três modelos de fluxo, checklists e OS em estados distintos, históricos dos últimos meses e retornos em datas relativas ao dia. Não depender de API externa, fonte real de clientes ou dados pessoais. A demonstração: entrar no painel → mostrar fluxo configurável → cadastrar cliente/equipamento → criar orçamento e OS com modelo → copiar link/QR → abrir portal no celular → aprovar orçamento → técnico abre OS no celular, completa checklist, envia foto fictícia/segura e atualiza etapa → cliente vê atualização e evidência autorizada → finalizar → programar próxima manutenção → conferir agenda, histórico e dashboard → simular lembrete e emissão fiscal. Testar também usuário sem permissão, token inválido/revogado, anexo privado, checklist incompleto e orçamento rejeitado.

Idealmente demonstrar em 3–4 minutos durante o slide de produto, usando alguns registros pré-criados para reduzir digitação. Preparar demonstração local e, se possível, gravação curta de contingência; não depender da internet para a versão local.
