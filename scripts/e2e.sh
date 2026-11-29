#!/bin/sh
set -eu

project=retorna-e2e-$$
compose() {
    docker compose -p "$project" -f compose.yaml -f compose.e2e.yaml "$@"
}
trap 'compose --profile checks down' EXIT

compose up --build --detach --wait frontend
compose exec -T backend alembic upgrade head
password=$(compose exec -T backend python -c 'import secrets; print(secrets.token_urlsafe(32))')
printf '%s\n' "$password" | compose exec -T backend python -m app.auth.seed --password-stdin
printf '%s\n' "$password" | compose run --rm --no-deps --build -T browser sh -ec '
    IFS= read -r E2E_PASSWORD
    export E2E_PASSWORD
    exec node_modules/.bin/playwright test
'
