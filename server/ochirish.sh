#!/usr/bin/env bash
# Aqualife-Denov — serverdagi sayt nusxasini olib tashlaydi (server/sozlash.sh qilganining teskarisi).
#   sudo bash server/ochirish.sh
# «Serverga joylash» workflow'i ham ishga tushira oladi: Run workflow → «ochirish» maydoniga OCHIRISH.
#
# O'chiriladi: «akvalife» xizmati, Caddy'dagi server.akvalife.uz sozlamasi, «akvalife» bazasi va
# foydalanuvchisi, /srv/akvalife (.env bilan), sayt foydalanuvchisi, saytning alohida Node.js'i.
# Baza o'chirilishidan oldin uning oxirgi nusxasi /root/akvalife-oxirgi-zaxira-SANA.sql.gz ga olinadi.
# Qoladi: firewall, SSH sozlamasi, avtomatik yangilanishlar, Caddy va PostgreSQL dasturlari (boshqa narsa
# ishlatishi mumkin) va OpenClaw — unga umuman tegilmaydi.

set -Eeuo pipefail

ILOVA=akvalife
ok() { printf '  ✓ %s\n' "$*"; }
xato() { printf '  ✗ %s\n' "$*" >&2; exit 1; }

[ "$(id -u)" -eq 0 ] || xato "root huquqi kerak"

if systemctl list-unit-files "$ILOVA.service" >/dev/null 2>&1; then
  systemctl disable --now "$ILOVA" >/dev/null 2>&1 || true
fi
rm -f "/etc/systemd/system/$ILOVA.service"
systemctl daemon-reload
ok "xizmat to'xtatildi va o'chirildi"

if [ -f /etc/caddy/akvalife.caddy ] || grep -x 'import /etc/caddy/akvalife.caddy' /etc/caddy/Caddyfile >/dev/null 2>&1; then
  rm -f /etc/caddy/akvalife.caddy
  sed -i -e '\#^import /etc/caddy/akvalife.caddy$#d' -e '/^# Aqualife-Denov (server\/sozlash.sh)$/d' \
    -e "/^# Boshqa saytlarni shu faylga qo'shish mumkin; Aqualife sozlamasi/d" /etc/caddy/Caddyfile
  # Caddyfile bo'sh qolsa — Caddy hech narsa xizmat qilmasin.
  if ! grep -Eqv '^[[:space:]]*(#.*)?$' /etc/caddy/Caddyfile; then
    printf "# Bo'sh — server.akvalife.uz o'chirildi (server/ochirish.sh).\n" >/etc/caddy/Caddyfile
  fi
  if systemctl is-active --quiet caddy; then
    if grep -Eqv '^[[:space:]]*(#.*)?$' /etc/caddy/Caddyfile; then systemctl reload caddy; else systemctl stop caddy; systemctl disable caddy >/dev/null 2>&1 || true; fi
  fi
  ok "Caddy: server.akvalife.uz olib tashlandi"
fi

if command -v psql >/dev/null && (cd / && runuser -u postgres -- psql -X -tAc "select 1 from pg_database where datname = 'akvalife'" 2>/dev/null) | grep -x 1 >/dev/null; then
  zaxira="/root/akvalife-oxirgi-zaxira-$(date +%Y%m%d-%H%M%S).sql.gz"
  (umask 077 && cd / && runuser -u postgres -- pg_dump --no-owner --no-privileges akvalife | gzip -9 >"$zaxira")
  ok "bazaning oxirgi nusxasi: $zaxira"
  (cd / && runuser -u postgres -- dropdb akvalife)
  ok "baza o'chirildi"
fi
if command -v psql >/dev/null && (cd / && runuser -u postgres -- psql -X -tAc "select 1 from pg_roles where rolname = 'akvalife'" 2>/dev/null) | grep -x 1 >/dev/null; then
  (cd / && runuser -u postgres -- dropuser akvalife)
  ok "baza foydalanuvchisi o'chirildi"
fi
for v in /etc/postgresql/*/*/conf.d/90-akvalife.conf; do
  [ -f "$v" ] && rm -f "$v" && ok "PostgreSQL xotira sozlamasi olib tashlandi (keyingi qayta ishga tushishda standartga qaytadi)"
done

rm -rf /srv/akvalife /srv/akvalife.yangi /srv/akvalife.oldingi /etc/akvalife /var/lib/akvalife-sozlash /var/cache/akvalife-npm
find /opt -maxdepth 1 -name 'akvalife-node*' -exec rm -rf {} +
if id "$ILOVA" >/dev/null 2>&1; then
  userdel -r "$ILOVA" >/dev/null 2>&1 || userdel "$ILOVA"
fi
rm -rf /var/lib/akvalife
ok "kod, .env, sayt foydalanuvchisi va alohida Node.js o'chirildi"

printf "\n✅ Serverdagi sayt nusxasi o'chirildi. Firewall, SSH, avtomatik yangilanishlar va OpenClaw o'zgarmadi.\n"
