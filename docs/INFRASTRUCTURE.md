# Infraestrutura e implantação — Retorna

## 1. Arquitetura aprovada

O protótipo utiliza a VPS OVH existente (VPS-2, 4 vCPU, 8 GB de RAM), reaproveitando Docker, Caddy, PostgreSQL e monitoramento. Nenhuma instalação adicional no host. Produção demonstrativa: somente dois containers de aplicação, frontend e backend; banco dedicado logicamente no PostgreSQL compartilhado e bucket privado dedicado no Cloudflare R2. Desenvolvimento: Compose local com frontend, backend e PostgreSQL, além de volume local de arquivos. A arquitetura AWS do relatório permanece a referência comercial futura.

```mermaid
flowchart TD
  B[Browser empresa ou cliente] -->|HTTPS| C[Caddy existente]
  C -->|/ e páginas| F[Next.js container]
  C -->|/api/v1/*| A[FastAPI container]
  F -->|API interna se SSR| A
  A -->|rede privada vps-data| P[(PostgreSQL: banco retorna)]
  A -->|S3 API HTTPS| R[(Cloudflare R2: bucket privado)]
```

- O browser usa **mesma origem** (`/api/v1/...`) em desenvolvimento e produção. Não embutir URL da API ou segredo de R2 no bundle frontend; configurar base interna apenas para código server-side se realmente necessário. Em desenvolvimento use proxy/rewrite Next para a API via DNS interno Compose; publicar apenas frontend em localhost por padrão. Produção usa Caddy para API e páginas; não remover prefixo `/api/v1` (não usar `handle_path` para essa rota se o backend espera prefixo).
- `frontend` e `backend` no edge em produção; backend também na rede de dados. Nenhum frontend acessa PostgreSQL diretamente. Não publicar portas de banco/backend no host nem permitir acesso do público à rede de dados. Use nomes/aliases exclusivos `retorna-frontend` e `retorna-backend` para não colidir com outros projetos; confirme as redes e aliases reais antes do deploy. Se Caddy não estiver nas redes esperadas, não altere a topologia automaticamente.
- Health checks: `/api/v1/health/live` e `/api/v1/health/ready` (readiness verifica DB com consulta simples, não faz gravações nem verifica R2 continuamente); rota leve do frontend. Não expor dados de diagnóstico, DSN ou credenciais.

## 2. Organização do repositório

```text
retorna/
├── AGENTS.md
├── README.md                  # elaborado durante a implementação
├── docs/
│   ├── SPECIFICATION.md
│   ├── IMPLEMENTATION.md
│   └── INFRASTRUCTURE.md
├── prompts/                   # roteiro de implementação, pode ser arquivado depois
├── backend/
│   ├── app/                   # API, domínios, configurações, persistência
│   ├── alembic/
│   ├── tests/
│   ├── pyproject.toml
│   ├── uv.lock
│   └── Dockerfile
├── frontend/
│   ├── app/
│   ├── components/
│   ├── lib/
│   ├── tests/                 # inclui Playwright
│   ├── package.json
│   ├── pnpm-lock.yaml
│   └── Dockerfile
├── .github/workflows/
├── compose.yaml
├── compose.prod.yaml
├── .env.example
├── .env.prod.example
├── .gitignore
└── Makefile
```

Definir nomes de targets reais (e documentá-los): `make up`, `make down`, `make migrate`, `make seed`, `make reset-demo` (somente local, com confirmação e banco de demonstração), `make lint`, `make test`, `make typecheck`, `make build`, `make e2e`, `make health`, `make deploy` (produção; operação manual controlada). Use `docker compose` v2. Dependências e testes executados em containers; PostgreSQL de testes separado do banco de desenvolvimento/produção. Instalações com uv/pnpm e lockfiles em modo congelado para CI. Nenhuma dependência de software adicional na VPS.

## 3. Configuração e variáveis

Nomes abaixo são o contrato sugerido; mantenha coerência entre código, `.env.example`, Compose, CI e documentação. Exigir configuração válida em produção e falhar de modo seguro. Nunca gravar segredos reais no Git.

| Variável | Desenvolvimento | Produção |
|---|---|---|
| `APP_ENV` | `development` | `production` |
| `APP_BASE_URL` | `http://localhost:3000` (ajustável) | `https://<HOSTNAME>` |
| `DATABASE_URL` | DSN do PostgreSQL Compose | DSN dedicado no Postgres existente, via rede de dados |
| `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD` | valores locais não sensíveis | não provisionar container de DB; criar banco/role próprios manualmente |
| `SESSION_COOKIE_SECURE` | false para localhost HTTP | true |
| `SESSION_TTL_HOURS` | 12 | 12 (ajustável) |
| `PUBLIC_TOKEN_TTL_DAYS` | 30 | 30 (ajustável; revogável) |
| `STORAGE_BACKEND` | `local` | `s3` |
| `LOCAL_STORAGE_PATH` | volume `/app/data/uploads` | não usado |
| `S3_ENDPOINT_URL` | não usado | `https://<ACCOUNT_ID>.r2.cloudflarestorage.com` |
| `S3_REGION` | não usado | `auto` |
| `S3_BUCKET` | não usado | bucket privado exclusivo (ex.: `retorna-demo`) |
| `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` | vazias | token de acesso R2 restrito ao bucket |
| `MAX_UPLOAD_BYTES`, `MAX_ATTACHMENTS_PER_ORDER` | `10485760`, `20` | iguais, ajustáveis |
| `INTERNAL_API_URL` | `http://backend:8000` | `http://retorna-backend:8000` (somente server-side, caso usado) |
| `IMAGE_TAG`, `GHCR_NAMESPACE` | não necessário | tag imutável por SHA e namespace GitHub efetivo |

