#!/usr/bin/env bash
# Aqualife-Denov — yangi kodni serverga joylaydi (server/sozlash.sh dan keyin, root huquqi bilan).
#
#   sudo bash server/joylash.sh tayyorla MANBA   — MANBA papkadagi kod /srv/akvalife.yangi ga ko'chiriladi
#                                                   va unda npm ci (faqat kerakli paketlar) bajariladi
#   sudo bash server/joylash.sh almashtir        — yangi kod ishga tushiriladi: /srv/akvalife ↔ .yangi,
#                                                   xizmat qayta ishga tushadi va 127.0.0.1 da tekshiriladi;
#                                                   ishlamasa — avvalgi versiya qaytariladi
#
# .env (kalitlar) ko'chirilmaydi va chiqarilmaydi — u faqat /srv/akvalife/.env da turadi.
# Kod root'ga tegishli, sayt foydalanuvchisi uni faqat o'qiy oladi (o'zgartira olmaydi).

set -Eeuo pipefail
umask 022

ILOVA=akvalife
KOD=/srv/akvalife
YANGI=/srv/akvalife.yangi
OLDINGI=/srv/akvalife.oldingi
PORT="${AKVALIFE_PORT:-3080}"
NPM_KESH=/var/cache/akvalife-npm

topil() { grep "$@" >/dev/null; } # pipefail: butun kirishni o'qiydi (SIGPIPE bo'lmasin)
ok() { printf '  ✓ %s\n' "$*"; }
xato() { printf '  ✗ %s\n' "$*" >&2; [ -z "${GITHUB_ACTIONS:-}" ] || printf '::error::%s\n' "$*"; exit 1; }

[ "$(id -u)" -eq 0 ] || xato "root huquqi kerak"
[ -f /etc/akvalife/node.env ] || xato "Server sozlanmagan: avval server/sozlash.sh"
AKVALIFE_NODE="$(sed -n 's/^AKVALIFE_NODE=//p' /etc/akvalife/node.env)"
AKVALIFE_NPM="$(sed -n 's/^AKVALIFE_NPM=//p' /etc/akvalife/node.env)"
{ [ -x "$AKVALIFE_NODE" ] && [ -x "$AKVALIFE_NPM" ]; } || xato "Node.js/npm topilmadi (server/sozlash.sh node)"
PATH="$(dirname "$AKVALIFE_NODE"):$PATH"
export PATH

tayyorla() {
  local manba="${1:-}"
  { [ -n "$manba" ] && [ -f "$manba/server.js" ] && [ -f "$manba/package-lock.json" ]; } || xato "Kod topilmadi: $manba"
  rm -rf "$YANGI"
  mkdir -p "$YANGI"
  # .git, .env va node_modules ko'chirilmaydi (workflow ularni yubormaydi ham).
  tar -C "$manba" --exclude=./.git --exclude=./.env --exclude=./node_modules -cf - . | tar -C "$YANGI" -xf - --no-same-owner
  printf 'Paketlar: npm ci (Node.js %s, npm %s)\n' "$("$AKVALIFE_NODE" -v)" "$("$AKVALIFE_NPM" -v)"
  (cd "$YANGI" && "$AKVALIFE_NPM" ci --omit=dev --ignore-scripts --no-audit --no-fund --update-notifier=false --cache "$NPM_KESH" --loglevel=error)
  { [ -d "$YANGI/node_modules/pg" ] && [ -d "$YANGI/node_modules/qrcode" ]; } || xato "npm ci: pg yoki qrcode o'rnatilmadi"
  chown -R root:"$ILOVA" "$YANGI"
  chmod -R u=rwX,g=rX,o= "$YANGI"
  ok "yangi kod tayyor: $YANGI ($(du -sh "$YANGI" | cut -f1))"
}

ishlayaptimi() {
  local _
  for _ in $(seq 1 30); do
    if curl -fs -o /dev/null --max-time 5 "http://127.0.0.1:$PORT/" \
      && curl -fs --max-time 10 "http://127.0.0.1:$PORT/.netlify/functions/menyu" | topil '"ok":true'; then
      return 0
    fi
    sleep 1
  done
  return 1
}

almashtir() {
  [ -f "$YANGI/server.js" ] || xato "Tayyorlangan kod yo'q: avval «joylash.sh tayyorla»"
  [ -f "$KOD/.env" ] || xato "$KOD/.env yo'q: avval server/sozlash.sh"
  cp -p "$KOD/.env" "$YANGI/.env"
  rm -rf "$OLDINGI"
  if [ -f "$KOD/server.js" ]; then
    mv -T "$KOD" "$OLDINGI"
  else
    rm -rf "$KOD"
  fi
  mv -T "$YANGI" "$KOD"
  chown root:"$ILOVA" "$KOD"
  chmod 750 "$KOD"
  systemctl restart "$ILOVA"
  if ishlayaptimi; then
    ok "xizmat qayta ishga tushdi: sahifa va menyu (127.0.0.1:$PORT) ochilyapti"
    return 0
  fi
  printf 'Xizmat logi (oxirgi 30 qator):\n' >&2
  journalctl -u "$ILOVA" -n 30 --no-pager -o cat >&2 || true
  if [ -f "$OLDINGI/server.js" ]; then
    cp -p "$KOD/.env" "$OLDINGI/.env"
    rm -rf "$YANGI"
    mv -T "$KOD" "$YANGI"
    mv -T "$OLDINGI" "$KOD"
    systemctl restart "$ILOVA"
    if ishlayaptimi; then
      xato "Yangi versiya ishga tushmadi — avvalgi versiya qaytarildi"
    fi
    xato "Yangi versiya ishga tushmadi, avvalgi versiya ham ochilmayapti"
  fi
  xato "Sayt ishga tushmadi"
}

case "${1:-}" in
  tayyorla) tayyorla "${2:-}" ;;
  almashtir) almashtir ;;
  *) xato "Foydalanish: joylash.sh tayyorla MANBA | almashtir" ;;
esac
