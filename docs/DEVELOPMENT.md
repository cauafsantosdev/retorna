# Desenvolvimento local

## Executar localmente

Use Git, Make, Docker Engine e Docker Compose 2.24.4 ou posterior, com suporte a `up --wait`, `run --build` e `!reset`. O primeiro build requer internet para baixar imagens e dependências. Python, Node, uv, pnpm e navegadores de teste rodam em containers.

```sh
make up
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

Para automação, em um container com o esquema migrado, `python -m app.auth.seed --password-stdin` lê uma senha local pela entrada padrão. `--passwords-stdin` lê três linhas, na ordem administrador, atendente e técnico. Forneça os valores de uma fonte local protegida. O [seed de produção](DEPLOYMENT.md#12-executar-o-seed-demonstrativo) exige execução explícita, três senhas distintas e o R2 configurado.

O Compose funciona com os valores locais padrão. Para trocar a porta, copie `.env.example` para `.env`, ajuste `FRONTEND_PORT` e execute `make up` novamente. Se usar outro hostname, ajuste `APP_BASE_URL` para a origem exata do navegador, incluindo a porta quando aplicável. As opções `POSTGRES_*` inicializam um volume novo. Alterar esses valores depois exige alinhar o usuário, o banco e a credencial existentes. Use apenas dados fictícios.

## Comandos

O seed aplica as migrações antes de provisionar os dados. Para preparar um banco sem dados fictícios, use `make migrate` diretamente.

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

## Rede e persistência

No desenvolvimento, apenas o frontend publica uma porta em loopback. O navegador usa caminhos relativos `/api/v1/…`. O Next preserva o prefixo e usa `INTERNAL_API_URL` para o rewrite e as leituras server-side, com `http://backend:8000` por padrão. A API acessa o PostgreSQL pelo alias `db` na rede privada de dados. O frontend fica conectado à rede web.

O PostgreSQL persiste no volume `postgres_data`. Evidências locais usam o volume privado `uploads`, montado em `/app/data/uploads` no backend. O PostgreSQL dos testes de integração usa `tmpfs`, configuração própria e rede exclusiva. O serviço `backend-check` recebe a DSN de teste independentemente da configuração de desenvolvimento.

As variáveis locais ficam em [.env.example](../.env.example). Para rede, armazenamento e configuração da VPS, consulte [Infraestrutura](INFRASTRUCTURE.md) e [Implantação](DEPLOYMENT.md).

## Verificações em Docker

```sh
make lint typecheck test build
make e2e
```

O pytest usa PostgreSQL de teste. O Playwright usa Chromium e inicializa uma pilha efêmera com banco e armazenamento exclusivos. Para guardar capturas locais, execute `E2E_SCREENSHOTS=/tmp/retorna-capturas make e2e`. A pilha também pode ser usada para rodar um projeto específico, por exemplo `sh scripts/e2e.sh --project=mobile`.

| Caminho | Resultado esperado |
|---|---|
| `/health` | O Next responde com `{"status":"ok"}`. |
| `/api/v1/health/live` | A API responde com HTTP 200 enquanto o processo estiver disponível. |
| `/api/v1/health/ready` | A API verifica a conexão ao PostgreSQL com `SELECT 1` e responde com HTTP 200 ou 503. |

Para conferir a revisão aplicada, execute `docker compose exec backend alembic current` e compare com o head versionado em [backend/alembic/versions/](../backend/alembic/versions/). Para validar a persistência, anexe uma foto fictícia, execute `make down` e `make up` e confira a galeria e o download com os mesmos volumes.

O [roteiro de demonstração](DEMO.md) inclui a conferência manual por tela. O [registro de validação](IMPLEMENTATION.md) reúne os resultados executados e os limites da auditoria.
