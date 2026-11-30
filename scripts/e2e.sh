#!/bin/sh
set -eu

project=retorna-e2e-$$
compose() {
    docker compose -p "$project" -f compose.yaml -f compose.e2e.yaml "$@"
}
cleanup() {
    if [ -n "${E2E_SCREENSHOTS:-}" ]; then
        screen_id=$(docker ps -aq --filter "name=^/$project-screens$" \
            --filter "label=com.docker.compose.project=$project") || :
        if [ -n "$screen_id" ]; then
            docker rm -f "$screen_id" >/dev/null 2>&1 || :
        fi
    fi
    compose --profile checks down
}
trap cleanup EXIT

compose up --build --detach --wait frontend
compose exec -T backend alembic upgrade head
password=$(compose exec -T backend python -c 'import secrets; print(secrets.token_urlsafe(32))')
printf '%s\n' "$password" | compose exec -T backend python -m app.auth.seed --password-stdin

showcase=$(compose exec -T backend python - <<'PY'
from urllib.parse import urlsplit
from uuid import uuid5
from sqlalchemy.orm import Session
from app.auth.seed import DEMO_COMPANY_ID
from app.db import get_engine
from app.orders.models import WorkOrder
from app.portal.service import issue_link

with Session(get_engine()) as db:
    order = db.get(WorkOrder, uuid5(DEMO_COMPANY_ID, "order:showcase"))
    print(urlsplit(issue_link(db, order, rotate=False).url).path)
PY
)

run_browser() {
    printf '%s\n%s\n' "$password" "$showcase" | compose run --no-deps --build -T "$@"
}

browser_command='
    if [ "${E2E_CAPTURE:-}" = "1" ]; then
        mkdir -p /tmp/retorna-screens
    fi
    IFS= read -r E2E_PASSWORD
    IFS= read -r E2E_SHOWCASE_PATH
    export E2E_PASSWORD E2E_SHOWCASE_PATH
    exec node_modules/.bin/playwright test "$@"
'

if [ -n "${E2E_SCREENSHOTS:-}" ]; then
    mkdir -p "$E2E_SCREENSHOTS"
    status=0
    run_browser --name "$project-screens" -e E2E_CAPTURE=1 browser sh -ec "$browser_command" sh "$@" ||
        status=$?
    docker cp "$project-screens:/tmp/retorna-screens/." "$E2E_SCREENSHOTS"
    exit "$status"
fi
run_browser --rm browser sh -ec "$browser_command" sh "$@"
