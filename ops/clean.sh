#!/usr/bin/env bash
set -euo pipefail

# Retire du serveur ce que ops/deploy.sh a installé pour Pécule, et rien d'autre : la configuration Nginx,
# les en-têtes, le certificat et les versions publiées. Les budgets restent sur les appareils et dans Drive.
#
# Usage : bash ops/clean.sh --dry-run   Montre ce qui serait supprimé, sans rien changer.
#         bash ops/clean.sh             Demande une confirmation, puis supprime.
#   Changer de domaine : bash ops/clean.sh
#                        bash ops/deploy.sh --ssl --domain=nouveau.exemple.fr --email=moi@exemple.fr
APP_NAME="pecule"
SITE_ROOT="/var/www/$APP_NAME"
NGINX_AVAILABLE="/etc/nginx/sites-available/$APP_NAME"
NGINX_ENABLED="/etc/nginx/sites-enabled/$APP_NAME"
NGINX_HEADERS="/etc/nginx/snippets/$APP_NAME-headers.conf"
NGINX_FILES=("$NGINX_ENABLED" "$NGINX_AVAILABLE" "$NGINX_HEADERS")
CERTIFICATES="/etc/letsencrypt/live"

DRY_RUN=0
DOMAIN=""
CERTIFICATE=""
KEPT_REASON=""

fail() {
  echo "$1" >&2
  exit 1
}

for arg in "$@"; do
  case "$arg" in
    --dry-run) DRY_RUN=1 ;;
    *) fail "Option inconnue : $arg (voir l'usage en tête de ops/clean.sh)" ;;
  esac
done

exists() {
  sudo test -e "$1" || sudo test -L "$1"
}

# Refuse tout ce que ops/deploy.sh n'a pas pu créer sous cette forme.
check_owned() {
  if exists "$NGINX_AVAILABLE"; then
    sudo grep -qE "^\s*root $SITE_ROOT/current;" "$NGINX_AVAILABLE" ||
      fail "$NGINX_AVAILABLE ne sert pas $SITE_ROOT : rien n'est supprimé."
  fi
  if exists "$NGINX_ENABLED"; then
    [ "$(sudo readlink "$NGINX_ENABLED")" = "$NGINX_AVAILABLE" ] ||
      fail "$NGINX_ENABLED ne pointe pas vers $NGINX_AVAILABLE : rien n'est supprimé."
  fi
  if exists "$SITE_ROOT"; then
    { ! sudo test -L "$SITE_ROOT" && sudo test -d "$SITE_ROOT/releases"; } ||
      fail "$SITE_ROOT n'est pas un dossier de ops/deploy.sh : rien n'est supprimé."
  fi
}

# Le domaine et le certificat sont ceux de la configuration en place.
read_configuration() {
  exists "$NGINX_AVAILABLE" || return 0
  DOMAIN="$(sudo sed -nE 's/^\s*server_name ([^; ]+);.*/\1/p' "$NGINX_AVAILABLE" | sort -u | paste -sd ' ')"
  CERTIFICATE="$(sudo sed -nE "s|^\s*ssl_certificate $CERTIFICATES/([A-Za-z0-9.-]+)/.*|\1|p" "$NGINX_AVAILABLE" | sort -u)"
  [ -n "$CERTIFICATE" ] || return 0

  local names others
  names="$(sudo openssl x509 -in "$CERTIFICATES/$CERTIFICATE/fullchain.pem" -noout -ext subjectAltName 2>/dev/null |
    grep -oE 'DNS:[^, ]+' | sed 's/^DNS://' | sort -u | paste -sd ' ' || true)"
  others="$(sudo grep -RlF "$CERTIFICATES/$CERTIFICATE/" /etc/nginx /etc/apache2 2>/dev/null |
    grep -vxF -e "$NGINX_AVAILABLE" -e "$NGINX_ENABLED" || true)"
  if ! sudo sh -c 'command -v certbot' >/dev/null; then
    KEPT_REASON="certbot est introuvable"
  elif [ "$names" != "$DOMAIN" ]; then
    KEPT_REASON="il couvre d'autres noms que $DOMAIN, ou n'est pas lisible"
  elif [ -n "$others" ]; then
    KEPT_REASON="un autre site l'utilise : $(paste -sd ' ' <<<"$others")"
  fi
}

# Renvoie une erreur s'il n'y a rien à supprimer.
print_plan() {
  local found=1 path
  echo "Pécule sur ce serveur (domaine : ${DOMAIN:-aucun}) :"
  for path in "${NGINX_FILES[@]}" "$SITE_ROOT"; do
    if exists "$path"; then
      echo "  - à supprimer : $path"
      found=0
    fi
  done
  if [ -n "$CERTIFICATE" ] && [ -z "$KEPT_REASON" ]; then
    echo "  - à supprimer : certificat $CERTIFICATE"
  elif [ -n "$CERTIFICATE" ]; then
    echo "  - gardé       : certificat $CERTIFICATE ($KEPT_REASON)"
  fi
  return "$found"
}

confirm() {
  local answer=""
  printf 'Écris « %s » pour confirmer : ' "$APP_NAME"
  read -r answer || true
  [ "$answer" = "$APP_NAME" ] || fail "Annulé : rien n'a été supprimé."
}

remove_nginx() {
  local backup file
  backup="$(mktemp -d)"
  for file in "${NGINX_FILES[@]}"; do
    if exists "$file"; then sudo cp -a --parents "$file" "$backup"; fi
  done
  sudo rm -f -- "${NGINX_FILES[@]}"
  if sudo sh -c 'command -v nginx' >/dev/null; then
    if ! sudo nginx -t || ! sudo systemctl reload nginx; then
      # Une configuration invalide empêcherait aussi les autres sites de redémarrer.
      for file in "${NGINX_FILES[@]}"; do
        if exists "$backup$file"; then sudo cp -a "$backup$file" "$file"; fi
      done
      sudo rm -rf -- "$backup"
      fail "Nginx a refusé la nouvelle configuration : celle de Pécule est rétablie, rien n'est supprimé."
    fi
  fi
  sudo rm -rf -- "$backup"
}

remove_certificate() {
  [ -n "$CERTIFICATE" ] && [ -z "$KEPT_REASON" ] || return 0
  sudo certbot delete --cert-name "$CERTIFICATE" --non-interactive ||
    fail "Le site est retiré, mais pas son certificat. Réessaie avec : sudo certbot delete --cert-name $CERTIFICATE"
}

command -v sudo >/dev/null || fail "sudo est requis."
command -v openssl >/dev/null || fail "openssl est requis."
check_owned
read_configuration
if ! print_plan; then
  echo "Rien à supprimer."
  exit
fi
if [ "$DRY_RUN" = "1" ]; then
  echo "Essai seulement : rien n'a été changé."
  exit
fi
confirm
remove_nginx
sudo rm -rf --one-file-system -- "$SITE_ROOT"
# En dernier : un échec de Certbot ne doit pas laisser le reste à moitié retiré.
remove_certificate
echo "Pécule est retiré de ce serveur."
