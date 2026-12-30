#!/usr/bin/env bash
set -euo pipefail

# Usage : bash ops/deploy.sh [--angular] [--nginx] [--ssl] [--domain=exemple.fr] [--email=moi@exemple.fr]
#         bash ops/deploy.sh --rollback
#   Premier déploiement : bash ops/deploy.sh --ssl --email=moi@exemple.fr
#   Mises à jour :        bash ops/deploy.sh
#   Aperçu Angular :      bash ops/deploy.sh --angular
#   En-têtes modifiés : bash ops/deploy.sh --nginx
PROJECT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)"
APP_NAME="pecule"
DOMAIN="${DOMAIN:-pecule.nicolabz.dev}"
CERTBOT_EMAIL="${CERTBOT_EMAIL:-}"
OUTPUT_DIR="$PROJECT_DIR/dist"
SITE_ROOT="/var/www/$APP_NAME"
NGINX_AVAILABLE="/etc/nginx/sites-available/$APP_NAME"
NGINX_ENABLED="/etc/nginx/sites-enabled/$APP_NAME"
NGINX_HEADERS="/etc/nginx/snippets/$APP_NAME-headers.conf"
KEPT_RELEASES=5

ANGULAR=0
CONFIGURE_NGINX=0
REQUEST_SSL=0
ROLLBACK=0
NEXT_LINK="$SITE_ROOT/current.next.$$"

fail() {
  echo "$1" >&2
  exit 1
}

for arg in "$@"; do
  case "$arg" in
    --angular) ANGULAR=1 ;;
    --nginx) CONFIGURE_NGINX=1 ;;
    --ssl) REQUEST_SSL=1; CONFIGURE_NGINX=1 ;;
    --rollback) ROLLBACK=1 ;;
    --release) ;; # Chaque déploiement crée déjà une version : gardé pour les anciennes commandes.
    --domain=*) DOMAIN="${arg#--domain=}" ;;
    --email=*) CERTBOT_EMAIL="${arg#--email=}" ;;
    *) fail "Option inconnue : $arg (voir l'usage en tête de ops/deploy.sh)" ;;
  esac
done
[[ "$DOMAIN" =~ ^[A-Za-z0-9.-]+$ ]] || fail "Domaine invalide : $DOMAIN"

# Le dossier du site appartient à l'utilisateur de déploiement : sudo ne sert que dans le cas contraire.
site() {
  if [ -w "$SITE_ROOT" ]; then "$@"; else sudo "$@"; fi
}

cleanup() {
  [ ! -L "$NEXT_LINK" ] || site rm -f -- "$NEXT_LINK"
}
trap cleanup EXIT

# Remplace le lien en une opération : le site ne sert jamais une version incomplète.
activate() {
  site ln -s "$1" "$NEXT_LINK"
  site mv -Tf "$NEXT_LINK" "$SITE_ROOT/current"
}

list_releases() {
  site find "$SITE_ROOT/releases" -mindepth 1 -maxdepth 1 -type d | sort
}

rollback() {
  local current previous
  current="$(site readlink -f -- "$SITE_ROOT/current")" || fail "Aucune version déployée."
  previous="$(list_releases | awk -v current="$current" '$0 < current' | tail -n 1)"
  [ -n "$previous" ] || fail "Aucune version plus ancienne que $current."
  activate "$previous"
  echo "Version rétablie : $previous"
}

build() {
  command -v npm >/dev/null || fail "npm est requis."
  node -e 'process.exit(Number(process.versions.node.split(".")[0]) >= 20 ? 0 : 1)' ||
    fail "Node.js 20 ou plus récent est requis (ici : $(node --version))."
  cd "$PROJECT_DIR"
  echo "Installation des dépendances..."
  npm ci --ignore-scripts
  echo "Tests et build..."
  npm test
  if [ "$ANGULAR" = "1" ]; then
    npm --prefix frontend ci --ignore-scripts
    npm --prefix frontend test
    npm --prefix frontend run build
    OUTPUT_DIR="$PROJECT_DIR/frontend/dist/browser"
  else
    npm run build
  fi
  [ -f "$OUTPUT_DIR/index.html" ] || fail "$OUTPUT_DIR/index.html est introuvable après le build."
}

