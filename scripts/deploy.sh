#!/usr/bin/env bash
set -euo pipefail
umask 077

fail() { printf '%s\n' "$*" >&2; exit 1; }
is_sha() { [[ "$1" =~ ^[0-9a-f]{40}$ ]]; }

app="$PWD"
bundle="$(cd "$(dirname "$0")/.." && pwd)"
command="${1:-}"
sha="${2:-}"
release=.release.env
pending=.release.pending
staging=

cleanup() {
    if [[ -n "$staging" ]]; then
        rm -rf -- "$staging"
    fi
}
trap cleanup EXIT

[[ -f .env.prod && ! -L .env.prod && -O .env.prod && "$(stat -c %a .env.prod)" == 600 ]] ||
    fail "Execute no diretório da aplicação com .env.prod próprio e modo 0600."

# O Compose só recebe os valores do arquivo privado e o SHA selecionado.
local_docker() {
    env -i PATH="$PATH" HOME="$HOME" docker --context default "$@"
}

compose_release() {
    local tag="$1"
    shift
    # IMAGE_TAG explícito tem precedência sobre qualquer entrada no dotenv.
    env -i PATH="$PATH" HOME="$HOME" IMAGE_TAG="$tag" docker --context default compose \
        --project-directory "$app" --env-file "$app/.env.prod" \
        -f "$app/releases/$tag/compose.prod.yaml" "$@"
}

run_backend() {
    local tag="$1"
    shift
    compose_release "$tag" run -T --rm --no-deps --pull never retorna-backend "$@"
}

