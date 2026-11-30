# Retorna

Protótipo acadêmico de gestão de serviços e manutenções recorrentes. A área da empresa reúne clientes, equipamentos, orçamentos, ordens de serviço com fluxos configuráveis, checklists, evidências, agenda de retornos e indicadores operacionais. O cliente pode acompanhar a OS e decidir sobre o orçamento pelo portal.

## Implantação na VPS

O [guia de implantação](docs/DEPLOYMENT.md) cobre a publicação por SHA no GHCR, provisionamento na VPS, seed explícito, verificação HTTPS, backups e rollback. O Docker CI roda em PRs e em `main`. A publicação é iniciada manualmente após o CI do mesmo SHA. A implantação usa o Caddy, as redes e o PostgreSQL compartilhados e um bucket privado R2 dedicado.

## Executar localmente

Use Git, Make, Docker Engine e Docker Compose 2.24.4 ou posterior, com suporte a `up --wait`, `run --build` e `!reset`. O primeiro build requer internet para baixar imagens e dependências. Python, Node, uv, pnpm e navegadores de teste rodam em containers.

```sh
make up
make migrate
make seed
make health
```

No `make seed`, escolha e confirme uma senha inicial de 12 a 128 caracteres no terminal. A digitação é oculta. A senha vale para as contas locais criadas nessa execução. Abra a landing em [localhost:3000](http://localhost:3000/) e use **Acessar demonstração**.

| Perfil | Login fictício |
|---|---|
| Administrador | `admin@oficina-horizonte.example.com` |
| Atendente | `atendimento@oficina-horizonte.example.com` |
| Técnico | `tecnico@oficina-horizonte.example.com` |

O seed acrescenta clientes, equipamentos, catálogo, três modelos de fluxo, checklist, OS nos diferentes estados, evidências sintéticas, atendimentos de meses anteriores e retornos com datas relativas ao primeiro provisionamento. Ao rodar novamente, as credenciais existentes, datas, edições, arquivamentos e autorizações de compartilhamento são preservados. O terminal informa o número da OS **Circuito Sul Bancada Demo**. Ela já tem orçamento enviado, checklist parcialmente preenchido e duas evidências fictícias, uma autorizada para o portal e outra privada. Gere o link pela interface quando for apresentar.

Para automação, em um container com o esquema migrado, `python -m app.auth.seed --password-stdin` lê uma senha local pela entrada padrão. `--passwords-stdin` lê três linhas, na ordem administrador, atendente e técnico. Forneça os valores de uma fonte local protegida. O [seed de produção](docs/DEPLOYMENT.md#12-executar-o-seed-demonstrativo) exige execução explícita, três senhas distintas e o R2 configurado.

O Compose funciona com os valores locais padrão. Para trocar a porta, copie `.env.example` para `.env`, ajuste `FRONTEND_PORT` e execute `make up` novamente. Se usar outro hostname, ajuste `APP_BASE_URL` para a origem exata do navegador, incluindo a porta quando aplicável. As opções `POSTGRES_*` inicializam um volume novo. Alterar esses valores depois exige alinhar o usuário, o banco e a credencial existentes. Use apenas dados fictícios.

## Comandos

| Comando | Resultado |
|---|---|
| `make up` | Constrói as imagens locais, inicia os três serviços e aguarda os health checks. Execute novamente após editar o código. |
| `make migrate` | Aplica as migrações Alembic até a revisão atual no banco de desenvolvimento. |
| `make seed` | Garante o esquema e provisiona os três perfis e os dados fictícios da Oficina Horizonte. |
| `make demo-build` | Prepara as imagens para a pilha de apresentação descartável. |
| `make demo-up` | Inicia a pilha de apresentação em `localhost:3001`, migra, executa o seed e verifica a saúde usando as imagens locais. |
| `make reset-demo` | Recria somente a pilha de apresentação após confirmação no terminal e provisiona a demonstração novamente. |
| `make health` | Dentro do frontend, verifica sua rota leve, a API pelo DNS do Compose e os dois endpoints da API via rewrite. |
| `make lint` | Verifica lint e formatação com Ruff, ESLint e Prettier. |
| `make test` | Sobe PostgreSQL de teste, aplica as migrações, verifica divergências entre metadados e esquema e executa pytest. |
| `make typecheck` | Executa mypy estrito e gera os tipos de rota do Next antes de verificar o TypeScript estrito. |
| `make build` | Constrói as imagens executáveis da API e do Next em modo standalone, usando os lockfiles. |
| `make e2e` | Sobe uma pilha isolada sem portas publicadas, gera uma credencial temporária e valida o fluxo em Chromium em seis dimensões, de 360 a 1920 px. |
| `make down` | Encerra os serviços locais, inclusive o banco temporário de testes. Os volumes de desenvolvimento persistem. |
| `make deploy IMAGE_TAG=<SHA>` | Aplica na VPS uma release já publicada, com configuração privada, backup, migração e health checks. |
| `make health-prod` / `make rollback` | Conferem a release ativa ou voltam à anterior quando a revisão do banco é compatível. Use a partir do diretório da aplicação, com o Makefile do pacote da release. |

## Roteiro de apresentação em 3–4 minutos

Antes da apresentação, execute `make demo-build` enquanto houver internet. Depois, `make demo-up` inicia a demonstração offline em [localhost:3001](http://localhost:3001/), usando as imagens já preparadas. A pilha `retorna-demo-local` usa banco e arquivos temporários próprios. Parar ou recriar seus containers apaga esses dados temporários. Para ensaiar do zero, execute `make reset-demo` e digite `retorna-demo-local` no terminal quando solicitado. O desenvolvimento continua na porta 3000 com seus volumes persistentes. O reset exige um socket Docker local e os containers identificados como parte da demonstração.

Prepare duas janelas no mesmo navegador. Use a primeira para a empresa e a segunda em modo anônimo, com largura de 390 px, para o cliente. Na OS **Circuito Sul Bancada Demo**, baixe antecipadamente a imagem **Detalhe fictício da ventoinha** para usar como arquivo no upload. Guarde o número da OS informado pelo seed. A ficha **Ateliê Brisa (Fictício)** já tem atendimentos finalizados e retornos para mostrar a agenda e o gráfico, se precisar abreviar.

| Tempo | Demonstração |
|---|---|
| 0:00–0:40 | Entre como administrador. No painel, selecione **Últimos 90 dias** e mostre o gráfico. Em **Modelos de fluxo**, abra **Assistência técnica** e mostre ordem, cor e visibilidade das etapas. Use os botões de reordenação no editor e saia sem salvar para preservar o ensaio. |
| 0:40–1:25 | Em **Ordens de serviço**, busque **Bancada Demo**. Mostre o cliente, o equipamento, o orçamento enviado e o checklist já associado. Em **Acompanhamento do cliente**, gere o link, mostre o QR Code e copie o link para a janela anônima. Como cliente, aprove a versão 1. |
| 1:25–2:35 | Na janela da empresa, entre como técnico e abra a mesma OS com o dispositivo móvel do navegador. Inicie a execução, marque **Verificar inicialização do equipamento** e salve a verificação. Envie a imagem preparada com a categoria **Depois**. Em **Etapa**, escolha **Reparo**, marque a mudança como pública e registre. Volte ao administrador para autorizar o compartilhamento da nova evidência. Atualize a janela do cliente e mostre a mudança e a imagem. |
| 2:35–3:45 | Finalize a OS e agende a próxima manutenção para daqui a cinco dias. Abra a agenda, a ficha do retorno e o histórico da OS. Simule o lembrete na ficha e a NFS-e na OS como administrador. No painel, mostre a previsão dos retornos e o faturamento gerencial atualizado. |

Para ensaiar o cadastro integral, crie um cliente e um equipamento fictícios, emita um orçamento para o equipamento e abra uma OS com os modelos de fluxo e checklist da bancada. O Playwright percorre esse caminho até a aprovação, evidência, finalização e recorrência em desktop e em 390 px. Para reproduzir as capturas da auditoria, use `E2E_SCREENSHOTS=/tmp/retorna-capturas make e2e`. Em cada tamanho são capturados login vazio, landing, painel, clientes, equipamentos, catálogo, editor de fluxo, OS, checklist, galeria, recorrência e portal. Tablet e celulares também têm uma captura do menu. As capturas são feitas com dados fictícios, sem senhas ou links e QR Codes em exibição.

## Organização e contratos

- **Backend.** `backend/app/` reúne configuração Pydantic, engine SQLAlchemy síncrona, erros HTTP e rotas FastAPI. `backend/alembic/` versiona o esquema. Os testes de API, conectividade e revisão estão em `backend/tests/`.
- **Frontend.** `frontend/app/` contém páginas e tema. Os componentes base seguem shadcn/ui em `frontend/components/ui/`, com Tailwind, ícones Lucide e fonte Geist servida pelo próprio Next. O Playwright fica em `frontend/tests/`.
- **Rede.** Apenas o frontend publica porta em loopback. O navegador acessa caminhos relativos `/api/v1/…`. O Next preserva o prefixo e usa `INTERNAL_API_URL` no rewrite de build e nas leituras das páginas protegidas no servidor. Por padrão, o destino é `http://backend:8000`. A API encontra o PostgreSQL pelo nome `db` na rede de dados. O frontend não participa dessa rede.
- **Persistência.** O PostgreSQL usa o volume `postgres_data`. Os arquivos de evidências usam o volume privado `uploads`, montado em `/app/data/uploads` no backend. O PostgreSQL dos testes usa `tmpfs`, credenciais locais próprias e rede exclusiva. O serviço `backend-check` recebe a DSN de teste independentemente da configuração de desenvolvimento.
- **Datas e dinheiro.** Os instantes são persistidos com fuso e enviados no formato ISO 8601 com offset. Datas de manutenção usam `DATE` e `AAAA-MM-DD` para representar datas civis de São Paulo. A interface usa `pt-BR`, `America/Sao_Paulo` e BRL. O servidor calcula valores com `Decimal`, arredondamento `ROUND_HALF_UP` para centavos e persistência `NUMERIC`. A API representa valores monetários como strings decimais com duas casas.
- **Erros.** Respostas de erro contêm `error.code` estável, `error.message` em português e `error.fields` com erros por campo ou um objeto vazio. Por exemplo, a indisponibilidade do banco devolve HTTP 503 com `database_unavailable`. O esquema OpenAPI está em `/api/v1/openapi.json`.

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

### Armazenamento S3 compatível com R2

Configure um bucket R2 dedicado com acesso público desativado, inclusive r2.dev e domínios públicos. Configure somente no backend `STORAGE_BACKEND=s3`, `S3_ENDPOINT_URL`, `S3_REGION=auto`, `S3_BUCKET`, `S3_ACCESS_KEY_ID` e `S3_SECRET_ACCESS_KEY`. O endpoint em produção exige HTTPS. Use uma credencial com acesso de leitura e escrita aos objetos do bucket. O PostgreSQL associa as chaves privadas à OS e a API transmite os bytes depois de autorizar o acesso.

Em um ambiente de implantação autorizado, confira a configuração privada no painel do R2. Envie uma imagem fictícia, baixe-a pelo painel autenticado e confira que o mesmo link da API retorna HTTP 401 em uma janela anônima. Remova a imagem e confira o registro na galeria e a exclusão no bucket. Os testes locais exercitam o adapter S3 com stub do boto3.

Para repetir a limpeza de remoções ou descartar uploads interrompidos há mais de uma hora, execute `docker compose exec backend python -m app.evidence.cleanup` no ambiente correspondente. A limpeza consulta o PostgreSQL e pode ser repetida após uma falha de armazenamento.

## Portal de acompanhamento

- Na OS, administrador e atendente usam **Acompanhamento do cliente** para gerar, copiar, rotacionar ou revogar o link. O QR Code é gerado no próprio navegador. Copie o link enquanto ele estiver visível. Ao retornar à OS, o painel mostra a validade do acesso. Rotacionar invalida o link e o QR anteriores imediatamente. Revogar encerra o acesso até que a equipe gere e entregue outro link.
- Abra o link em janela anônima ou em outro navegador. O cliente vê o status público, histórico publicado, prazo estimado, instruções e evidências autorizadas. O motivo de espera só aparece se marcado para publicação. Use **Atualizar acompanhamento** para consultar mudanças. Abra uma foto ou baixe um PDF pela galeria.
- Use **Registrar envio** no orçamento vinculado à OS para habilitar a decisão no portal. O cliente confirma a versão que deseja aprovar ou rejeitar. A decisão registra data e origem **portal** no painel. O atalho **Atualizar situação do orçamento** consulta o resultado e a OS libera a execução somente com a aprovação exigida. Uma revisão cria uma nova versão. A decisão digital pelo link é uma confirmação de atendimento e o link é uma credencial de posse.
- Configure `APP_BASE_URL` com a origem exata usada pelo navegador e `PUBLIC_TOKEN_TTL_DAYS` entre 1 e 365. O padrão é 30 dias para novos links. Para testar no celular em rede local autorizada, use uma origem acessível ao aparelho e o proxy local correspondente. O atalho de cópia usa a área de transferência quando o navegador permite e seleciona o link para cópia manual nos demais contextos.
- A gestão usa `GET`, `POST` e `DELETE /api/v1/orders/{id}/portal-link`. O `GET` informa apenas a validade. O `POST` devolve o novo link na emissão e aceita `{"rotate":true}` para substituir o atual. As mutações autenticadas exigem origem confiável e o token CSRF da sessão.
- A API pública usa `GET /api/v1/portal`, `POST /api/v1/portal/decision` e `GET /api/v1/portal/attachments/{reference}/content`, com a credencial em `Authorization: Bearer`. O POST exige a origem configurada e um corpo com `number`, `version` e `status` (`approved` ou `rejected`). Repetir o mesmo resultado da mesma versão do portal conserva o instante original enquanto o link estiver válido e a versão vinculada. Uma decisão conflitante ou de versão antiga é rejeitada. A validade do orçamento usa a data civil de São Paulo. As cotas locais por processo limitam consultas, decisões e gestão de links.
- Página, API pública e evidências usam `no-store`, `no-referrer` e `noindex`. Preserve a proteção de URLs e cabeçalhos nos logs do proxy e do aplicativo. [Configuração do Caddy](docs/DEPLOYMENT.md#8-preparar-e-validar-o-caddy)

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

## Conferência manual

| Caminho no localhost | Resultado esperado |
|---|---|
| `/` | Exibe a landing, o ciclo de atendimento e os preços propostos. **Acessar demonstração** abre `/login`. Tab revela o atalho para o conteúdo da landing e, no login, para a área de acesso. |
| `/dashboard` | Ao entrar como administrador, alterne entre mês atual e últimos 90 dias. Confira a mudança nos valores e os retornos agendados. Recarregue para confirmar que a sessão continua ativa. |
| `/configuracoes` e `/configuracoes/usuarios` | Como administrador, edite os dados da empresa, cadastre um usuário fictício e altere seu perfil ou situação. No celular, abra o menu para navegar. |
| `/clientes` e `/equipamentos` | Cadastre um cliente, crie um equipamento vinculado, edite o identificador e recarregue o detalhe. Arquive o equipamento e depois o cliente. Encontre ambos com o filtro **Arquivados**. |
| `/catalogo` | Como administrador, cadastre um item com preço `1,005`, confira R$ 1,01 e filtre pelo tipo. Como atendente, consulte os itens e teste o bloqueio da edição. |
| `/configuracoes/fluxos` | Abra um modelo pelo teclado. Confira o foco em **Nome do fluxo**, reordene com os botões e cancele para conferir o retorno do foco. Crie um modelo com duas etapas, reordene e salve. |
| `/configuracoes/checklists` | Crie um modelo por serviço com um item obrigatório e outro opcional. Reordene e selecione o modelo em uma OS aberta. |
| `/orcamentos` | Crie um orçamento com itens, confira o total, registre o envio e abra uma OS usando o modelo. |
| `/ordens` | Mude de etapa, confira o histórico e o bloqueio da execução. Registre aprovação manual no orçamento. Volte à OS, inicie e finalize. Reabra para conferir os dados e o histórico. |
| `/ordens/{id}` no celular | Como técnico, confira o bloqueio da finalização, salve a verificação obrigatória e envie uma foto fictícia. Recarregue, abra a foto e finalize a OS. |
| Link gerado em **Acompanhamento do cliente** | Em janela anônima no desktop e a 390 px, rejeite uma versão enviada e confirme o bloqueio na OS. Envie uma revisão, aprove no portal e inicie a execução como técnico. Publique a mudança de etapa e compartilhe uma foto. Atualize o portal e confira a foto e o histórico. Confira que a foto privada continua inacessível, rotacione o link e verifique o bloqueio do anterior. |
| `/recorrencia` e `/ordens/{id}` | Finalize a OS com aprovação e checklist válidos. Agende um retorno para daqui a dois dias, com valor estimado. Localize na agenda de 7 dias e confirme a previsão no painel. Converta em nova OS, repita o acesso e confirme o mesmo número. Finalize a nova OS e abra a ficha do retorno para conferir o estado **Concluído** e os dois vínculos. |
| `/recorrencia/inativos` e `/notificacoes` | Consulte as abas de inatividade. Simule um lembrete em outro retorno agendado e uma atualização em uma OS, depois confira os dois registros no histórico. Em uma OS finalizada, simule NFS-e como administrador e recarregue para verificar o identificador persistido. |
| `/health` | O Next responde com `{"status":"ok"}`. |
| `/api/v1/health/live` | A API responde com HTTP 200 enquanto o processo estiver disponível. |
| `/api/v1/health/ready` | A API executa `SELECT 1` no PostgreSQL e responde com HTTP 200 ou 503. |

Para conferir a revisão aplicada, execute `docker compose exec backend alembic current` e verifique `0007_recurrence`. Após anexar uma foto fictícia, execute `make down` e `make up` para conferir que a galeria e o download continuam funcionando com os mesmos volumes. Para verificar a duração da sessão, recarregue a área de trabalho depois de entrar. Use **Sair** e abra `/dashboard` novamente para conferir o retorno ao login.
