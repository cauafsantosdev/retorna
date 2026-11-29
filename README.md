# Retorna

Protótipo acadêmico de gestão de serviços e manutenções recorrentes. A área da empresa reúne administração de usuários, clientes, equipamentos vinculados e catálogo de serviços, peças e materiais.

## Executar localmente

Use Git, Make, Docker Engine e Docker Compose 2.24.4 ou posterior, com suporte a `up --wait`, `run --build` e `!reset`. O primeiro build requer internet para baixar imagens e dependências. Python, Node, uv, pnpm e navegadores de teste rodam em containers.

```sh
make up
make migrate
make seed
make health
```

No `make seed`, escolha e confirme a senha inicial, de 12 a 128 caracteres. Entre com `admin@oficina-horizonte.example.com` e a senha escolhida na primeira execução. O comando inclui clientes, equipamentos e catálogo fictícios de oficina, climatização e assistência técnica. Ao repetir o seed, as credenciais, edições e situações de arquivamento são preservadas. Para automação local, o módulo `python -m app.auth.seed --password-stdin` lê a senha por entrada padrão em um container com o esquema migrado. Abra [o Retorna local](http://localhost:3000/login).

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

O login em `POST /api/v1/auth/login` exige a origem configurada. A sessão usa um cookie opaco HttpOnly e SameSite=Lax, com Secure quando a origem usa HTTPS e validade de 12 horas por padrão (`SESSION_TTL_HOURS`). A API armazena o digest da sessão e o hash Argon2id da senha. `GET /api/v1/auth/session` informa o perfil, as permissões e o token CSRF. Envie esse token em `X-CSRF-Token` e a origem confiável nas mutações autenticadas, inclusive `POST /api/v1/auth/logout`. O escopo da empresa vem da conta vinculada à sessão. Uma redefinição de senha ou desativação revoga as sessões do usuário.

O limite de login usa uma janela de um minuto no processo da API, com até oito tentativas por e-mail e 60 no total. O contador é local a cada processo. Uma origem HTTPS é obrigatória com `APP_ENV=production`.

## Cadastros e contrato para ordens de serviço

- A API usa `/api/v1/customers`, `/api/v1/equipment` e `/api/v1/catalog`. As coleções aceitam `q`, `status=active|archived|all`, `page` e `page_size`, com 12 registros por página por padrão e máximo de 100. Equipamentos também aceitam `customer_id` e itens de catálogo aceitam `kind=service|part|material`.
- Use `GET /{id}` e `PUT /{id}` abaixo da coleção para consultar e editar um registro. Para arquivar ou reativar, envie `PUT /{id}/status` com `{"archived": true}` ou `{"archived": false}`. Arquive os equipamentos ativos antes de arquivar seu cliente. Reative o cliente antes de reativar seus equipamentos.
- `unit_price` é uma string decimal com ponto na API, com até seis casas na entrada. O servidor arredonda para centavos com `ROUND_HALF_UP`, valida o intervalo de R$ 0,00 a R$ 9.999.999.999,99 e devolve duas casas. A interface aceita vírgula e formata em BRL.
- O equipamento pertence ao cliente escolhido na criação. A FK composta garante o mesmo escopo de empresa. A P04 poderá validar o vínculo com `GET /api/v1/customers/{customer_id}/equipment/{id}` ou com o serviço `get_equipment` e referenciar o trio `company_id, customer_id, id` no banco. Clientes e equipamentos arquivados continuam disponíveis para consulta histórica. O histórico virá das OS vinculadas, e valores de catálogo serão copiados para os itens dos orçamentos na P04.

## Conferência manual

| Caminho no localhost | Resultado esperado |
|---|---|
| `/` | Abre o login em `/login`. A tecla Tab revela o atalho para a área de acesso. |
| `/dashboard` | Exige sessão e mostra o nome da empresa e o perfil. Recarregue após entrar e confirme que a sessão continua ativa. |
| `/configuracoes` e `/configuracoes/usuarios` | Como administrador, edite os dados da empresa, cadastre um usuário fictício e altere seu perfil ou situação. No celular, abra o menu para navegar. |
| `/clientes` e `/equipamentos` | Cadastre um cliente, crie um equipamento vinculado, edite o identificador e recarregue o detalhe. Arquive o equipamento e depois o cliente. Encontre ambos com o filtro **Arquivados**. |
| `/catalogo` | Como administrador, cadastre um item com preço `1,005`, confira R$ 1,01 e filtre pelo tipo. Como atendente, consulte os itens e teste o bloqueio da edição. |
| `/health` | O Next responde com `{"status":"ok"}`. |
| `/api/v1/health/live` | A API responde com HTTP 200 enquanto o processo estiver disponível. |
| `/api/v1/health/ready` | A API executa `SELECT 1` no PostgreSQL e responde com HTTP 200 ou 503. |

Para conferir a revisão aplicada, execute `docker compose exec backend alembic current`. A P03 registra `0003_registry`. Para verificar a duração da sessão, recarregue a área de trabalho depois de entrar. Use **Sair** e abra `/dashboard` novamente para conferir o retorno ao login.