Se houver secret adicional para sessão, CSRF ou outros fins, gerar por ferramenta criptográfica no ambiente autorizado e documentar rotação. A senha inicial de demo é fornecida interativamente ou por variável não versionada; não incluir senha pública na landing page, README ou logs. Usar `docker compose --env-file .env.prod -f compose.prod.yaml`; permissões restritas no arquivo de produção (ex.: 0600, dono deploy). Não assumir que variáveis `.env` chegam ao container sem declarar explicitamente `environment` ou `env_file`.

## 4. Armazenamento local / R2

Interface única, pequenas operações `put`, `open`/`get`, `delete`, com chave opaca e metadata. Adapters `LocalStorage` (diretório dedicado, prevenção de traversal e symlink; volume persistente) e `S3Storage` (boto3, endpoint configurável, compatível com AWS S3). Imagens redimensionadas/reencodadas quando necessário, sem EXIF; PDF como download. Não usar acesso público ao bucket ou Cloudflare custom domain público para arquivos.

Para simplificar a demo e evitar URLs temporárias vazando, o padrão é **download/stream através da API após autorização**, com limite e cabeçalhos adequados. URLs pré-assinadas de curta validade podem ser alternativa apenas se houver justificativa e teste de privacidade; nunca tornar URLs permanentes públicas. Se o backend recebe uploads, CORS de bucket não é necessário. Credencial R2 somente no backend, escopo object read/write apenas no bucket dedicado, sem acesso a buckets de backup. Criar bucket no painel Cloudflare, manter acesso público desabilitado, gerar token S3 e preencher `.env.prod` manualmente. Não presumir custo zero: acompanhar uso de armazenamento/operações e franquia compartilhada.

## 5. PostgreSQL e redes existentes

- Confirmar nomes de redes externas (`vps-edge`, `vps-data`) e alias real do PostgreSQL com `docker network inspect`/`docker ps` em momento autorizado, sem capturar segredos. Não criar/remover/reconfigurar redes compartilhadas por automação sem autorização.
- Provisionar banco `retorna` e role dedicada com login e senha forte, sem superusuário, sem acesso a outros bancos; owner/migrações autorizadas apenas no banco dedicado. O comando de criação depende de como o PostgreSQL atual está administrado. Elaborar runbook manual com placeholders, nunca executar contra instância errada. Separar ambiente de teste local.
- Confirmar backup/restore do banco exclusivo e dos objetos R2; verificar se a rotina existente inclui o novo banco (não assumir). Backup PostgreSQL e retenção dos objetos não equivalem automaticamente a recuperação completa. Demonstrar procedimento de restore em ambiente isolado, sem apagar produção.

## 6. Caddy (fragmento ilustrativo, revisar antes de aplicar)

```caddyfile
<HOSTNAME> {
    log {
        output discard
    }

    @portal path /acompanhar /acompanhar/* /api/v1/portal /api/v1/portal/*
    header @portal {
        >Cache-Control "private, no-store"
        >Referrer-Policy "no-referrer"
        >X-Robots-Tag "noindex, nofollow, noarchive"
    }

    @api path /api/v1 /api/v1/*
    handle @api {
        reverse_proxy retorna-backend:8000
    }
    handle {
        reverse_proxy retorna-frontend:3000
    }

    handle_errors {
        header @portal {
            Cache-Control "private, no-store"
            Referrer-Policy "no-referrer"
            X-Robots-Tag "noindex, nofollow, noarchive"
        }
        respond @portal "Acompanhamento temporariamente indisponível." {err.status_code}
        respond "{err.status_text}" {err.status_code}
    }
}
```

O Caddy já existente termina HTTPS; confirmar DNS, certificado, aliases e sintaxe com o comando de validação do container atual. Não inventar domínio nem editar Caddyfile remoto. Proteger endpoints e rotas públicas: não registrar caminhos com tokens de acompanhamento nos access logs, logs Next/Uvicorn e rastreamento; desabilitar ou redigir campos de URL/caminho em tais logs, confirmar por teste. Não registrar credenciais, cookies ou URLs assinadas. Restringir rate limit em login e decisões públicas com mecanismo simples, compatível com proxy confiável e sem Redis (um worker demonstrativo, limites básicos; não prometer defesa distribuída). Cabeçalhos de segurança, no-store nas áreas sensíveis, referrer policy e bloqueio de indexação para portal.

