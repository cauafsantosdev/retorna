# Retorna

Protótipo acadêmico de gestão de serviços e manutenções recorrentes. A etapa P01 entrega a base local, a tela de acesso em português e a comunicação entre navegador, API e PostgreSQL. A autenticação começa na P02.

## Executar localmente

Use Git, Make, Docker Engine e Docker Compose v2 ou compatível com `up --wait` e `run --build`. O primeiro build requer internet para baixar imagens e dependências. Python, Node, uv, pnpm e navegadores de teste rodam em containers.

```sh
make up
make migrate
make health
```

Abra <http://localhost:3000>. A página inicial leva a `/login`. Os campos de e-mail e senha estão desabilitados e a mensagem na tela informa quando o acesso ficará disponível. No celular, use a emulação do navegador para testar a largura de 360 px no ambiente local.

O Compose funciona com os valores locais padrão. Para trocar a porta, copie `.env.example` para `.env`, ajuste `FRONTEND_PORT` e execute `make up` novamente. As opções `POSTGRES_*` inicializam um volume novo. Alterar esses valores depois exige alinhar o usuário, o banco e a credencial existentes. Use apenas dados fictícios.

## Comandos

| Comando | Resultado |
|---|---|
| `make up` | Constrói as imagens locais, inicia os três serviços e aguarda os health checks. Execute novamente após editar o código. |
| `make migrate` | Aplica as migrações Alembic até a revisão atual no banco de desenvolvimento. |
| `make health` | Dentro do frontend, verifica sua rota leve, a API pelo DNS do Compose e os dois endpoints da API via rewrite. |
| `make lint` | Verifica lint e formatação com Ruff, ESLint e Prettier. |
| `make test` | Sobe PostgreSQL de teste, aplica as migrações, verifica divergências entre metadados e esquema e executa pytest. |
| `make typecheck` | Executa mypy estrito e gera os tipos de rota do Next antes de verificar o TypeScript estrito. |
| `make build` | Constrói as imagens executáveis da API e do Next em modo standalone, usando os lockfiles. |
| `make e2e` | Sobe a aplicação e executa o smoke de navegador com Chromium em seis dimensões, de 360 a 1920 px. |
| `make down` | Encerra os serviços locais, inclusive o banco temporário de testes. Os volumes de desenvolvimento persistem. |

## Organização e contratos

- **Backend.** `backend/app/` reúne configuração Pydantic, engine SQLAlchemy síncrona, erros HTTP e rotas FastAPI. `backend/alembic/` versiona o esquema. Os testes de API, conectividade e revisão estão em `backend/tests/`.
- **Frontend.** `frontend/app/` contém páginas e tema. Os componentes base seguem shadcn/ui em `frontend/components/ui/`, com Tailwind, ícones Lucide e fonte Geist servida pelo próprio Next. O Playwright fica em `frontend/tests/`.
- **Rede.** Apenas o frontend publica porta em loopback. O navegador acessa caminhos relativos `/api/v1/…`. O Next preserva o prefixo e usa o destino privado `INTERNAL_API_URL` na construção da imagem. Por padrão, o destino é `http://backend:8000`. A API encontra o PostgreSQL pelo nome `db` na rede de dados. O frontend não participa dessa rede.
- **Persistência.** O PostgreSQL usa o volume `postgres_data`. O volume `uploads` está reservado em `/app/data/uploads` para P05. O PostgreSQL dos testes usa `tmpfs`, credenciais locais próprias e rede exclusiva. O serviço `backend-check` recebe a DSN de teste independentemente da configuração de desenvolvimento.
- **Datas e dinheiro.** Os instantes serão persistidos com fuso em UTC e enviados no formato ISO 8601 com offset. Datas de manutenção usarão `DATE` e `AAAA-MM-DD`, como datas civis de São Paulo. A interface usará `pt-BR`, `America/Sao_Paulo` e BRL. No domínio financeiro, o servidor calculará valores com `Decimal`, arredondamento `ROUND_HALF_UP` para centavos e persistência `NUMERIC`. A API representará valores monetários como strings decimais com duas casas.
- **Erros.** Respostas de erro contêm `error.code` estável, `error.message` em português e `error.fields` com erros por campo ou um objeto vazio. Por exemplo, a indisponibilidade do banco devolve HTTP 503 com `database_unavailable`. O esquema OpenAPI está em `/api/v1/openapi.json`.

## Conferência manual

| Caminho no localhost | Resultado esperado |
|---|---|
| `/` | Abre a estrutura de login em `/login`. A tecla Tab revela o atalho para a área de acesso. |
| `/health` | O Next responde com `{"status":"ok"}`. |
| `/api/v1/health/live` | A API responde com HTTP 200 enquanto o processo estiver disponível. |
| `/api/v1/health/ready` | A API executa `SELECT 1` no PostgreSQL e responde com HTTP 200 ou 503. |

Para conferir a revisão aplicada, execute `docker compose exec backend alembic current`. A P01 registra `0001_baseline`. O smoke E2E cobre a tela de acesso e a readiness pela mesma origem. Os fluxos de negócio terão cobertura nas etapas em que forem implementados.
