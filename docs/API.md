# Contratos da API

A API REST usa o prefixo `/api/v1`. O contrato de cada rota, incluindo esquemas de entrada e saída, está no OpenAPI gerado pela aplicação em `/api/v1/openapi.json`. Este guia reúne as convenções e regras de negócio compartilhadas.

## Convenções

- Os instantes são persistidos com fuso e enviados no formato ISO 8601 com offset. Datas de manutenção usam `DATE` e `AAAA-MM-DD` para representar datas civis de São Paulo. A interface usa `pt-BR`, `America/Sao_Paulo` e BRL. O servidor calcula valores com `Decimal`, arredondamento `ROUND_HALF_UP` para centavos e persistência `NUMERIC`. A API representa valores monetários como strings decimais com duas casas.
- Respostas de erro contêm `error.code` estável, `error.message` em português e `error.fields` com erros por campo ou um objeto vazio. A indisponibilidade do banco devolve HTTP 503 com `database_unavailable`.

## Acesso e permissões

| Ação | Administrador | Atendente | Técnico |
|---|---|---|---|
| Ver a área de trabalho e encerrar a própria sessão | Sim | Sim | Sim |
| Consultar e editar identificação e contatos da empresa | Sim | — | — |
| Listar, cadastrar, editar, ativar e desativar usuários, atribuir perfil e redefinir a senha | Sim | — | — |
| Consultar, cadastrar, editar, arquivar e reativar clientes e equipamentos | Sim | Sim | — |
| Consultar catálogo e preços unitários | Sim | Sim | — |
| Cadastrar, editar, arquivar e reativar itens do catálogo | Sim | — | — |
| Gerenciar modelos de fluxo | Sim | — | — |
| Elaborar, enviar e revisar orçamentos, registrar decisões manuais, abrir ou cancelar OS | Sim | Sim | — |
| Consultar, atualizar etapas e dados técnicos, iniciar execução e finalizar OS | Sim | Sim | Sim |
| Criar, editar, arquivar e reativar modelos de checklist | Sim | — | — |
| Aplicar ou trocar checklist em OS aberta antes do preenchimento | Sim | Sim | — |
| Preencher checklist, enviar, consultar, baixar e remover evidências | Sim | Sim | Sim |
| Autorizar compartilhamento de evidência ou torná-la privada | Sim | Sim | — |
| Gerar, rotacionar e revogar o link e o QR Code do portal | Sim | Sim | — |
| Agendar, cancelar e converter retornos, identificar inatividade e consultar indicadores | Sim | Sim | — |
| Registrar e consultar notificações simuladas | Sim | Sim | — |
| Ajustar limiar de inatividade e registrar ou consultar simulação fiscal | Sim | — | — |

O login em `POST /api/v1/auth/login` exige a origem configurada. A sessão usa um cookie opaco HttpOnly e SameSite=Lax, com Secure quando a origem usa HTTPS e validade de 12 horas por padrão (`SESSION_TTL_HOURS`). A API armazena o digest da sessão e o hash Argon2id da senha. `GET /api/v1/auth/session` informa o perfil, as permissões e o token CSRF. Envie esse token em `X-CSRF-Token` e a origem confiável nas mutações autenticadas, inclusive `POST /api/v1/auth/logout`. O escopo da empresa vem da conta vinculada à sessão. Uma redefinição de senha ou desativação revoga as sessões do usuário.

As rotas de empresa e usuários ficam em `GET/PUT /api/v1/company`, `GET/POST /api/v1/users` e `PUT /api/v1/users/{user_id}`. A administração de usuários preserva pelo menos um administrador ativo.

O limite de login usa uma janela de um minuto no processo da API, com até oito tentativas por e-mail e 60 no total. O contador é local a cada processo. Uma origem HTTPS é obrigatória com `APP_ENV=production`.

## Cadastros e contrato para ordens de serviço