O fragmento descarta access logs do site inteiro, inclusive cabeçalhos, redirecionamentos e requisições a mídias locais. Mantenha o Caddy sem depuração ou rastreamento de requisições neste site e confira que nenhum logger global grava `http.log.access` em outro destino. O tratamento de erros do portal devolve uma mensagem genérica para falhas de proxy. Mantenha o Next em modo de produção, sem instrumentação que registre URLs, cabeçalhos ou respostas. O Uvicorn inicia com `--no-access-log`. A API pública recebe a credencial por `Authorization` e não usa o token nos caminhos. Na conferência de implantação, gere e revogue um link descartável, force uma falha de encaminhamento em um ambiente isolado e procure o valor nos logs em memória, exibindo apenas o resultado da verificação. [Documentação do Caddy sobre access logs](https://caddyserver.com/docs/caddyfile/directives/log) · [Tratamento de erros](https://caddyserver.com/docs/caddyfile/directives/handle_errors)

## 7. CI/CD e implantação

- CI em pull requests e pushes: verificar lockfiles, lint, typecheck, testes e build em Docker; PostgreSQL efêmero; nenhuma credencial R2/produção disponível para testes. E2E com storage local e screenshots; Playwright no container. Publicar artefatos de testes apenas sem segredos/tokens.
- Build das imagens de backend e frontend no GitHub Actions, publicar no GHCR com tag por SHA e, se útil, digest; evitar build na VPS. Imagens multi-stage, usuário não root, `output: standalone` Next quando compatível, arquivos de produção mínimos. Não usar tag mutável como mecanismo exclusivo de rollback.
- Deploy inicialmente **manual via `workflow_dispatch` ou procedimento local autorizado**, com `environment: production`, aprovação quando disponível, concorrência única, SSH/Tailscale conforme acesso existente, fingerprint/known_hosts validado (não `StrictHostKeyChecking=no`). Sem credencial inline. Se runner do GitHub não alcançar VPS por Tailscale, usar deploy manual pela estação com acesso; não expor SSH/abrir firewall para contornar. Confirmar com usuário mecanismo real e registry. Preferir credencial GHCR read-only se necessário.
- `compose.prod.yaml`: somente frontend/backend + eventual job efêmero de migração; `restart: unless-stopped`, health checks, limites iniciais verificáveis (backend e frontend 0,5 vCPU / 512 MiB cada; medir e ajustar se necessário), redes externas e imagens SHA. Um worker backend inicialmente; migração `alembic upgrade head` como etapa única, não em cada worker. Não iniciar seed/reset automaticamente em startup. Não usar `docker compose down -v`, limpeza global/prune, destruir DB compartilhado, nem reiniciar serviços alheios.
- Runbook: criar secrets/bucket/DB/hostname, validar `.env.prod` e Compose sem expor valores, registrar tag anterior e backup, pull das imagens, executar migration com imagem nova, `up -d` e health checks, validar HTTPS e fluxo central, monitorar consumo e logs. Se falhar, voltar tag anterior e executar `up -d`; migrações compatíveis com rollback ou recuperação manual de backup em caso de incompatibilidade. Nunca rodar downgrade destrutivo automaticamente. Segregar deploy/testes locais de operações reais. Não afirmar implantação concluída sem prova.
- Monitoramento: integrar endpoint de saúde ao Uptime Kuma já existente se autorizado; Prometheus/Grafana/cAdvisor já presentes podem acompanhar containers. Não alterar stacks compartilhadas sem autorização. Testar capacidade sem sobrecarregar VPS. R2 separado dos backups existentes.

## 8. Contingência da apresentação

Manter imagens e dependências Docker locais previamente construídas/puxadas, seed demonstrativo com datas relativas, storage local e `make up`/`make seed` funcionando sem internet após a preparação. Fazer teste real no notebook com rede desligada; se precisar demonstrar pelo celular, rede local autorizada/hotspot e configuração de base URL acessível, sem publicar na internet nem alterar firewall desnecessariamente. Levar vídeo ou screenshots do fluxo central como último recurso. Validar também desktop e celular na VPS antes da apresentação.

## 9. Dados a preencher pelo responsável (não bloquear etapas P01–P09)

- URL do repositório GitHub e namespace GHCR: `PENDENTE`.
- Hostname público do protótipo e DNS: `PENDENTE` (usar subdomínio disponível, não presumir `retornaapp.com.br`).
- Caminho real de deploy, nome/alias do Postgres e redes confirmadas: `PENDENTE` (proposta `/opt/apps/retorna`, `vps-edge`, `vps-data`).
- Bucket e endpoint R2, credenciais limitadas: preencher só no `.env.prod`.
- Acesso SSH/Tailscale/runner, secret de deploy e conta demo: configurar manualmente/confirmar com usuário.
