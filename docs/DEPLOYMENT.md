# Guia de implantação do Retorna na VPS

Este guia descreve como preparar, publicar, verificar e recuperar a implantação demonstrativa do Retorna. A publicação de novas imagens e as operações na VPS exigem execução autorizada. Use o terminal Bash nos blocos de comandos. Valores solicitados com `read` vêm da sua infraestrutura. Os caminhos da aplicação e da infraestrutura são `/opt/apps/retorna` e `/opt/vps-infra`.

A release guarda o SHA ativo e o anterior em `.release.env` e mantém o Compose de cada SHA em `releases/`. O banco, Caddy e monitoramento pertencem à infraestrutura compartilhada. O Retorna usa os serviços `retorna-backend` e `retorna-frontend` como nomes DNS em `vps-edge`. Somente a API usa `vps-data` e as credenciais do R2. Aplique as etapas abaixo em ordem.

## 1. Preparar o repositório e as permissões

**Onde** — estação com `gh` e página **Settings → Actions → General** de [cauafsantosdev/retorna](https://github.com/cauafsantosdev/retorna).

```bash
gh auth status
gh repo view cauafsantosdev/retorna --json nameWithOwner,defaultBranchRef,visibility
git remote get-url origin
git status --short --branch
```

Confirme o repositório `cauafsantosdev/retorna`, a branch `main` e o acesso de escrita do operador. Habilite GitHub Actions e permita `actions/checkout`. Mantenha o padrão do `GITHUB_TOKEN` com acesso de leitura. O job de publicação solicita `packages: write` e o job que consulta o CI solicita `actions: read`. Preserve a visibilidade privada dos pacotes `retorna-backend` e `retorna-frontend`. Se já existirem, habilite **Manage Actions access** para o repositório com permissão de escrita no pacote. Proteja a `main` e, quando disponível após a primeira execução, exija a verificação `validate` do Docker CI.

**Verifique** — é possível acessar as configurações, abrir a aba **Actions** e ver que a branch padrão continua `main`. [Permissões de pacotes no GitHub Actions](https://docs.github.com/en/packages/managing-github-packages-using-github-actions-workflows/publishing-and-installing-a-package-with-github-actions)

## 2. Configurar secrets e variables

**Onde** — estação e **Settings → Environments**. Para a primeira publicação e para o deploy manual pela estação, o conjunto de secrets/variables obrigatórias é vazio. Use o job SSH apenas quando um runner do GitHub tiver acesso aprovado ao endereço e à porta SSH existentes. Se o acesso for somente pela estação/Tailscale ou o plano do repositório carecer de suporte a environments, mantenha `deploy=false` e siga a etapa 11 pela estação.

Para habilitar o job SSH, crie o environment `production`, limite deploys à branch `main` e configure revisores se a conta oferecer a opção. Use uma chave específica para o Retorna. Autorize somente a chave pública na conta de deploy já aprovada na VPS. No console confiável da OVH, ou com um administrador por um canal já validado, obtenha o fingerprint real da host key, por exemplo `sudo ssh-keygen -lf /etc/ssh/ssh_host_ed25519_key.pub` se a VPS usar essa chave.

Na estação, escolha um diretório local privado e compare o fingerprint obtido pela rede com o do console **antes** de configurar os secrets.

```bash
read -rp 'Caminho absoluto de um novo diretório privado de chaves: ' KEY_DIR
install -d -m 700 "$KEY_DIR"
ssh-keygen -t ed25519 -N '' -C retorna-actions -f "$KEY_DIR/retorna-actions"
read -rp 'Host SSH acessível pelo runner: ' PROD_SSH_HOST
read -rp 'Porta SSH aprovada: ' PROD_SSH_PORT
read -rp 'Usuário de deploy na VPS: ' PROD_SSH_USER
read -rp 'Origem pública HTTPS do Retorna, sem barra final: ' PROD_APP_URL
ssh-keyscan -T 5 -p "$PROD_SSH_PORT" -t ed25519 "$PROD_SSH_HOST" > "$KEY_DIR/known_hosts"
ssh-keygen -lf "$KEY_DIR/known_hosts"
```

Depois de validar o fingerprint, grave estes cinco secrets e uma variável no environment. A chave pública `retorna-actions.pub` é o único arquivo da estação a ser adicionado à entrada autorizada da conta SSH. A conta deve ser administrada pelo operador da VPS e o acesso ao Docker equivale a privilégio elevado.

```bash
# Estação, pelo acesso já autorizado à conta de deploy da etapa 3.
read -rp 'Destino SSH já autorizado da conta de deploy (usuário@host): ' AUTHORIZED_SSH
read -rp 'Porta do acesso já autorizado: ' AUTHORIZED_PORT
ssh -o StrictHostKeyChecking=yes -p "$AUTHORIZED_PORT" "$AUTHORIZED_SSH" \
  'umask 077; install -d -m 0700 "$HOME/.ssh"; touch "$HOME/.ssh/authorized_keys";
   chmod 0600 "$HOME/.ssh/authorized_keys";
   IFS= read -r key && { grep -qxF -- "$key" "$HOME/.ssh/authorized_keys" ||
   printf "%s\n" "$key" >> "$HOME/.ssh/authorized_keys"; }' < "$KEY_DIR/retorna-actions.pub"
```

```bash
gh secret set --repo cauafsantosdev/retorna --env production PROD_SSH_PRIVATE_KEY < "$KEY_DIR/retorna-actions"
gh secret set --repo cauafsantosdev/retorna --env production PROD_SSH_KNOWN_HOSTS < "$KEY_DIR/known_hosts"
printf '%s' "$PROD_SSH_HOST" | gh secret set --repo cauafsantosdev/retorna --env production PROD_SSH_HOST
printf '%s' "$PROD_SSH_PORT" | gh secret set --repo cauafsantosdev/retorna --env production PROD_SSH_PORT
printf '%s' "$PROD_SSH_USER" | gh secret set --repo cauafsantosdev/retorna --env production PROD_SSH_USER
gh variable set --repo cauafsantosdev/retorna --env production PROD_APP_URL --body "$PROD_APP_URL"
gh secret list --repo cauafsantosdev/retorna --env production
gh variable list --repo cauafsantosdev/retorna --env production
```

**Verifique** — confira os cinco nomes, a origem HTTPS e a proteção disponível. Teste a autenticação com `ssh -o BatchMode=yes -o StrictHostKeyChecking=yes -o IdentitiesOnly=yes -o "UserKnownHostsFile=$KEY_DIR/known_hosts" -i "$KEY_DIR/retorna-actions" -p "$PROD_SSH_PORT" "$PROD_SSH_USER@$PROD_SSH_HOST" true` de um ponto de acesso aprovado. A capacidade de conexão da estação não confirma a do runner. As credenciais de banco, R2, demo e pull privado no GHCR ficam fora dos secrets do workflow. [Recursos de environments por plano](https://docs.github.com/en/actions/how-tos/deploy/configure-and-manage-deployments/manage-environments)

## 3. Preparar a VPS e conferir a infraestrutura

**Onde** — VPS autorizada, primeiro como administrador para criar o diretório e depois como a conta de deploy.

```bash
read -rp 'Conta de deploy existente: ' DEPLOY_USER
id "$DEPLOY_USER"
sudo install -d -m 0700 -o "$DEPLOY_USER" -g "$(id -gn "$DEPLOY_USER")" /opt/apps/retorna
sudo -iu "$DEPLOY_USER"
```

Na sessão da conta de deploy, verifique ferramentas existentes e topologia. As imagens da release são `linux/amd64`, como nos projetos de referência. Confirme a arquitetura antes da primeira publicação.

```bash
cd /opt/apps/retorna
stat -c '%U %a %n' .
command -v bash flock git tar install sha256sum
docker --context default info --format '{{.OSType}}/{{.Architecture}}'
docker --context default compose version
docker --context default network inspect vps-edge vps-data --format '{{.Name}} {{range .IPAM.Config}}{{.Subnet}} {{end}}'
cd /opt/vps-infra
docker compose config --services
docker compose ps postgres caddy
docker inspect "$(docker compose ps -q postgres)" \
  --format '{{index .Config.Labels "com.docker.compose.project"}} {{range $n,$v := .NetworkSettings.Networks}}{{$n}} {{$v.Aliases}}{{end}}'
docker inspect "$(docker compose ps -q caddy)" \
  --format '{{range $n,$v := .NetworkSettings.Networks}}{{$n}} {{end}}'
```

**Verifique** — diretório com dono correto e modo `700`, Docker local com acesso, Compose compatível com `up --wait`, PostgreSQL no projeto `vps-infra` com serviço `postgres` na rede de dados e Caddy na rede de borda. No repositório de referência, o alias e a porta de PostgreSQL são `postgres:5432`. Use os valores constatados na VPS. O deploy usa a identificação Compose do PostgreSQL para executar o backup dedicado. Caso a instalação viva tenha outro projeto ou serviço, alinhe o identificador no script e repita o ensaio antes de publicar. As redes devem existir antes da release.

## 4. Criar o banco e a role PostgreSQL

**Onde** — VPS, `/opt/vps-infra`, operador do PostgreSQL. A role e o banco se chamam `retorna`. Gere e guarde uma senha forte no gerenciador do operador. O uso de uma senha hexadecimal longa simplifica a DSN. Para outros caracteres, aplique codificação percentual ao componente de senha. Use o prompt oculto de `psql` para atribuir a senha.

```bash
cd /opt/vps-infra
docker compose exec postgres sh -ec 'exec psql -X -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB"'
```

No `psql`, consulte se os nomes já existem. Para banco novo, os dois resultados devem estar vazios. Se houver objetos preexistentes, confirme proprietário e uso com o DBA antes de seguir.

```sql
SELECT rolname FROM pg_roles WHERE rolname = 'retorna';
SELECT datname FROM pg_database WHERE datname = 'retorna';
CREATE ROLE retorna LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
SET password_encryption TO 'scram-sha-256';
\password retorna
CREATE DATABASE retorna OWNER retorna;
REVOKE ALL ON DATABASE retorna FROM PUBLIC;
SELECT datname, pg_get_userbyid(datdba) AS owner
FROM pg_database WHERE datname = 'retorna';
\q
```

Antes de entregar a credencial à aplicação, confirme que as regras existentes permitem conexão a `retorna` somente pela rede de dados e negam o login dessa role nos demais bancos. A regra `CONNECT` concedida a `PUBLIC` em outros bancos pode valer mesmo sem grants diretos para `retorna`. Se já houver isolamento, valide-o com os testes abaixo. Caso contrário, o DBA deve aprovar e aplicar uma regra específica para a role antes do primeiro deploy. Descubra o caminho e o cliente de teste.

```bash
docker compose exec -T postgres sh -ec 'psql -XAt -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "SHOW hba_file"'
docker inspect "$(docker compose ps -q postgres)" --format '{{range .Mounts}}{{println .Source "->" .Destination}}{{end}}'
docker network inspect vps-data --format '{{range .IPAM.Config}}{{println .Subnet}}{{end}}'
PG_CLIENT_IMAGE="$(docker inspect "$(docker compose ps -q postgres)" --format '{{.Image}}')"
```

Na configuração gerenciada pelo DBA, preserve uma cópia privada do HBA atual e insira as regras abaixo antes das regras gerais. Use uma linha de permissão por CIDR confirmado da rede `vps-data`. Mantenha o padrão de TLS já adotado. Se o PostgreSQL usa TLS nessa rede, use `hostssl` nas permissões e configure a DSN com o modo e CA aprovados.

Para um HBA persistido no volume PGDATA e com `vi` no container:

```bash
read -rp 'Caminho HBA confirmado no container: ' HBA_PATH
docker compose exec -T -u postgres postgres sh -ec \
  'umask 077; cp -- "$1" "$1.retorna-$(date -u +%Y%m%dT%H%M%SZ).bak"' sh "$HBA_PATH"
docker compose exec -u postgres postgres vi "$HBA_PATH"
```

Para um HBA persistido em arquivo montado:

```bash
read -rp 'Caminho de origem confirmado do HBA no host: ' HBA_HOST_PATH
sudo install -m 0600 "$HBA_HOST_PATH" "$HBA_HOST_PATH.retorna-$(date -u +%Y%m%dT%H%M%SZ).bak"
sudoedit "$HBA_HOST_PATH"
```

```text
host     retorna    retorna    <CIDR_DA_VPS_DATA>    scram-sha-256
host     all        retorna    all                   reject
local    all        retorna                          reject
```

Confira que o contador abaixo retorna `0` antes de recarregar **somente** a configuração. Se ocorrer erro de sintaxe, corrija ou restaure apenas o arquivo da alteração.

```bash
docker compose exec -T postgres sh -ec 'psql -XAt -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "SELECT count(*) FROM pg_hba_file_rules WHERE error IS NOT NULL"'
docker compose exec -T postgres sh -ec 'psql -XAt -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "SELECT pg_reload_conf()"'
read -rp 'Alias PostgreSQL confirmado: ' PG_ALIAS
read -rp 'Porta PostgreSQL confirmada: ' PG_PORT
read -rp 'Outro banco existente para provar o bloqueio: ' PG_OTHER_DB
docker run --rm -it --network vps-data "$PG_CLIENT_IMAGE" \
  psql -XAt -v ON_ERROR_STOP=1 -h "$PG_ALIAS" -p "$PG_PORT" -U retorna -W -d retorna \
  -c 'SELECT current_database(), current_user'
docker run --rm -it --network vps-data "$PG_CLIENT_IMAGE" \
  psql -XAt -v ON_ERROR_STOP=1 -h "$PG_ALIAS" -p "$PG_PORT" -U retorna -W -d "$PG_OTHER_DB" -c 'SELECT 1'
```

**Verifique** — `retorna|retorna` na conexão dedicada, recusa de autenticação no outro banco e os health checks dos serviços compartilhados existentes. A role de administração do banco fica com o operador da infraestrutura. [Seleção de regras e validação do HBA no PostgreSQL](https://www.postgresql.org/docs/17/auth-pg-hba-conf.html)

## 5. Criar o bucket Cloudflare R2

**Onde** — painel Cloudflare, **R2 Object Storage → Overview → Create bucket**. Forneça um nome exclusivo para as evidências do Retorna e selecione localização/jurisdição e classe de armazenamento de acordo com a conta. Em **Settings**, confirme que **Public Development URL** (`r2.dev`) está desabilitada e que **Custom Domains** está vazio. Como o navegador envia e recebe arquivos pela API do Retorna, a configuração de CORS do bucket pode ficar vazia.

**Verifique** — o bucket aparece na conta com acesso privado e sem endpoint público. Anote somente o nome e o endpoint S3 do painel. [Criação de bucket R2 pelo painel](https://developers.cloudflare.com/r2/get-started/s3/)

## 6. Criar as credenciais S3/R2

**Onde** — painel Cloudflare em **R2 Object Storage → Overview → Manage API Tokens**. Crie um token de conta para o Retorna com **Object Read & Write** e **Apply to specific buckets only**, selecionando o bucket da etapa 5. Guarde ID e segredo de acesso S3 no gerenciador dedicado e use o endpoint fornecido pelo painel. Use `auto` em `S3_REGION`.

**Verifique** — o escopo mostra somente o bucket do Retorna e os poderes de objetos. Valide gravação, leitura e exclusão pela aplicação na etapa 13. A credencial de backup da etapa 14 usa um escopo próprio. [Credenciais S3 do Cloudflare R2](https://developers.cloudflare.com/r2/get-started/s3/#2-generate-api-credentials)

## 7. Publicar o DNS

**Onde** — painel do provedor de DNS da zona e estação. Forneça o subdomínio que você reservou e o IPv4/IPv6 real da VPS obtido no painel OVH. Crie um registro A para o IPv4 e um AAAA somente se houver IPv6 funcional no Caddy. Em zonas Cloudflare, use **DNS only** na emissão inicial com Caddy. Se habilitar proxy posteriormente, valide o caminho de renovação da certificação e HTTPS até a origem.

```bash
read -rp 'Hostname público do Retorna: ' APP_HOST
getent ahostsv4 "$APP_HOST"
getent ahostsv6 "$APP_HOST"
```

**Verifique** — os endereços públicos correspondem aos registros planejados. Teste de outra rede após a propagação se houver cache local. A confirmação de TLS vem na etapa 13. [Gerenciamento de registros no Cloudflare DNS](https://developers.cloudflare.com/dns/manage-dns-records/how-to/create-dns-records/)

## 8. Preparar e validar o Caddy

**Onde** — estação e VPS, `/opt/vps-infra`. Confirme que a configuração viva importa `/etc/caddy/sites/*.caddy` e que o mount aponta para `/opt/vps-infra/caddy/sites`, como no repositório de referência. Use a chave e o `known_hosts` aprovados da estação. Se o runner não for usado, estes podem ser os arquivos SSH já autorizados do operador.

```bash
# Estação
read -rp 'Hostname público do Retorna: ' APP_HOST
[[ "$APP_HOST" =~ ^[A-Za-z0-9][A-Za-z0-9.-]*$ ]] || exit 1
read -rp 'Host SSH alcançável da estação: ' STATION_SSH_HOST
read -rp 'Porta SSH: ' PROD_SSH_PORT
read -rp 'Conta de deploy SSH: ' PROD_SSH_USER
read -rp 'Caminho da chave SSH autorizada da estação: ' PROD_SSH_KEY_FILE
read -rp 'Caminho do known_hosts validado para este endpoint: ' PROD_SSH_KNOWN_HOSTS_FILE
SSH_REF="$PROD_SSH_USER@$STATION_SSH_HOST"
SSH_OPTIONS=(-i "$PROD_SSH_KEY_FILE" -o StrictHostKeyChecking=yes -o IdentitiesOnly=yes \
  -o "UserKnownHostsFile=$PROD_SSH_KNOWN_HOSTS_FILE")
sed "s/<HOSTNAME>/$APP_HOST/g" deploy/Caddyfile.retorna.example |
  ssh "${SSH_OPTIONS[@]}" -p "$PROD_SSH_PORT" "$SSH_REF" \
  'umask 077; cd /opt/apps/retorna && cat > retorna.caddy.pending'
```

Na VPS, valide a configuração combinada. Execute em uma janela autorizada, em coordenação com o operador do Caddy. Se `retorna.caddy` já existir, confira e ajuste apenas esse fragmento com o operador antes de prosseguir.

```bash
cd /opt/vps-infra
test ! -e caddy/sites/retorna.caddy &&
  sudo install -m 0644 /opt/apps/retorna/retorna.caddy.pending caddy/sites/retorna.caddy
docker compose exec -T caddy caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile
```

**Verifique** — configuração válida e sem conflito de domínio. Se falhar e você tiver acabado de criar o fragmento, retire apenas `caddy/sites/retorna.caddy` e corrija a cópia de trabalho. Faça o reload do Caddy na etapa 11. Antes de habilitar tráfego, confirme que a configuração global não registra `http.log.access` do site em outro destino e que o modo debug está desativado. O fragmento descarta access logs, preserva o prefixo `/api/v1` e aplica os cabeçalhos privados até em falhas de proxy. [Log do Caddy](https://caddyserver.com/docs/caddyfile/directives/log) · [Erros de encaminhamento do Caddy](https://caddyserver.com/docs/caddyfile/directives/handle_errors)

## 9. Configurar o arquivo privado de produção

**Onde** — copie o template da estação e edite-o na VPS como a conta de deploy. Use o mesmo terminal da etapa 8 para a cópia e o acesso.

```bash
# Estação. Preserva um arquivo de configuração que já exista.
ssh "${SSH_OPTIONS[@]}" -p "$PROD_SSH_PORT" "$SSH_REF" \
  'umask 077; set -C; cd /opt/apps/retorna && cat > .env.prod' < .env.prod.example
```

```bash
# VPS
cd /opt/apps/retorna
"${EDITOR:-vi}" .env.prod
chmod 0600 .env.prod
stat -c '%U %a %n' .env.prod
```

| Preencher ou confirmar | Valor |
|---|---|
| `APP_BASE_URL` | `https://` seguido do hostname confirmado, sem caminho. Deve coincidir com `PROD_APP_URL` se usar Actions. |
| `DATABASE_URL` | `postgresql+psycopg://retorna:SENHA_CODIFICADA@ALIAS:PORTA/retorna`. Use senha, alias e porta da etapa 4. |
| `S3_ENDPOINT_URL`, `S3_BUCKET` | Endpoint HTTPS e nome do bucket privado das etapas 5–6. |
| `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY` | Credenciais S3 específicas para esse bucket. Use aspas simples no dotenv se houver caracteres especiais. |
| `GHCR_NAMESPACE`, `EDGE_NETWORK`, `DATA_NETWORK` | `cauafsantosdev`, `vps-edge` e `vps-data`, conferidos nos passos anteriores. |
| `SESSION_TTL_HOURS`, `PUBLIC_TOKEN_TTL_DAYS`, `MAX_UPLOAD_BYTES`, `MAX_ATTACHMENTS_PER_ORDER` | Mantenha os valores do template ou ajuste os limites demonstrativos deliberadamente. |
| `S3_REGION` | `auto`. |

**Verifique** — dono é a conta de deploy e modo é `600`. O script valida a interpolação via `docker compose config --quiet`, carrega as configurações do backend e confere a conexão com o PostgreSQL compartilhado ao fazer o primeiro deploy. Use a opção `--quiet` também ao validar à mão. O modo de produção, o cookie Secure e o adapter S3 são definidos pelo Compose. O SHA é registrado pela release.

## 10. Preparar o pull privado do GHCR

**Onde** — GitHub e VPS como a conta de deploy. Mantenha os pacotes de runtime privados. Para pull na VPS, use uma conta com leitura dos dois pacotes e um personal access token clássico com somente `read:packages`, autorizado para SSO se aplicável. A sessão do workflow usa `GITHUB_TOKEN` para publicar.

```bash
# VPS
umask 077
install -d -m 0700 "$HOME/.docker"
read -rp 'Conta GitHub com leitura dos dois pacotes: ' GHCR_USER
read -rsp 'PAT clássico read:packages: ' GHCR_PAT
printf '\n'
printf '%s' "$GHCR_PAT" | docker --context default login ghcr.io -u "$GHCR_USER" --password-stdin
unset GHCR_PAT
if test -f "$HOME/.docker/config.json"; then chmod 0600 "$HOME/.docker/config.json"; fi
```

**Verifique** — `Login Succeeded`. Após a publicação, os dois `docker pull` da etapa 11 confirmam as permissões. Proteja a conta de deploy e o seu diretório de credenciais Docker. Use a configuração padrão em `$HOME/.docker` para que o script encontre a autenticação. [Autenticação no Container registry](https://docs.github.com/en/packages/working-with-a-github-packages-registry/working-with-the-container-registry#authenticating-to-the-container-registry)

## 11. Publicar e implantar o primeiro SHA

**Onde** — estação. Envie a P10 ao GitHub somente na janela autorizada. Se `main` já exigir PR, suba a branch aprovada, abra o PR e faça merge pela interface. Aguarde o CI de `main` no SHA a publicar.

```bash
# Use este push se a política da branch permitir.
git push origin main
git fetch origin main
SHA="$(git rev-parse origin/main)"
gh run list --repo cauafsantosdev/retorna --workflow ci.yml --branch main --commit "$SHA"
read -rp 'ID do Docker CI de main para este SHA: ' CI_RUN
gh run watch "$CI_RUN" --repo cauafsantosdev/retorna --exit-status
gh workflow run release.yml --repo cauafsantosdev/retorna --ref main -f deploy=false
gh run list --repo cauafsantosdev/retorna --workflow release.yml --branch main --commit "$SHA"
read -rp 'ID da publicação para este SHA: ' RELEASE_RUN
gh run watch "$RELEASE_RUN" --repo cauafsantosdev/retorna --exit-status
```

**Verifique** — jobs `verify-ci` e `publish` aprovados, com os dois pacotes vinculados ao repositório e a tag de 40 caracteres correspondente. Na VPS, teste o pull como a conta de deploy.

```bash
read -rp 'SHA publicado (40 caracteres): ' SHA
[[ "$SHA" =~ ^[0-9a-f]{40}$ ]] || exit 1
docker --context default pull "ghcr.io/cauafsantosdev/retorna-backend:$SHA"
docker --context default pull "ghcr.io/cauafsantosdev/retorna-frontend:$SHA"
```

**Pela estação** — use esta opção para a primeira implantação, inclusive se o acesso à VPS for via Tailscale. O script envia somente o Compose, o Makefile e o script da revisão publicada. Para uma chave protegida por senha, carregue-a no `ssh-agent` disponível antes de executar o script.

```bash
export PROD_SSH_HOST="$STATION_SSH_HOST"
export PROD_SSH_PORT PROD_SSH_USER PROD_SSH_KEY_FILE PROD_SSH_KNOWN_HOSTS_FILE
bash scripts/ship-release.sh "$SHA"
```

**Pelo Actions** — com conectividade e environment verificados, ative o fragmento Caddy com o reload abaixo e execute `gh workflow run release.yml --repo cauafsantosdev/retorna --ref main -f deploy=true` na estação. Aprove o environment se houver essa etapa. Confirme que a execução aponta para o SHA desejado. O job reutiliza as imagens verificadas, envia o pacote por SSH e confere os três endpoints HTTPS. Use a estação se a conexão do runner falhar.

O script valida a configuração, baixa as imagens do SHA, prova que a DSN aponta para o banco dedicado na instância compartilhada, grava um dump só do Retorna com checksum, marca a operação pendente e roda `alembic upgrade head` uma vez em container efêmero. Em seguida, reconcilia os dois containers, aguarda health checks e registra a release ativa após os testes internos. O lock local serializa operações da estação e do Actions.

Em atualizações, revise as migrações antes de publicar. Para mudanças que exigem interromper a versão antiga antes de migrar, use uma janela de manutenção pela estação, gere a cópia pareada do banco e do R2 da etapa 14 e mantenha os serviços do Retorna parados até aplicar o novo SHA. Registre o ponto de recuperação antes de começar.

Depois de implantar pela estação, ative o fragmento Caddy e confira a saúde interna.

```bash
cd /opt/vps-infra
docker compose exec -T caddy caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile &&
  docker compose exec -T caddy caddy reload --config /etc/caddy/Caddyfile --adapter caddyfile
cd /opt/apps/retorna
ACTIVE_SHA="$(sed -n 's/^IMAGE_TAG=//p' .release.env)"
bash "releases/$ACTIVE_SHA/scripts/deploy.sh" health
docker compose --env-file .env.prod --env-file .release.env \
  -f "releases/$ACTIVE_SHA/compose.prod.yaml" ps
```

Na VPS com Make, `make -f "releases/$ACTIVE_SHA/Makefile" health-prod` executa a mesma conferência. **Verifique** — dois containers saudáveis, nenhum mapeamento de porta, SHA correspondente, dump dedicado registrado e ausência de `.release.pending`. Se falhar, consulte a etapa 15.

## 12. Executar o seed demonstrativo

**Onde** — VPS, conta de deploy e terminal interativo. Prepare três senhas distintas de 12 a 128 caracteres no gerenciador e forneça-as aos prompts ocultos. Use somente os dados fictícios da demonstração.

```bash
cd /opt/apps/retorna
ACTIVE_SHA="$(sed -n 's/^IMAGE_TAG=//p' .release.env)"
docker compose --env-file .env.prod --env-file .release.env \
  -f "releases/$ACTIVE_SHA/compose.prod.yaml" exec retorna-backend \
  python -m app.auth.seed --allow-production
```

**Verifique** — seed concluído com três perfis sintéticos e número da OS **Circuito Sul Bancada Demo**. O seed grava evidências fictícias no R2. Se falhar, corrija a conectividade ou as credenciais e repita o comando. A rotina é aditiva e preserva senhas já provisionadas. Os logins fictícios estão no [guia de desenvolvimento](DEVELOPMENT.md#executar-localmente).

## 13. Validar o sistema publicado

**Onde** — estação, de preferência também a partir de uma rede externa, e navegador desktop/celular.

```bash
bash scripts/public-health.sh "https://$APP_HOST"
curl -fsS -o /dev/null -w 'Landing HTTP %{http_code}\n' "https://$APP_HOST/"
curl -sS -o /dev/null -D - "https://$APP_HOST/acompanhar/prova-invalida" |
  grep -Ei '^(HTTP/|cache-control:|referrer-policy:|x-robots-tag:)'
```

**Verifique** — certificado confiável, três endpoints JSON saudáveis, landing 200 e link inválido 404 com `no-store`, `no-referrer` e `noindex`. Em **Network** no navegador, confira `Secure`, `HttpOnly` e `SameSite=Lax` no cookie de sessão. Entre como administrador, abra a OS do seed e verifique checklist, orçamento, agenda e dashboard. Gere um link descartável e abra-o numa janela anônima. Em uma OS fictícia de ensaio, decida o orçamento pelo portal e confira a mudança no painel.

**R2** — envie à OS de ensaio um PDF pequeno e válido com texto fictício. Baixe o arquivo autenticado e compare os bytes na estação. O processamento de imagens pode alterar os bytes, por isso o PDF é adequado a uma comparação com o original. Abra o endereço interno de download numa janela anônima e confirme HTTP 401. Autorize o compartilhamento na OS, verifique o arquivo no portal daquela OS, retire a autorização e confirme que o arquivo fica indisponível ao cliente. Confira no painel do R2 a criação e, após remover a evidência pelo Retorna, a exclusão. Revogue o link de ensaio.

```bash
read -rp 'Caminho do PDF de teste enviado: ' ORIGINAL
read -rp 'Caminho do PDF baixado pela API: ' BAIXADO
sha256sum "$ORIGINAL" "$BAIXADO"
cmp -- "$ORIGINAL" "$BAIXADO"
```

**Logs** — na VPS, após criar, consultar e revogar um link descartável, procure o valor em memória e mostre somente o resultado. A checagem de falha de upstream deve usar ambiente isolado.

```bash
cd /opt/apps/retorna
ACTIVE_SHA="$(sed -n 's/^IMAGE_TAG=//p' .release.env)"
read -rsp 'Código descartável do acompanhamento (último segmento): ' TEST_CODE
printf '\n'
if [[ -n "$TEST_CODE" ]]; then
  if { docker compose --env-file .env.prod --env-file .release.env \
        -f "releases/$ACTIVE_SHA/compose.prod.yaml" logs 2>&1
       (cd /opt/vps-infra && docker compose logs caddy 2>&1)
     } | grep -F -f <(printf '%s\n' "$TEST_CODE") >/dev/null; then
    printf '%s\n' 'Falha: o código de acompanhamento apareceu nos logs.'
  else
    printf '%s\n' 'Código de acompanhamento ausente dos logs consultados.'
  fi
fi
unset TEST_CODE
```

Confira que os comandos de log retornaram normalmente e verifique se existe coleta global adicional. Registre o SHA, a data e os resultados do HTTPS, login, OS e R2. Marque **implantado e verificado** depois dos testes desta etapa.

## 14. Configurar monitoramento e verificar backups

**Onde** — estação e monitoramento da VPS, com autorização do operador. No Uptime Kuma já existente, use o endereço administrativo aprovado. Se a instalação viva mantiver o bind do repositório de referência em `127.0.0.1:3001`, abra o túnel com uma porta local livre.

```bash
read -rp 'Porta local livre para o túnel do Kuma: ' KUMA_LOCAL_PORT
ssh "${SSH_OPTIONS[@]}" -p "$PROD_SSH_PORT" -N \
  -L "$KUMA_LOCAL_PORT:127.0.0.1:3001" "$SSH_REF"
```

No navegador da estação, abra `http://127.0.0.1:PORTA_LOCAL`. Adicione monitores HTTPS de `/health` e `/api/v1/health/ready` com status esperado 200 e verificação de certificado ativa. Configure o canal de alerta aprovado e teste-o pela interface. No Grafana existente, procure os dois containers nas métricas de cAdvisor. Confira CPU, memória, OOM, reinícios e disco.

```bash
# VPS
docker ps --filter label=com.docker.compose.project=retorna-production
docker stats --no-stream $(docker ps -q --filter label=com.docker.compose.project=retorna-production)
systemctl list-timers postgres-backup.timer
sudo systemctl show postgres-backup.service -p Result -p ExecMainStatus
sudo find /var/backups/vps-infra/postgres -maxdepth 1 -type f -name 'postgres-*.sql.gz' -printf '%TY-%Tm-%Td %TH:%TM %p\n'
```

**Verifique** — monitores UP, alerta recebido, nenhum OOM e capacidade suficiente. Confira timer e arquivos com o responsável pelo `vps-infra`. A referência versionada usa `pg_dumpall` semanal com cópia opcional para outro bucket. O deploy do Retorna gera um dump dedicado. Teste a inclusão do novo banco no backup global sem imprimir o SQL.

```bash
read -rp 'Caminho do dump global recente que deve incluir retorna: ' GLOBAL_DUMP
sudo gzip -t "$GLOBAL_DUMP" &&
  sudo gzip -dc "$GLOBAL_DUMP" | grep -x 'CREATE DATABASE retorna .*' >/dev/null
```

Use o dump global para recuperação da infraestrutura inteira. Para recuperar o Retorna, mantenha uma cópia dedicada com checksum e uma cópia independente dos objetos R2. Confira retenção, acesso de recuperação e cópia fora da VPS. [Rotina de backup do vps-infra](https://github.com/cauafsantosdev/vps-infra/blob/2cd0dbe84ab9/docs/BACKUPS.md)

### Cópia consistente do banco e objetos

**Onde** — VPS para o dump e pausa das escritas, estação com Docker para copiar e verificar o R2. Combine uma janela de manutenção e suspenda os deploys. Na VPS, execute como a conta de deploy e mantenha aberto o shell que possui o lock.

```bash
cd /opt/apps/retorna
flock -n .release.lock bash
```

Dentro desse shell:

```bash
set -euo pipefail
test ! -e .release.pending
umask 077
ACTIVE_SHA="$(sed -n 's/^IMAGE_TAG=//p' .release.env)"
DC=(docker compose --env-file .env.prod --env-file .release.env -f "releases/$ACTIVE_SHA/compose.prod.yaml")
"${DC[@]}" stop retorna-frontend retorna-backend
SNAP="$(date -u +%Y%m%dT%H%M%SZ)"
install -d -m 0700 "backups/$SNAP"
(
  cd /opt/vps-infra
  docker compose exec -T postgres sh -ec \
    'pg_dump -U "${POSTGRES_USER:-postgres}" --dbname=retorna --format=custom --no-owner --no-acl'
) > "backups/$SNAP/retorna.dump"
printf '%s\n' "$ACTIVE_SHA" > "backups/$SNAP/IMAGE_TAG"
(cd "backups/$SNAP" && sha256sum retorna.dump IMAGE_TAG > SHA256SUMS)
printf 'Snapshot %s da release %s\n' "$SNAP" "$ACTIVE_SHA"
```

Na estação, prepare dois remotes `retorna-origem` e `retorna-backup` com `type = s3`, `provider = Cloudflare`, `region = auto`, `acl = private`, `no_check_bucket = true` e seus respectivos `endpoint`, `access_key_id` e `secret_access_key`. Edite o arquivo abaixo. Use uma credencial apenas de leitura para a origem e outra com permissão de objetos no bucket privado de backup já autorizado. Defina retenção do destino com o operador e use um caminho novo por snapshot.

```bash
umask 077
install -d -m 0700 "$HOME/.config/retorna-backup"
"${EDITOR:-vi}" "$HOME/.config/retorna-backup/rclone.conf"
chmod 0600 "$HOME/.config/retorna-backup/rclone.conf"
read -rp 'Snapshot UTC informado pela VPS: ' SNAP
[[ "$SNAP" =~ ^[0-9]{8}T[0-9]{6}Z$ ]] || exit 1
read -rp 'Bucket privado de evidências: ' SOURCE_BUCKET
read -rp 'Bucket privado autorizado de backup: ' BACKUP_BUCKET
SNAP_DIR="$HOME/.config/retorna-backup/$SNAP"
install -d -m 0700 "$SNAP_DIR"
for file in retorna.dump IMAGE_TAG SHA256SUMS; do
  scp "${SSH_OPTIONS[@]}" -P "$PROD_SSH_PORT" \
    "$SSH_REF:/opt/apps/retorna/backups/$SNAP/$file" "$SNAP_DIR/"
done
(cd "$SNAP_DIR" && sha256sum -c SHA256SUMS)
rc() {
  docker run --rm --user "$(id -u):$(id -g)" \
    -v "$HOME/.config/retorna-backup:/config/rclone:ro" rclone/rclone:1.73.3 --config /config/rclone/rclone.conf "$@"
}
BACKUP="retorna-backup:$BACKUP_BUCKET/retorna/$SNAP"
rc copy "retorna-origem:$SOURCE_BUCKET" "$BACKUP/objects" --immutable
rc check "retorna-origem:$SOURCE_BUCKET" "$BACKUP/objects" --download
rc copy "/config/rclone/$SNAP" "$BACKUP/database" --immutable
rc check "/config/rclone/$SNAP" "$BACKUP/database" --download
```

Depois de conferir as cópias, volte ao shell com lock da VPS e execute `"${DC[@]}" up -d --no-build --pull never --wait --wait-timeout 120`. Execute `exit` para liberar o lock e rode `bash scripts/public-health.sh "https://$APP_HOST"` na estação. Se a cópia falhar, preserve o material parcial, volte a disponibilizar a aplicação e refaça o snapshot completo em outra janela. Escolha frequência, retenção e responsável para repetir e registrar este teste. [rclone em Docker](https://rclone.org/install/#docker-installation)

### Ensaio de recuperação

**Onde** — estação com Docker, sem redes da VPS. Use o dump recuperado do destino de backup e confira os bytes. Escolha uma imagem PostgreSQL aprovada no mesmo major da produção, com tag fixa ou digest. O banco isolado usa apenas socket interno para o ensaio.

```bash
read -rp 'Imagem PostgreSQL do mesmo major, com tag fixa ou digest: ' RESTORE_PG_IMAGE
install -d -m 0700 "$SNAP_DIR/recovered"
docker run --rm --user "$(id -u):$(id -g)" \
  -v "$HOME/.config/retorna-backup:/config/rclone:ro" -v "$SNAP_DIR/recovered:/restore" \
  rclone/rclone:1.73.3 --config /config/rclone/rclone.conf copy "$BACKUP/database" /restore
(cd "$SNAP_DIR/recovered" && sha256sum -c SHA256SUMS)
RESTORE_ID="$(docker run -d --network none -e POSTGRES_HOST_AUTH_METHOD=trust "$RESTORE_PG_IMAGE")"
for attempt in $(seq 1 30); do
  if docker exec "$RESTORE_ID" pg_isready -h 127.0.0.1 -U postgres; then break; fi
  sleep 1
done
docker exec "$RESTORE_ID" createdb -U postgres retorna_restore
docker exec -i "$RESTORE_ID" pg_restore -U postgres -d retorna_restore \
  --exit-on-error --no-owner --no-acl < "$SNAP_DIR/recovered/retorna.dump"
docker exec "$RESTORE_ID" psql -XAt -U postgres -d retorna_restore \
  -c 'SELECT version_num FROM alembic_version' \
  -c 'SELECT count(*) FROM work_orders' \
  -c 'SELECT count(*) FROM attachments'
docker rm -f -v "$RESTORE_ID"
```

Para ensaiar a recuperação de objetos, autorize um terceiro remote `retorna-recuperacao` no mesmo arquivo com credencial de objetos restrita a um bucket privado de ensaio. Use um bucket vazio.

```bash
read -rp 'Bucket privado e vazio de recuperação: ' RESTORE_BUCKET
rc copy "$BACKUP/objects" "retorna-recuperacao:$RESTORE_BUCKET" --immutable
rc check "$BACKUP/objects" "retorna-recuperacao:$RESTORE_BUCKET" --download
```

**Verifique** — revisão e contagens recuperadas correspondem ao snapshot e a comparação R2 confirma a integridade. Guarde data e resultado do ensaio junto à política de backup. [Restauração de arquivo PostgreSQL](https://www.postgresql.org/docs/17/app-pgrestore.html)

## 15. Fazer rollback

**Onde** — VPS, conta de deploy. Confira o SHA ativo e a operação pendente. Se a correção for operacional, corrija a causa e envie o mesmo SHA novamente pela estação. Em caso de interrupção de um rollback, repita o comando.

```bash
cd /opt/apps/retorna
if test -f .release.env; then
  grep -E '^(IMAGE_TAG|PREVIOUS_IMAGE_TAG)=[0-9a-f]*$' .release.env
fi
if test -f .release.pending; then cat .release.pending; fi
ACTIVE_SHA="$(sed -n 's/^IMAGE_TAG=//p' .release.env)"
bash "releases/$ACTIVE_SHA/scripts/deploy.sh" rollback
```

O rollback normal usa a release anterior registrada e seu próprio Compose. Durante uma implantação pendente, volta à release até então ativa. A revisão do banco deve corresponder ao head esperado pela imagem escolhida. A rotina baixa as imagens, confere a revisão, reconcilia os containers e registra o rollback depois dos testes internos. Repita os checks HTTPS e os testes de login, OS e evidências da etapa 13.

Se a primeira instalação falhar antes de haver release ativa, corrija a causa e reenvie o SHA pendente. Para parar somente os serviços do Retorna durante o diagnóstico, execute na VPS a partir de `/opt/apps/retorna`:

```bash
read -r OPERATION PENDING_SHA < .release.pending
[[ "$OPERATION" == deploy && "$PENDING_SHA" =~ ^[0-9a-f]{40}$ ]] || exit 1
IMAGE_TAG="$PENDING_SHA" docker compose --env-file .env.prod \
  -f "releases/$PENDING_SHA/compose.prod.yaml" stop retorna-frontend retorna-backend
```

### Revisão incompatível

Mantenha a aplicação em manutenção e coordene a recuperação com o DBA. Recupere o backup dedicado anterior à migração e o conjunto correspondente de objetos, conforme a etapa 14. Guarde um dump do estado atual e cópia dos objetos atuais antes de alterar destinos. Reconcilie os dados posteriores ao snapshot antes de liberar a aplicação. Se não houver snapshot pareado ou se a revisão do dump não corresponder à release escolhida, preserve o estado atual e avalie corrigir com uma nova migração.

Depois do ensaio, restaure em um banco dedicado e vazio. Na janela aprovada, pause deploys e pare os dois containers do Retorna com o Compose que estiver em execução. Use `stop retorna-frontend retorna-backend` como na etapa 14 ou o comando acima para uma release pendente. O DBA pode trocar os nomes dos bancos preservando o banco substituído.

```bash
cd /opt/vps-infra
read -rp 'Nome livre para o banco de recuperação: ' RECOVERY_DB
read -rp 'Caminho absoluto do dump dedicado validado: ' RECOVERY_DUMP
[[ "$RECOVERY_DB" =~ ^retorna_recuperacao_[a-z0-9_]{1,38}$ ]] || exit 1
docker compose exec -T postgres sh -ec \
  'createdb -U "${POSTGRES_USER:-postgres}" --owner retorna "$1"' sh "$RECOVERY_DB"
docker compose exec -T postgres sh -ec \
  'pg_restore -U "${POSTGRES_USER:-postgres}" --role=retorna --exit-on-error --no-owner --no-acl -d "$1"' \
  sh "$RECOVERY_DB" < "$RECOVERY_DUMP"
docker compose exec -T postgres sh -ec \
  'psql -XAt -v ON_ERROR_STOP=1 -U "${POSTGRES_USER:-postgres}" -d "$1" -c "SELECT version_num FROM alembic_version"' \
  sh "$RECOVERY_DB"
```

Confirme a revisão, prepare o bucket privado restaurado e as novas credenciais exclusivas. No `psql` administrativo da etapa 4, depois de confirmar que os usuários foram desconectados, execute a troca abaixo. Substitua os marcadores por identificadores livres com prefixos `retorna_recuperacao_` e `retorna_preservado_`, respectivamente. Se houver erro, use `ROLLBACK;` nessa transação e investigue com o DBA.

```sql
BEGIN;
REVOKE ALL ON DATABASE NOME_BANCO_RECUPERADO FROM PUBLIC;
ALTER DATABASE retorna RENAME TO NOME_BANCO_PRESERVADO;
ALTER DATABASE NOME_BANCO_RECUPERADO RENAME TO retorna;
COMMIT;
```

Aponte `.env.prod` para o bucket restaurado, mantenha o nome `retorna` na DSN e confira o modo `600`. Execute o rollback do início desta etapa. Ele verificará a revisão antes de subir a release e não executa downgrade Alembic. Mantenha o deploy automatizado suspenso até concluir a recuperação. Valide HTTPS, login, OS e leitura de evidências recuperadas antes de reabrir tráfego. Retenha banco, bucket e registros da janela pelo período aprovado.

## Checklist antes da apresentação

- [ ] SHA ativo registrado e landing, login, OS, portal e evidências verificados por HTTPS em desktop e celular.
- [ ] Seed fictício pronto, senhas individuais acessíveis ao apresentador e links de ensaio revogados.
- [ ] Alertas, dump recuperável e evidências com cópia independente conferidos.
- [ ] Na estação, executar `make demo-build` com rede e testar `make demo-up` sem rede. Conferir landing em `http://localhost:3001`, login e fluxo central com arquivos locais. Para reiniciar o ensaio, usar `make reset-demo` conforme o [roteiro de apresentação](DEMO.md#roteiro-de-apresentação-em-34-minutos).
