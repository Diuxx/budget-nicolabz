#!/usr/bin/env bash
set -uo pipefail

# Vérifie un site déployé, sans rien modifier.
# Usage : bash ops/check.sh [https://pecule.nicolabz.dev]
SITE="${1:-https://pecule.nicolabz.dev}"
IDENTITY="https://auth.nicolabz.dev"
PROJECT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
FAILURES=0

check() {
  if [ "$2" = "$3" ]; then
    echo "OK     $1"
  else
    echo "ÉCHEC  $1"
    echo "       attendu : $3"
    echo "       obtenu  : ${2:-rien}"
    FAILURES=$((FAILURES + 1))
  fi
}
status() { curl -s -m 15 -o /dev/null -w '%{http_code}' "$1"; }
header() {
  local url="$1" name="$2"
  shift 2
  curl -s -m 15 -o /dev/null -D - "$@" "$url" | tr -d '\r' |
    awk -v name="$name" 'tolower($0) ~ "^" tolower(name) ":" { sub(/^[^:]*: */, ""); print }'
}

check "page d'accueil" "$(status "$SITE/")" 200
check "fichier absent" "$(status "$SITE/absent.js")" 404
check "manifeste" "$(status "$SITE/manifest.json")" 200
check "service worker" "$(status "$SITE/sw.js")" 200

# Les en-têtes attendus sont ceux de ops/nginx/headers.conf.
while IFS='|' read -r name expected; do
  check "$name" "$(header "$SITE/" "$name")" "$expected"
done < <(sed -nE 's/^add_header ([A-Za-z-]+) "(.*)" always;$/\1|\2/p' "$PROJECT_DIR/ops/nginx/headers.conf")

if [[ "$SITE" == https://* ]]; then
  check "HTTP redirigé" "$(header "http://${SITE#https://}/" location)" "$SITE/"
  check "Pécule déclaré dans Nicolabz Identity" \
    "$(header "$IDENTITY/api/session" access-control-allow-origin -H "Origin: $SITE")" "$SITE"
fi

[ "$FAILURES" = "0" ] || { echo "$FAILURES vérification(s) en échec." >&2; exit 1; }
