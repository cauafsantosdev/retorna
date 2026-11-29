# Retorna

Protótipo acadêmico de gestão de serviços e manutenções recorrentes. A área da empresa reúne administração de usuários, clientes, equipamentos vinculados e catálogo, orçamentos e ordens de serviço com fluxos configuráveis.

## Executar localmente

Use Git, Make, Docker Engine e Docker Compose 2.24.4 ou posterior, com suporte a `up --wait`, `run --build` e `!reset`. O primeiro build requer internet para baixar imagens e dependências. Python, Node, uv, pnpm e navegadores de teste rodam em containers.

```sh
make up
make migrate
make seed
make health
```

No `make seed`, escolha e confirme a senha inicial, de 12 a 128 caracteres. Entre com `admin@oficina-horizonte.example.com` e a senha escolhida na primeira execução. O comando inclui clientes, equipamentos, catálogo, três modelos de fluxo e exemplos de OS aberta, finalizada e cancelada. Ao repetir o seed, as credenciais, edições e situações de arquivamento são preservadas. Para automação local, o módulo `python -m app.auth.seed --password-stdin` lê a senha por entrada padrão em um container com o esquema migrado. Abra [o Retorna local](http://localhost:3000/login).

O Compose funciona com os valores locais padrão. Para trocar a porta, copie `.env.example` para `.env`, ajuste `FRONTEND_PORT` e execute `make up` novamente. Se usar outro hostname, ajuste `APP_BASE_URL` para a origem exata do navegador, incluindo a porta quando aplicável. As opções `POSTGRES_*` inicializam um volume novo. Alterar esses valores depois exige alinhar o usuário, o banco e a credencial existentes. Use apenas dados fictícios.

## Comandos

| Comando | Resultado |
|---|---|
| `make up` | Constrói as imagens locais, inicia os três serviços e aguarda os health checks. Execute novamente após editar o código. |
| `make migrate` | Aplica as migrações Alembic até a revisão atual no banco de desenvolvimento. |
| `make seed` | Garante o esquema e provisiona a Oficina Horizonte, seu primeiro administrador e os cadastros fictícios. |
| `make health` | Dentro do frontend, verifica sua rota leve, a API pelo DNS do Compose e os dois endpoints da API via rewrite. |
| `make lint` | Verifica lint e formatação com Ruff, ESLint e Prettier. |
| `make test` | Sobe PostgreSQL de teste, aplica as migrações, verifica divergências entre metadados e esquema e executa pytest. |
| `make typecheck` | Executa mypy estrito e gera os tipos de rota do Next antes de verificar o TypeScript estrito. |
| `make build` | Constrói as imagens executáveis da API e do Next em modo standalone, usando os lockfiles. |
| `make e2e` | Sobe uma pilha isolada sem portas publicadas, gera uma credencial temporária e valida o fluxo em Chromium em seis dimensões, de 360 a 1920 px. |
| `make down` | Encerra os serviços locais, inclusive o banco temporário de testes. Os volumes de desenvolvimento persistem. |

## Organização e contratos

- **Backend.** `backend/app/` reúne configuração Pydantic, engine SQLAlchemy síncrona, erros HTTP e rotas FastAPI. `backend/alembic/` versiona o esquema. Os testes de API, conectividade e revisão estão em `backend/tests/`.
- **Frontend.** `frontend/app/` contém páginas e tema. Os componentes base seguem shadcn/ui em `frontend/components/ui/`, com Tailwind, ícones Lucide e fonte Geist servida pelo próprio Next. O Playwright fica em `frontend/tests/`.
- **Rede.** Apenas o frontend publica porta em loopback. O navegador acessa caminhos relativos `/api/v1/…`. O Next preserva o prefixo e usa `INTERNAL_API_URL` no rewrite de build e nas leituras das páginas protegidas no servidor. Por padrão, o destino é `http://backend:8000`. A API encontra o PostgreSQL pelo nome `db` na rede de dados. O frontend não participa dessa rede.
- **Persistência.** O PostgreSQL usa o volume `postgres_data`. O volume `uploads` está reservado em `/app/data/uploads` para P05. O PostgreSQL dos testes usa `tmpfs`, credenciais locais próprias e rede exclusiva. O serviço `backend-check` recebe a DSN de teste independentemente da configuração de desenvolvimento.
- **Datas e dinheiro.** Os instantes serão persistidos com fuso em UTC e enviados no formato ISO 8601 com offset. Datas de manutenção usarão `DATE` e `AAAA-MM-DD`, como datas civis de São Paulo. A interface usará `pt-BR`, `America/Sao_Paulo` e BRL. No domínio financeiro, o servidor calculará valores com `Decimal`, arredondamento `ROUND_HALF_UP` para centavos e persistência `NUMERIC`. A API representará valores monetários como strings decimais com duas casas.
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

## Conferência manual

| Caminho no localhost | Resultado esperado |
|---|---|
| `/` | Abre o login em `/login`. A tecla Tab revela o atalho para a área de acesso. |
| `/dashboard` | Exige sessão e mostra o nome da empresa e o perfil. Recarregue após entrar e confirme que a sessão continua ativa. |
| `/configuracoes` e `/configuracoes/usuarios` | Como administrador, edite os dados da empresa, cadastre um usuário fictício e altere seu perfil ou situação. No celular, abra o menu para navegar. |
| `/clientes` e `/equipamentos` | Cadastre um cliente, crie um equipamento vinculado, edite o identificador e recarregue o detalhe. Arquive o equipamento e depois o cliente. Encontre ambos com o filtro **Arquivados**. |
| `/catalogo` | Como administrador, cadastre um item com preço `1,005`, confira R$ 1,01 e filtre pelo tipo. Como atendente, consulte os itens e teste o bloqueio da edição. |
| `/configuracoes/fluxos` | Crie um modelo com duas etapas, reordene e salve. |
| `/orcamentos` | Crie um orçamento com itens, confira o total, registre o envio e abra uma OS usando o modelo. |
| `/ordens` | Mude de etapa, confira o histórico e o bloqueio da execução. Registre aprovação manual no orçamento. Volte à OS, inicie e finalize. Reabra para conferir os dados e o histórico. |
| `/health` | O Next responde com `{"status":"ok"}`. |
| `/api/v1/health/live` | A API responde com HTTP 200 enquanto o processo estiver disponível. |
| `/api/v1/health/ready` | A API executa `SELECT 1` no PostgreSQL e responde com HTTP 200 ou 503. |

Para conferir a revisão aplicada, execute `docker compose exec backend alembic current`. A P04 registra `0004_orders`. Para verificar a duração da sessão, recarregue a área de trabalho depois de entrar. Use **Sair** e abra `/dashboard` novamente para conferir o retorno ao login.