health() {
    compose_release "$1" exec -T retorna-frontend node - <<'JS'
(async () => {
  for (const path of ["/health", "/api/v1/health/live", "/api/v1/health/ready"]) {
    const response = await fetch("http://127.0.0.1:3000" + path, {
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok || (await response.json()).status !== "ok") process.exit(1);
    console.log(path + " OK");
  }
})().catch(() => process.exit(1));
JS
}

save_bundle() {
    local destination="releases/$sha"
    if [[ -d "$destination" ]]; then
        for file in compose.prod.yaml Makefile scripts/deploy.sh; do
            cmp -s "$bundle/$file" "$destination/$file" ||
                fail "O pacote existente para este SHA tem conteúdo diferente."
        done
        return
    fi
    mkdir -p releases
    staging="$(mktemp -d releases/.incoming.XXXXXXXX)"
    install -D -m 600 "$bundle/compose.prod.yaml" "$staging/compose.prod.yaml"
    install -D -m 600 "$bundle/Makefile" "$staging/Makefile"
    install -D -m 600 "$bundle/scripts/deploy.sh" "$staging/scripts/deploy.sh"
    mv -T -- "$staging" "$destination"
    staging=
}

backup_database() {
    local postgres probe dump
    postgres="$(local_docker ps --filter label=com.docker.compose.project=vps-infra \
        --filter label=com.docker.compose.service=postgres --format '{{.ID}}')"
    [[ "$postgres" =~ ^[0-9a-f]+$ ]] ||
        fail "Confirme o único PostgreSQL do projeto vps-infra antes de prosseguir."
    probe="SELECT current_database(), extract(epoch from pg_postmaster_start_time())"
    local runtime_identity shared_identity
    runtime_identity="$(run_backend "$sha" python -c '
import sys
from app.db import get_engine

with get_engine().connect() as connection:
    database, started = connection.exec_driver_sql(sys.argv[1]).one()
    if database != "retorna" or connection.exec_driver_sql("SELECT current_user").scalar_one() != "retorna":
        raise SystemExit("Use o banco e a role exclusivos retorna.")
    print(f"{database}|{started}")
' "$probe")"
    # shellcheck disable=SC2016  # Valores expandidos no container PostgreSQL.
    shared_identity="$(local_docker exec "$postgres" sh -ec \
        'psql -XAt -v ON_ERROR_STOP=1 -U "${POSTGRES_USER:-postgres}" -d retorna -c "$1"' sh "$probe")"
    [[ "$runtime_identity" == "$shared_identity" ]] ||
        fail "A DSN e o PostgreSQL compartilhado apontam para instâncias diferentes."

    mkdir -p backups
    staging="$(mktemp -d "backups/$(date -u +%Y%m%dT%H%M%SZ)-${sha:0:12}.XXXXXXXX")"
    dump="$staging/retorna.dump"
    # shellcheck disable=SC2016  # Usuário expandido no container PostgreSQL.
    local_docker exec "$postgres" sh -ec \
        'pg_dump -U "${POSTGRES_USER:-postgres}" --dbname=retorna --format=custom --no-owner --no-acl' > "$dump"
    local_docker exec -i "$postgres" pg_restore --list < "$dump" > /dev/null
    (cd "$staging" && sha256sum retorna.dump > SHA256SUMS)
    printf 'Backup PostgreSQL verificado em %s\n' "$staging"
    staging=
}

apply_release() {
    compose_release "$1" up -d --no-build --pull never --remove-orphans --wait --wait-timeout 120
    health "$1"
}

record_release() {
    staging="$(mktemp .release.env.XXXXXXXX)"
    printf 'IMAGE_TAG=%s\nPREVIOUS_IMAGE_TAG=%s\n' "$1" "$2" > "$staging"
    mv -f -- "$staging" "$release"
    staging=
    rm -f -- "$pending"
    compose_release "$1" ps
}

record_pending() {
    staging="$(mktemp .release.pending.XXXXXXXX)"
    printf '%s %s\n' "$1" "$2" > "$staging"
    mv -f -- "$staging" "$pending"
    staging=
}

exec 9>.release.lock
flock -n 9 || fail "Já existe uma operação de implantação em andamento."

current=
previous=
if [[ -f "$release" ]]; then
    {
        IFS= read -r current
        IFS= read -r previous
    } < "$release"
    current="${current#IMAGE_TAG=}"
    previous="${previous#PREVIOUS_IMAGE_TAG=}"
    if ! is_sha "$current" || { [[ -n "$previous" ]] && ! is_sha "$previous"; }; then
        fail "Registro da implantação inválido."
    fi
fi
pending_command=
pending_sha=
if [[ -f "$pending" ]]; then
    read -r pending_command pending_sha < "$pending"
    is_sha "$pending_sha" && [[ "$pending_command" == deploy || "$pending_command" == rollback ]] ||
        fail "Registro de operação pendente inválido."
fi

case "$command" in
    deploy)
        is_sha "$sha" || fail "Informe o SHA completo da publicação."
        if [[ -n "$pending_command" ]]; then
            [[ "$pending_command" == deploy && "$pending_sha" == "$sha" ]] ||
                fail "Há uma implantação pendente. Retome o mesmo SHA ou execute o rollback."
        elif [[ "$current" == "$sha" ]]; then
            health "$sha"
            exit
        fi
        save_bundle
        compose_release "$sha" config --quiet
        compose_release "$sha" pull
        backup_database
        record_pending deploy "$sha"
        run_backend "$sha" alembic upgrade head
        apply_release "$sha"
        if [[ "$current" == "$sha" ]]; then
            record_release "$sha" "$previous"
        else
            record_release "$sha" "$current"
        fi
        ;;
    rollback)
        target="$previous"
        if [[ "$pending_command" == deploy ]]; then
            target="$current"
        elif [[ "$pending_command" == rollback ]]; then
            target="$pending_sha"
        fi
        is_sha "$target" || fail "Não há uma publicação anterior para restaurar."
        compose_release "$target" config --quiet
        compose_release "$target" pull
        run_backend "$target" alembic current --check-heads ||
            fail "A imagem anterior requer outra revisão. Siga o procedimento de recuperação do banco."
        record_pending rollback "$target"
        apply_release "$target"
        if [[ "$target" == "$current" ]]; then
            record_release "$target" "$previous"
        else
            record_release "$target" "$current"
        fi
        ;;
    health)
        [[ ! -f "$pending" ]] || fail "Há uma implantação pendente. Confira o estado antes de continuar."
        is_sha "$current" || fail "Não há uma publicação ativa."
        health "$current"
        ;;
    *) fail "Use deploy SHA, rollback ou health." ;;
esac