- A API usa `/api/v1/customers`, `/api/v1/equipment` e `/api/v1/catalog`. As coleções aceitam `q`, `status=active|archived|all`, `page` e `page_size`, com 12 registros por página por padrão e máximo de 100. Equipamentos também aceitam `customer_id` e itens de catálogo aceitam `kind=service|part|material`.
- Use `GET /{id}` e `PUT /{id}` abaixo da coleção para consultar e editar um registro. Para arquivar ou reativar, envie `PUT /{id}/status` com `{"archived": true}` ou `{"archived": false}`. Arquive os equipamentos ativos antes de arquivar seu cliente. Reative o cliente antes de reativar seus equipamentos.
- `unit_price` é uma string decimal com ponto na API, com até seis casas na entrada. O servidor arredonda para centavos com `ROUND_HALF_UP`, valida o intervalo de R$ 0,00 a R$ 9.999.999.999,99 e devolve duas casas. A interface aceita vírgula e formata em BRL.
- O equipamento pertence ao cliente escolhido na criação. A FK composta garante o mesmo escopo de empresa. Orçamentos e OS referenciam o trio `company_id, customer_id, id` do equipamento. Clientes e equipamentos arquivados continuam disponíveis para consulta histórica. Os detalhes de cliente e equipamento listam as OS vinculadas.

## Orçamentos, fluxos e ordens de serviço

- Em **Modelos de fluxo**, o administrador personaliza nomes, cores, ordem e visibilidade das etapas. Pode arrastar as etapas ou usar os botões subir/descer. Cada nova OS guarda uma cópia do modelo escolhido.
- Em **Orçamentos**, escolha o equipamento e os itens. O servidor copia a descrição e o preço, arredonda cada subtotal para centavos e soma os subtotais. **Registrar envio** fixa a versão. A equipe pode registrar a decisão manual e consultar a data. **Criar revisão** gera outro rascunho e, se houver uma OS aberta cuja execução ainda não começou, passa a vinculá-la à nova versão.
- Em **Ordens de serviço**, abra uma OS vinculando orçamento ou escolhendo **Serviço sem orçamento**. A mudança de etapa aparece no histórico com autor, horário, origem, destino e observações. O início da execução e a finalização são ações explícitas e exigem aprovação quando há orçamento. Para cancelar, informe o motivo. Após o encerramento, a OS fica disponível para consulta.
- A API expõe as coleções `/api/v1/workflows`, `/api/v1/quotes` e `/api/v1/orders`. No orçamento, as ações são `send`, `decision` e `revise`. Na OS, use `PUT /notes` e `POST` nas ações `transition`, `start`, `finish` ou `cancel`, sob o caminho do registro. A listagem de OS aceita busca por texto ou número, filtros de situação, cliente e equipamento e paginação.

## Checklists e evidências

- Em **Modelos de checklist**, selecione um serviço ativo, descreva os itens e marque os obrigatórios. Reordene por arraste, teclado ou pelos botões subir/descer. Na abertura de uma OS, ou em uma OS aberta com checklist ainda sem preenchimento, escolha um modelo do serviço. A OS mantém nome, descrições, ordem e obrigatoriedade próprios. A observação ou a primeira conclusão protege o checklist contra troca, inclusive se o item voltar a ficar pendente.
- Em **Checklist técnico**, salve a verificação de cada item. A conclusão registra responsável e horário. A API verifica o checklist e a aprovação do orçamento ao finalizar a OS. Os itens opcionais podem ficar pendentes.
- Em **Evidências da OS**, escolha o arquivo ou use **Tirar foto** em navegadores que oferecem câmera. Selecione a categoria, escreva uma legenda opcional e envie. JPEG, PNG e WebP estáticos são reencodados sem EXIF e reduzidos a até 2.560 px no lado maior. PDFs válidos e sem criptografia são entregues como download. Os limites padrão são 10 MiB por arquivo e 20 anexos ativos na OS. Ajuste `MAX_UPLOAD_BYTES` e `MAX_ATTACHMENTS_PER_ORDER` e recrie o backend para aplicar novos limites.
- Toda evidência começa privada. Administrador e atendente podem compartilhá-la no portal daquela OS e retirar o compartilhamento. A galeria interna e suas URLs exigem sessão da empresa. A remoção pede confirmação e preserva o registro com autor e data. Após encerrar a OS, checklist e galeria ficam disponíveis para consulta.
- A API usa `/api/v1/checklist-templates` com `GET`, `POST`, `PUT /{id}` e `PUT /{id}/status`. Sob `/api/v1/orders/{id}`, `PUT /checklist` seleciona o modelo e `PUT /checklist/{item_id}` salva a verificação. A coleção `/attachments` aceita `GET` e `POST` com `multipart/form-data` (campos `file`, `category` e `caption` opcional). Use `GET /attachments/{attachment_id}/content` para ler, `?download=true` para baixar imagens, `PUT /attachments/{attachment_id}/visibility` para a visibilidade e `DELETE /attachments/{attachment_id}` para remover.