publish() {
  local release current
  if [ ! -d "$SITE_ROOT" ]; then
    echo "Création de $SITE_ROOT (sudo requis une seule fois)..."
    sudo install -d -m 755 -o "$(id -un)" -g "$(id -gn)" "$SITE_ROOT"
  fi
  release="$SITE_ROOT/releases/$(date -u +%Y%m%dT%H%M%SZ)-$$"
  site install -d -m 755 "$release"
  site cp -r "$OUTPUT_DIR/." "$release/"
  site chmod -R u=rwX,go=rX "$release"
  activate "$release"
  echo "Version déployée : $release"

  current="$(site readlink -f -- "$SITE_ROOT/current")"
  # Au premier déploiement, grep ne garde aucune ligne et renvoie une erreur.
  list_releases | { grep -vxF "$current" || true; } | head -n "-$((KEPT_RELEASES - 1))" | while read -r old; do
    site rm -rf -- "$old"
  done
}

configure_nginx() {
  # nginx est dans /usr/sbin, absent du PATH d'un utilisateur normal.
  sudo sh -c 'command -v nginx' >/dev/null || fail "nginx est requis."
  local backup
  backup="$(mktemp -d)"
  sudo cp -a "$NGINX_AVAILABLE" "$backup/site" 2>/dev/null || true
  sudo cp -a "$NGINX_HEADERS" "$backup/headers" 2>/dev/null || true

  sudo install -d -m 755 "$(dirname "$NGINX_HEADERS")"
  sudo install -m 644 "$PROJECT_DIR/ops/nginx/headers.conf" "$NGINX_HEADERS"
  if sudo grep -qs "ssl_certificate" "$NGINX_AVAILABLE"; then
    # Réécrire ce fichier supprimerait le HTTPS ajouté par Certbot. Les en-têtes sont à part.
    echo "Configuration HTTPS conservée : $NGINX_AVAILABLE"
  else
    # Seule la version Angular a une adresse par écran.
    local routes='/# angular:start/,/# angular:end/d'
    [ "$ANGULAR" != "1" ] || routes='/# angular:/d'
    sed -e "$routes" -e "s|__DOMAIN__|$DOMAIN|" -e "s|__ROOT__|$SITE_ROOT|" -e "s|__HEADERS__|$NGINX_HEADERS|" \
      "$PROJECT_DIR/ops/nginx/site.conf" | sudo tee "$NGINX_AVAILABLE" >/dev/null
    sudo chmod 644 "$NGINX_AVAILABLE"
  fi
  if [ ! -e "$NGINX_ENABLED" ] && [ ! -L "$NGINX_ENABLED" ]; then
    sudo ln -s "$NGINX_AVAILABLE" "$NGINX_ENABLED"
  elif [ "$(sudo readlink -f "$NGINX_ENABLED")" != "$NGINX_AVAILABLE" ]; then
    fail "$NGINX_ENABLED existe déjà et ne pointe pas vers $NGINX_AVAILABLE."
  fi

  if ! sudo nginx -t; then
    # Une configuration invalide empêcherait aussi les autres sites de redémarrer.
    restore "$backup/site" "$NGINX_AVAILABLE"
    restore "$backup/headers" "$NGINX_HEADERS"
    [ -e "$backup/site" ] || sudo rm -f -- "$NGINX_ENABLED"
    fail "Configuration Nginx refusée : la précédente est rétablie."
  fi
  sudo rm -rf -- "$backup"
  sudo systemctl reload nginx
}

restore() {
  if [ -e "$1" ]; then sudo cp -a "$1" "$2"; else sudo rm -f -- "$2"; fi
}

request_certificate() {
  sudo sh -c 'command -v certbot' >/dev/null ||
    fail "certbot est requis (sudo apt install certbot python3-certbot-nginx)."
  local options=(--nginx -d "$DOMAIN" --redirect --keep-until-expiring)
  [ -z "$CERTBOT_EMAIL" ] || options+=(--non-interactive --agree-tos -m "$CERTBOT_EMAIL")
  sudo certbot "${options[@]}"
}

if [ "$ROLLBACK" = "1" ]; then
  rollback
  exit
fi
build
publish
[ "$CONFIGURE_NGINX" != "1" ] || configure_nginx
[ "$REQUEST_SSL" != "1" ] || request_certificate
echo "Vérification : bash ops/check.sh https://$DOMAIN"
