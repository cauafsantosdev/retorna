#!/bin/sh
set -eu
cd "$(dirname "$0")/.."

fail() {
    printf '%s\n' "$1" >&2
    exit 1
}

[ "${APP_ENV:-development}" = development ] ||
    fail "A pilha de demonstração só pode ser operada em desenvolvimento."

endpoint=${DOCKER_HOST:-$(docker context inspect --format '{{.Endpoints.docker.Host}}')}
case "$endpoint" in
    unix:///*) ;;
    *) fail "A pilha de demonstração exige um socket Docker local." ;;
esac
unset DOCKER_HOST DOCKER_CONTEXT COMPOSE_PROFILES

project=retorna-demo-local

local_docker() {
    docker --host "$endpoint" "$@"
}

compose() {
    local_docker compose --env-file /dev/null -p "$project" -f compose.yaml -f compose.demo.yaml "$@"
}

verify_project() {
    marked=$(local_docker ps -aq \
        --filter "label=com.docker.compose.project=$project" \
        --filter "label=dev.retorna.demo.local=true")
    all=$(local_docker ps -aq --filter "label=com.docker.compose.project=$project")
    [ "$all" = "$marked" ] ||
        fail "O nome do projeto local já está em uso por containers fora da demonstração."
}

start() {
    compose up --no-build --pull never --detach --wait frontend
    compose exec -T backend alembic upgrade head
    compose exec backend python -m app.auth.seed
    compose exec -T frontend node --input-type=module < scripts/health.mjs
    printf '%s\n' "Demonstração disponível em http://localhost:3001."
}

case "${1:-}" in
    build)
        verify_project
        compose pull db
        compose build backend frontend
        ;;
    up)
        verify_project
        start
        ;;
    reset)
        [ -t 0 ] && [ -t 1 ] || fail "Execute o reset com um terminal interativo."
        verify_project
        compose config --images | while IFS= read -r demo_image; do
            local_docker image inspect "$demo_image" >/dev/null 2>&1 ||
                fail "Prepare as imagens locais com make demo-build antes de apagar a pilha."
        done
        printf '%s' "O reset apagará somente os dados da pilha descartável. Digite $project: "
        IFS= read -r confirmation
        [ "$confirmation" = "$project" ] || fail "Reset cancelado."
        verify_project
        compose down
        start
        ;;
    *) fail "Use make demo-build, make demo-up ou make reset-demo." ;;
esac
