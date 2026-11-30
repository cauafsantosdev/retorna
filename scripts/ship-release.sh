#!/usr/bin/env bash
set -euo pipefail

fail() { printf '%s\n' "$*" >&2; exit 1; }

sha="${1:-}"
[[ "$sha" =~ ^[0-9a-f]{40}$ ]] || fail "Informe o SHA completo da publicação."
[[ "${PROD_SSH_HOST:-}" =~ ^[a-zA-Z0-9][a-zA-Z0-9.-]*$ ]] || fail "Confira PROD_SSH_HOST."
if ! [[ "${PROD_SSH_PORT:-}" =~ ^[1-9][0-9]{0,4}$ ]] || (( PROD_SSH_PORT > 65535 )); then
    fail "Confira PROD_SSH_PORT."
fi
[[ "${PROD_SSH_USER:-}" =~ ^[a-z_][a-z0-9_-]*$ ]] || fail "Confira PROD_SSH_USER."
[[ -s "${PROD_SSH_KEY_FILE:-}" && -s "${PROD_SSH_KNOWN_HOSTS_FILE:-}" ]] ||
    fail "Confira os arquivos protegidos de chave SSH e known_hosts."

git archive --format=tar.gz "$sha" compose.prod.yaml Makefile scripts/deploy.sh |
    ssh -i "$PROD_SSH_KEY_FILE" -p "$PROD_SSH_PORT" \
        -o StrictHostKeyChecking=yes -o "UserKnownHostsFile=$PROD_SSH_KNOWN_HOSTS_FILE" \
        -o IdentitiesOnly=yes -o BatchMode=yes -o ConnectTimeout=10 \
        "$PROD_SSH_USER@$PROD_SSH_HOST" "bash -c '
            set -euo pipefail
            umask 077
            cd /opt/apps/retorna
            incoming=\$(mktemp -d .incoming.XXXXXXXX)
            cleanup() { rm -rf -- \"\$incoming\"; }
            trap cleanup EXIT
            tar -xz -C \"\$incoming\"
            bash \"\$incoming/scripts/deploy.sh\" deploy \"\$1\"
        ' release '$sha'"
