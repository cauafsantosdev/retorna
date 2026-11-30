#!/usr/bin/env bash
set -euo pipefail

origin="${1:-}"
[[ "$origin" =~ ^https://[a-zA-Z0-9][a-zA-Z0-9.-]*$ ]] ||
    { printf '%s\n' 'Informe a origem HTTPS do Retorna, sem caminho.' >&2; exit 1; }

for path in /health /api/v1/health/live /api/v1/health/ready; do
    response="$(curl --fail --silent --show-error --retry 5 --retry-delay 3 \
        --retry-connrefused --max-time 10 "$origin$path")"
    [[ "$response" == '{"status":"ok"}' ]] ||
        { printf 'Resposta inesperada em %s\n' "$path" >&2; exit 1; }
    printf '%s OK via HTTPS\n' "$path"
done