### Armazenamento de objetos

O backend usa a mesma interface de armazenamento para arquivos no volume local e objetos no R2, via API compatível com S3. O PostgreSQL associa a chave privada do objeto à OS. A API transmite os bytes somente após autorizar a sessão ou validar a credencial do portal e a visibilidade do anexo.

Os testes locais do adaptador S3 usam um stub do boto3. Configuração do bucket, teste de leitura anônima e verificação da exclusão de objetos estão no [guia de implantação](DEPLOYMENT.md#13-validar-o-sistema-publicado).

Para repetir a limpeza de remoções ou descartar uploads interrompidos há mais de uma hora, execute `python -m app.evidence.cleanup` no container da API. Use `docker compose exec backend python -m app.evidence.cleanup` no Compose local. Na VPS, o serviço se chama `retorna-backend`. A limpeza consulta o PostgreSQL e pode ser repetida após uma falha de armazenamento.

## Portal de acompanhamento

- Na OS, administrador e atendente usam **Acompanhamento do cliente** para gerar, copiar, rotacionar ou revogar o link. O QR Code é gerado no próprio navegador. Copie o link enquanto ele estiver visível. Ao retornar à OS, o painel mostra a validade do acesso. Rotacionar invalida o link e o QR anteriores imediatamente. Revogar encerra o acesso até que a equipe gere e entregue outro link.
- Abra o link em janela anônima ou em outro navegador. O cliente vê o status público, histórico publicado, prazo estimado, instruções e evidências autorizadas. O motivo de espera só aparece se marcado para publicação. Use **Atualizar acompanhamento** para consultar mudanças. Abra uma foto ou baixe um PDF pela galeria.
- Use **Registrar envio** no orçamento vinculado à OS para habilitar a decisão no portal. O cliente confirma a versão que deseja aprovar ou rejeitar. A decisão registra data e origem **portal** no painel. O atalho **Atualizar situação do orçamento** consulta o resultado e a OS libera a execução somente com a aprovação exigida. Uma revisão cria uma nova versão. A decisão digital pelo link é uma confirmação de atendimento e o link é uma credencial de posse.
- Configure `APP_BASE_URL` com a origem exata usada pelo navegador e `PUBLIC_TOKEN_TTL_DAYS` entre 1 e 365. O padrão é 30 dias para novos links. Para testar no celular em rede local autorizada, use uma origem acessível ao aparelho e o proxy local correspondente. O atalho de cópia usa a área de transferência quando o navegador permite e seleciona o link para cópia manual nos demais contextos.
- A gestão usa `GET`, `POST` e `DELETE /api/v1/orders/{id}/portal-link`. O `GET` informa apenas a validade. O `POST` devolve o novo link na emissão e aceita `{"rotate":true}` para substituir o atual. As mutações autenticadas exigem origem confiável e o token CSRF da sessão.
- Cada link é limitado a uma OS e usa uma credencial aleatória de 256 bits, persistida como digest SHA-256.
- A API pública usa `GET /api/v1/portal`, `POST /api/v1/portal/decision` e `GET /api/v1/portal/attachments/{reference}/content`, com a credencial em `Authorization: Bearer`. O POST exige a origem configurada e um corpo com `number`, `version` e `status` (`approved` ou `rejected`). Repetir o mesmo resultado da mesma versão do portal conserva o instante original enquanto o link estiver válido e a versão vinculada. Uma decisão conflitante ou de versão antiga é rejeitada. A validade do orçamento usa a data civil de São Paulo. As cotas locais por processo limitam consultas, decisões e gestão de links.
- Página, API pública e evidências usam `no-store`, `no-referrer` e `noindex`. Preserve a proteção de URLs e cabeçalhos nos logs do proxy e do aplicativo. [Configuração do Caddy](DEPLOYMENT.md#8-preparar-e-validar-o-caddy)

## Agenda, indicadores e simulações

- Depois de finalizar a OS, use **Agendar próxima manutenção**. A mesma tela permite programar um retorno manual pela agenda. Informe o serviço e a data civil em São Paulo. Intervalo, valor estimado e observação são opcionais. A agenda ordena por data, oferece janelas de 7, 30 ou 90 dias a partir de hoje e permite filtrar cada situação. **Vencidos** mostra retornos ainda agendados com data anterior a hoje.
- Em **Gerar nova OS**, escolha o modelo de fluxo, o orçamento ou a opção de serviço sem orçamento e, quando aplicável, o checklist. O vínculo usa o cliente, o equipamento e o serviço do retorno original. Repetir a conversão abre a mesma OS. A finalização conclui o retorno, e cancelar a nova OS encerra o retorno como cancelado. A ficha mantém os links para as duas OS.
- Em **Clientes inativos**, o painel usa a data da última OS finalizada. O limiar padrão é de 180 dias corridos e pode ser editado pelo administrador. Clientes ativos no cadastro sem finalização aparecem em **Sem OS finalizada**.
- O faturamento gerencial soma os totais de orçamentos aprovados de OS finalizadas e os valores informados na abertura de OS sem orçamento. O ticket médio usa apenas OS finalizadas com valor definido, incluindo valores explicitamente zerados. OS finalizadas sem preço são contadas e identificadas e registros cancelados ou com orçamento rejeitado ficam fora da receita. O ranking conta atendimentos finalizados por serviço, e o gráfico agrupa os valores pela data local de finalização.
- O mês atual vai do dia 1 até hoje. As janelas de 30 e 90 dias incluem hoje. A seleção personalizada pode abranger até 366 dias, com ambas as datas incluídas. O total de OS abertas e as etapas mostram a situação atual. A distribuição por situação considera as OS criadas nas datas selecionadas. A previsão tem janela própria de 30 dias a partir de hoje, soma apenas estimativas informadas dos retornos agendados e informa quantos estão sem estimativa ou vencidos.
- Na OS, use **Simular atualização**. No retorno agendado, use **Simular lembrete**. Ambos registram canal, texto, data, autor e vínculo no **Histórico de notificações**. O administrador pode simular NF-e ou NFS-e em uma OS finalizada. Repetir o mesmo tipo preserva o registro. A interface identifica sempre a simulação e o documento usa um identificador local iniciado por `SIMULACAO-`.

### Rotas da P07

Todos os caminhos da tabela têm prefixo `/api/v1`. As mutações exigem origem e token CSRF da sessão. As listas de retornos, clientes inativos e mensagens usam `page` com 25 itens por página.

| Método e rota | Dados e filtros |
|---|---|
| `GET /dashboard` | `period=month\|30\|90\|custom`. No período personalizado, envie `start` e `end` como `AAAA-MM-DD`. |
| `GET /recurrence` | `window=7\|30\|90\|overdue\|all` e `status=scheduled\|converted\|completed\|canceled`. |
| `POST /recurrence` | Retorno manual com `customer_id`, `equipment_id`, `service_id` e `due_date`. Campos opcionais incluem `interval_days`, `estimated_amount` e `note`. |
| `GET /recurrence/{id}` | Ficha e histórico do retorno. |
| `POST /recurrence/{id}/convert` | Escolha `workflow_id`, `without_quote` e, conforme a OS, `quote_id`, `checklist_template_id` ou `service_amount`. |
| `POST /recurrence/{id}/cancel` | Cancela um retorno agendado. |
| `GET /recurrence/inactivity` e `GET /recurrence/settings` | Listagem por `status=inactive\|no_history` e consulta do limiar atual. |
| `PUT /recurrence/settings` | Atualiza `inactivity_days` entre 1 e 3650. |
| `GET /orders/{id}/recurrence` e `POST /orders/{id}/recurrence` | Consulta dos vínculos e agendamento a partir de uma OS finalizada, com os mesmos campos do retorno manual, exceto cliente e equipamento. |
| `GET /notifications` | Histórico com filtros `kind=update\|reminder`, `channel=whatsapp\|email`, `order_id` ou `reminder_id`. |
| `POST /orders/{id}/notifications` e `POST /recurrence/{id}/notifications` | Mensagem simulada por ação explícita com `channel=whatsapp\|email`. |
| `GET /orders/{id}/fiscal` e `POST /orders/{id}/fiscal` | Consulta e gravação da simulação da OS. A criação usa `kind=nfe\|nfse`. |
