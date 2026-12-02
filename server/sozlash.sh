#!/usr/bin/env bash
# Aqualife-Denov — o'z serverimizni (Ubuntu 26.04, x86_64) sozlaydi: server.akvalife.uz.
# Qayta ishga tushirish xavfsiz: har qadam holatni tekshiradi va faqat kerakli narsani o'zgartiradi.
#
#   sudo bash server/sozlash.sh                 — hamma qadamlar
#   sudo bash server/sozlash.sh firewall ssh    — faqat tanlangan qadamlar
# Qadamlar: yangilash avto_yangilash firewall ssh foydalanuvchi node postgres telegram xizmat caddy
#
# Telegram kalitlari faqat standart kirishdan (stdin) o'qiladi — 1-qator TELEGRAM_BOT_TOKEN, 2-qator
# TELEGRAM_CHAT_ID («Serverga joylash» workflow'i GitHub Secrets'dan uzatadi). Ular buyruq qatoriga,
# logga va ekranga chiqmaydi, faqat /srv/akvalife/.env ga yoziladi. Kirish bo'sh bo'lsa, .env dagi
# avvalgi qiymatlar qoladi. PostgreSQL paroli shu serverning o'zida yaratiladi va faqat .env da turadi.
#
# Serverdagi OpenClaw (Telegram bot, 127.0.0.1:18789), uning fayllari, xizmatlari va Node.js'iga
# tegilmaydi: sayt o'z Node.js'idan (tizimdagi Node.js 22+ bo'lsa — o'shandan), o'z foydalanuvchisidan
# va o'z portidan (127.0.0.1:3080) ishlaydi; tizim yangilanganda nodejs/npm paketlari yangilanmaydi.

set -Eeuo pipefail
umask 022

ILOVA=akvalife
DOMEN="${DOMEN:-server.akvalife.uz}"
KOD=/srv/akvalife
UY=/var/lib/akvalife
ENV_FAYL="$KOD/.env"
PORT="${AKVALIFE_PORT:-3080}"
DB_NOMI=akvalife
DB_FOYDALANUVCHI=akvalife
NODE_SHAXSIY=/opt/akvalife-node
NODE_MAJOR=22
SOZLAMA=/etc/akvalife
HOLAT=/var/lib/akvalife-sozlash
OPENCLAW_PORT=18789
BELGI='# Aqualife-Denov (server/sozlash.sh)'

export DEBIAN_FRONTEND=noninteractive
# needrestart boshqa xizmatlarni (OpenClaw) o'zi qayta ishga tushirmasin — faqat ro'yxat.
export NEEDRESTART_MODE=l
# unattended-upgrades shu payt ishlayotgan bo'lsa — dpkg qulfini 10 daqiqagacha kutamiz.
APT_OPT=(-y -q -o DPkg::Lock::Timeout=600 -o Dpkg::Options::=--force-confdef -o Dpkg::Options::=--force-confold)

# pipefail bilan «… | grep -q» xavfli: grep erta chiqsa, chap tomon SIGPIPE oladi va quvur «xato» bo'ladi.
# topil butun kirishni o'qiydi.
topil() { grep "$@" >/dev/null; }
log() { printf '\n▶ %s\n' "$*"; }
ok() { printf '  ✓ %s\n' "$*"; }
ogoh() { printf '  ⚠ %s\n' "$*"; [ -z "${GITHUB_ACTIONS:-}" ] || printf '::warning::%s\n' "$*"; }
xato() { printf '  ✗ %s\n' "$*" >&2; exit 1; }
trap 'printf "  ✗ Xato: %s-qatorda (%s)\n" "$LINENO" "$BASH_COMMAND" >&2' ERR

[ "$(id -u)" -eq 0 ] || xato "root huquqi kerak: sudo bash $0"

# ---------- Telegram kalitlari (stdin) ----------
TG_TOKEN=''
TG_CHAT=''
if [ ! -t 0 ]; then
  IFS= read -r TG_TOKEN || true
  IFS= read -r TG_CHAT || true
  TG_TOKEN="${TG_TOKEN//[$'\r\n\t ']/}"
  TG_CHAT="${TG_CHAT//[$'\r\n\t ']/}"
fi
exec </dev/null # keyingi buyruqlar (apt va h.k.) kirishdan hech narsa o'qimasin

mkdir -p "$SOZLAMA" "$HOLAT"
chmod 755 "$SOZLAMA"
chmod 700 "$HOLAT"

# Fayl mazmuni o'zgargan bo'lsagina yozadi. Natija: 0 — yozildi (o'zgardi), 1 — avvalgidek.
yoz() {
  local fayl="$1" rejim="$2" egasi="$3" vaqt
  vaqt="$(mktemp)"
  cat >"$vaqt"
  if [ -f "$fayl" ] && cmp -s "$vaqt" "$fayl"; then
    rm -f "$vaqt"
    chmod "$rejim" "$fayl"
    chown "$egasi" "$fayl"
    return 1
  fi
  chmod "$rejim" "$vaqt"
  chown "$egasi" "$vaqt"
  mv -f "$vaqt" "$fayl"
  return 0
}

apt_ornat() {
  local yoq=() p
  for p in "$@"; do
    dpkg-query -W -f='${Status}' "$p" 2>/dev/null | topil 'install ok installed' || yoq+=("$p")
  done
  [ "${#yoq[@]}" -eq 0 ] && return 0
  apt_yangila_royxat
  apt-get install "${APT_OPT[@]}" --no-install-recommends "${yoq[@]}"
  ok "o'rnatildi: ${yoq[*]}"
}

APT_ROYXAT=0
apt_yangila_royxat() {
  [ "$APT_ROYXAT" = 1 ] && return 0
  apt-get -o DPkg::Lock::Timeout=600 update -q || ogoh "apt-get update bajarilmadi (tarmoq?) — mavjud ro'yxatlar bilan davom etiladi"
  APT_ROYXAT=1
}

# ---------- 1. Tizimni yangilash ----------
qadam_yangilash() {
  log "Tizimni yangilash"
  local belgi="$HOLAT/oxirgi-yangilash"
  # Har joylashda emas: oxirgi yangilashdan 20 soat o'tmagan bo'lsa — unattended-upgrades yetarli.
  if [ -f "$belgi" ] && [ -z "$(find "$belgi" -mmin +1200)" ]; then
    ok "yaqinda yangilangan ($(date -r "$belgi" '+%Y-%m-%d %H:%M')) — o'tkazib yuborildi"
    return 0
  fi
  apt_yangila_royxat
  # OpenClaw ishlatadigan Node.js (apt'dan o'rnatilgan bo'lsa) yangilanmasin: vaqtincha «hold».
  local ushla=() p
  for p in nodejs npm; do
    if dpkg-query -W -f='${Status}' "$p" 2>/dev/null | topil 'install ok installed' \
      && ! apt-mark showhold | topil -x "$p"; then
      ushla+=("$p")
    fi
  done
  [ "${#ushla[@]}" -eq 0 ] || apt-mark hold "${ushla[@]}" >/dev/null
  local rc=0
  apt-get upgrade "${APT_OPT[@]}" || rc=$?
  [ "${#ushla[@]}" -eq 0 ] || apt-mark unhold "${ushla[@]}" >/dev/null
  [ "$rc" -eq 0 ] || xato "apt-get upgrade xato bilan tugadi ($rc)"
  apt-get autoremove -y -q -o DPkg::Lock::Timeout=600 >/dev/null || true
  touch "$belgi"
  local izoh=''
  [ "${#ushla[@]}" -eq 0 ] || izoh=" (${ushla[*]} — o'zgartirilmadi)"
  ok "tizim yangilandi$izoh"
  if [ -f /var/run/reboot-required ]; then
    ogoh "Yadro/kutubxona yangilandi — server qayta yoqilishi kerak (avtomatik qayta yoqilmaydi, OpenClaw to'xtamasin)."
  fi
}

# ---------- 2. Avtomatik xavfsizlik yangilanishlari ----------
qadam_avto_yangilash() {
  log "Avtomatik xavfsizlik yangilanishlari (unattended-upgrades)"
  apt_ornat unattended-upgrades
  yoz /etc/apt/apt.conf.d/20auto-upgrades 644 root:root <<'EOF' || true
APT::Periodic::Update-Package-Lists "1";
APT::Periodic::Unattended-Upgrade "1";
APT::Periodic::AutocleanInterval "7";
EOF
  # Faqat xavfsizlik yangilanishlari (Ubuntu standarti). OpenClaw'ning Node.js'i yangilanmaydi,
  # server o'zi qayta yoqilmaydi.
  yoz /etc/apt/apt.conf.d/52akvalife-unattended 644 root:root <<EOF || true
$BELGI
Unattended-Upgrade::Package-Blacklist {
    "nodejs\$";
    "npm\$";
};
Unattended-Upgrade::Automatic-Reboot "false";
EOF
  systemctl enable --now apt-daily.timer apt-daily-upgrade.timer >/dev/null 2>&1 || true
  systemctl enable --now unattended-upgrades.service >/dev/null 2>&1 || true
  ok "yoqilgan (har kuni, faqat xavfsizlik yangilanishlari)"
}

# ---------- 3. Firewall (ufw) ----------
qadam_firewall() {
  log "Firewall (ufw): kiruvchi faqat 22, 80, 443; chiquvchi cheklanmaydi"
  apt_ornat ufw

  # SSH 22-portdan boshqa portda bo'lsa, ufw yoqilsa server bilan aloqa uziladi — to'xtaymiz.
  local ssh_port
  if [ -n "${SSH_CONNECTION:-}" ]; then
    ssh_port="$(awk '{print $4}' <<<"$SSH_CONNECTION")"
    [ "$ssh_port" = 22 ] || xato "Joriy SSH ulanish $ssh_port-portda — ufw yoqilmadi (faqat 22 ochiladi)."
  fi
  ss -Hltn 'sport = :22' 2>/dev/null | topil . || xato "22-portda SSH tinglamayapti — ufw yoqilmadi."

  ufw default deny incoming >/dev/null
  ufw default allow outgoing >/dev/null
  ufw allow 22/tcp comment 'SSH' >/dev/null
  ufw allow 80/tcp comment 'HTTP (Caddy)' >/dev/null
  ufw allow 443/tcp comment 'HTTPS (Caddy)' >/dev/null
  ufw allow 443/udp comment 'HTTP/3 (Caddy)' >/dev/null

  # Boshqa kiruvchi ruxsatlar o'chiriladi (chiquvchi qoidalarga tegilmaydi).
  local qoida asl
  while IFS= read -r qoida; do
    asl="${qoida% comment *}"
    case "$asl" in
      'ufw allow 22/tcp' | 'ufw allow 80/tcp' | 'ufw allow 443/tcp' | 'ufw allow 443/udp') continue ;;
      'ufw allow out '* | 'ufw limit out '* | 'ufw route '*) continue ;;
      'ufw allow '* | 'ufw limit '*)
        # Qoida matni ufw'ning o'zidan (qo'shtirnoqli profil nomlari bo'lishi mumkin).
        eval "ufw delete ${asl#ufw }" >/dev/null && ok "o'chirildi: ${asl#ufw }"
        ;;
      'ufw deny out '* | 'ufw reject out '*) ogoh "chiquvchi ulanishni cheklovchi qoida bor: ${asl#ufw } (o'zgartirilmadi)" ;;
    esac
  done < <(ufw show added 2>/dev/null | grep '^ufw ' || true)

  ufw show added 2>/dev/null | topil -E '^ufw allow 22/tcp( |$)' || xato "22-port qoidasi qo'shilmadi — ufw yoqilmadi."
  if ufw status | topil '^Status: active'; then
    ok "ufw allaqachon yoqilgan, qoidalar yangilandi"
  else
    ufw --force enable >/dev/null
    ok "ufw yoqildi"
  fi
  ufw status | topil '^Status: active' || xato "ufw yoqilmadi"
}

# ---------- 4. SSH: faqat kalit bilan ----------
qadam_ssh() {
  log "SSH: parol bilan kirish o'chiriladi, faqat kalit"
  local conf=/etc/ssh/sshd_config.d/00-akvalife.conf kalitlar=0 f
  # authorized_keys fayllariga tegilmaydi — faqat kalit bor-yo'qligi tekshiriladi.
  for f in /root/.ssh/authorized_keys /home/*/.ssh/authorized_keys; do
    [ -f "$f" ] || continue
    kalitlar=$((kalitlar + $(grep -cE '^[^#]*(ssh-(ed25519|rsa|dss)|ecdsa-sha2-|sk-)' "$f" || true)))
  done
  if [ "$kalitlar" -eq 0 ]; then
    ogoh "authorized_keys da birorta ham kalit topilmadi — parol bilan kirish o'chirilmadi (aks holda serverga kirib bo'lmay qoladi)."
    return 0
  fi
  mkdir -p /etc/ssh/sshd_config.d /run/sshd
  # 00- — birinchi o'qiladi, sshd birinchi topilgan qiymatni oladi (50-cloud-init.conf'dan ustun).
  if yoz "$conf" 644 root:root <<EOF; then
$BELGI
PasswordAuthentication no
KbdInteractiveAuthentication no
PermitEmptyPasswords no
PubkeyAuthentication yes
EOF
    if ! sshd -t; then
      rm -f "$conf"
      xato "sshd sozlamasi xato — o'zgarish bekor qilindi"
    fi
    if systemctl is-active --quiet ssh.service; then
      systemctl reload ssh.service
    fi
    ok "parol bilan kirish o'chirildi (kalitlar: $kalitlar ta, o'zgarmadi)"
  else
    ok "avvaldan sozlangan (kalitlar: $kalitlar ta)"
  fi
  sshd -T 2>/dev/null | topil -x 'passwordauthentication no' || ogoh "sshd -T: PasswordAuthentication hali ham yoqiq ko'rinadi — /etc/ssh/sshd_config ni tekshiring"
}

# ---------- 5. Sayt foydalanuvchisi ----------
qadam_foydalanuvchi() {
  log "Sayt foydalanuvchisi «$ILOVA», kod: $KOD"
  if ! id "$ILOVA" >/dev/null 2>&1; then
    useradd --system --user-group --home-dir "$UY" --create-home --shell /usr/sbin/nologin "$ILOVA"
    ok "foydalanuvchi yaratildi"
  else
    ok "foydalanuvchi bor"
  fi
  install -d -m 750 -o "$ILOVA" -g "$ILOVA" "$UY"
  install -d -m 750 -o root -g "$ILOVA" "$KOD"
}

# ---------- 6. Node.js 22+ ----------
node_major() { "$1" -e 'process.stdout.write(process.versions.node.split(".")[0])' 2>/dev/null || echo 0; }

# Tizimdagi Node.js (OpenClaw'niki bo'lishi mumkin) — faqat ishlatiladi, hech qachon o'zgartirilmaydi.
tizim_node() {
  local n r npm
  for n in /usr/bin/node /usr/local/bin/node; do
    [ -x "$n" ] || continue
    r="$(readlink -f "$n")"
    case "$r" in /root/* | /home/*) continue ;; esac
    [ "$(node_major "$n")" -ge "$NODE_MAJOR" ] || continue
    runuser -u "$ILOVA" -- "$n" -e '' 2>/dev/null || continue
    npm="$(dirname "$n")/npm"
    [ -x "$npm" ] || continue
    printf '%s %s\n' "$n" "$npm"
    return 0
  done
  return 1
}

shaxsiy_node_ornat() {
  local arch qator sha fayl ver joriy='' vaqt
  case "$(uname -m)" in
    x86_64) arch=x64 ;;
    aarch64) arch=arm64 ;;
    *) xato "Noma'lum protsessor: $(uname -m)" ;;
  esac
  apt_ornat ca-certificates curl xz-utils
  [ -x "$NODE_SHAXSIY/bin/node" ] && joriy="v$("$NODE_SHAXSIY/bin/node" -p process.versions.node 2>/dev/null || true)"
  if ! qator="$(curl -fsSL --retry 3 --max-time 60 "https://nodejs.org/dist/latest-v${NODE_MAJOR}.x/SHASUMS256.txt" \
    | grep -E "  node-v${NODE_MAJOR}\.[0-9]+\.[0-9]+-linux-${arch}\.tar\.xz$")"; then
    [ -n "$joriy" ] && { ogoh "nodejs.org'ga ulanib bo'lmadi — mavjud Node.js $joriy qoldi"; return 0; }
    xato "Node.js'ni yuklab bo'lmadi (nodejs.org)"
  fi
  sha="${qator%% *}"
  fayl="${qator##* }"
  ver="${fayl#node-}"
  ver="${ver%%-linux-*}"
  if [ "$joriy" = "$ver" ]; then
    ok "o'z Node.js $ver (eng so'nggi $NODE_MAJOR.x)"
    return 0
  fi
  vaqt="$(mktemp -d)"
  curl -fsSL --retry 3 --max-time 300 -o "$vaqt/$fayl" "https://nodejs.org/dist/$ver/$fayl"
  (cd "$vaqt" && printf '%s  %s\n' "$sha" "$fayl" | sha256sum -c --quiet -) || { rm -rf "$vaqt"; xato "Node.js arxivi nazorat summasi mos kelmadi"; }
  rm -rf "/opt/akvalife-node-$ver"
  mkdir -p "/opt/akvalife-node-$ver"
  tar -xJf "$vaqt/$fayl" -C "/opt/akvalife-node-$ver" --strip-components=1 --no-same-owner
  rm -rf "$vaqt"
  ln -sfn "/opt/akvalife-node-$ver" "$NODE_SHAXSIY.yangi"
  mv -Tf "$NODE_SHAXSIY.yangi" "$NODE_SHAXSIY"
  find /opt -maxdepth 1 -name 'akvalife-node-v*' ! -name "akvalife-node-$ver" -exec rm -rf {} +
  ok "o'z Node.js o'rnatildi: $ver ($NODE_SHAXSIY — tizimdagi Node.js'ga tegilmadi)"
}

qadam_node() {
  log "Node.js $NODE_MAJOR+"
  id "$ILOVA" >/dev/null 2>&1 || qadam_foydalanuvchi
  local node npm juft
  if [ -L "$NODE_SHAXSIY" ] && [ -x "$NODE_SHAXSIY/bin/node" ]; then
    # Avval o'rnatilgan o'z nusxamiz — faqat $NODE_MAJOR.x ichida yangilanadi (xavfsizlik tuzatishlari).
    shaxsiy_node_ornat
    node="$NODE_SHAXSIY/bin/node"
    npm="$NODE_SHAXSIY/bin/npm"
  elif juft="$(tizim_node)"; then
    node="${juft% *}"
    npm="${juft#* }"
    ok "tizimdagi Node.js $("$node" -v) ishlatiladi ($node) — qayta o'rnatilmadi va o'zgartirilmadi"
  else
    local bor=''
    command -v node >/dev/null 2>&1 && bor=" (tizimda: $(node -v 2>/dev/null || echo '?') — unga tegilmaydi)"
    ok "mos Node.js topilmadi$bor — saytga alohida Node.js $NODE_MAJOR o'rnatiladi"
    shaxsiy_node_ornat
    node="$NODE_SHAXSIY/bin/node"
    npm="$NODE_SHAXSIY/bin/npm"
  fi
  [ "$(node_major "$node")" -ge "$NODE_MAJOR" ] || xato "Node.js $NODE_MAJOR+ topilmadi"
  yoz "$SOZLAMA/node.env" 644 root:root <<EOF || true
$BELGI
AKVALIFE_NODE=$node
AKVALIFE_NPM=$npm
EOF
}

# ---------- .env (faqat sayt foydalanuvchisi o'qiydi) ----------
env_ol() {
  [ -f "$ENV_FAYL" ] || return 0
  sed -n "s/^$1=//p" "$ENV_FAYL" | tail -n 1
}

# env_qoy KALIT=QIYMAT ... — boshqa qatorlar (qo'lda qo'shilganlar ham) saqlanadi. Qiymatlar chiqarilmaydi.
env_qoy() (
  umask 077
  local vaqt jufti kalit
  install -d -m 750 -o root -g "$ILOVA" "$KOD"
  vaqt="$(mktemp "$KOD/.env.XXXXXX")"
  chmod 600 "$vaqt"
  if [ -f "$ENV_FAYL" ]; then
    cp "$ENV_FAYL" "$vaqt.eski"
    for jufti in "$@"; do
      kalit="${jufti%%=*}"
      grep -v "^$kalit=" "$vaqt.eski" >"$vaqt.yangi" || true
      mv -f "$vaqt.yangi" "$vaqt.eski"
    done
    cat "$vaqt.eski" >"$vaqt"
    rm -f "$vaqt.eski"
  else
    printf '%s\n# Serverdagi sayt sozlamalari. Bu fayl faqat «%s» foydalanuvchisiga ochiq.\n' "$BELGI" "$ILOVA" >"$vaqt"
  fi
  for jufti in "$@"; do printf '%s\n' "$jufti" >>"$vaqt"; done
  chown "$ILOVA:$ILOVA" "$vaqt"
  mv -f "$vaqt" "$ENV_FAYL"
)

# ---------- 7. PostgreSQL ----------
pg_klaster() { pg_lsclusters -h 2>/dev/null | awk '$3 == 5432 {print $1, $2; exit}'; }

qadam_postgres() {
  log "PostgreSQL: baza «$DB_NOMI», foydalanuvchi «$DB_FOYDALANUVCHI»"
  id "$ILOVA" >/dev/null 2>&1 || qadam_foydalanuvchi
  apt_ornat postgresql
  local k ver nom conf parol
  k="$(pg_klaster)"
  [ -n "$k" ] || xato "5432-portdagi PostgreSQL klasteri topilmadi"
  ver="${k% *}"
  nom="${k#* }"
  conf="/etc/postgresql/$ver/$nom/conf.d"
  install -d -m 755 -o postgres -g postgres "$conf"
  # Kam xotira: server 4 GB, yarmini OpenClaw ishlatadi — PostgreSQL ~300 MB atrofida qoladi.
  if yoz "$conf/90-akvalife.conf" 644 postgres:postgres <<EOF; then
$BELGI — kam xotira uchun (4 GB server, OpenClaw bilan birga)
listen_addresses = 'localhost'
max_connections = 20
shared_buffers = 128MB
effective_cache_size = 512MB
work_mem = 4MB
maintenance_work_mem = 32MB
wal_buffers = 4MB
min_wal_size = 80MB
max_wal_size = 512MB
max_worker_processes = 4
max_parallel_workers = 2
max_parallel_workers_per_gather = 0
max_parallel_maintenance_workers = 1
autovacuum_max_workers = 2
jit = off
EOF
    systemctl restart "postgresql@$ver-$nom" || pg_ctlcluster "$ver" "$nom" restart
    ok "xotira sozlamalari qo'llandi (PostgreSQL $ver qayta ishga tushirildi)"
  fi
  systemctl enable postgresql >/dev/null 2>&1 || true
  pg_lsclusters -h | awk -v v="$ver" -v n="$nom" '$1 == v && $2 == n {print $4}' | topil online \
    || { systemctl start "postgresql@$ver-$nom" 2>/dev/null || pg_ctlcluster "$ver" "$nom" start; }

  parol="$(env_ol PGPASSWORD)"
  if [ -z "$parol" ]; then
    parol="$(head -c 48 /dev/urandom | base64 | tr -dc 'A-Za-z0-9' | cut -c1-32)"
    [ "${#parol}" -ge 24 ] || xato "parol yaratilmadi"
    ok "yangi tasodifiy parol yaratildi (faqat $ENV_FAYL da)"
  fi
  case "$parol" in *[!A-Za-z0-9]*) xato ".env dagi PGPASSWORD faqat harf va raqamlardan iborat bo'lishi kerak" ;; esac

  # Parol buyruq qatoriga emas, psql'ning kirishiga beriladi (ps va logda ko'rinmaydi).
  {
    printf "SELECT 'CREATE ROLE %s LOGIN' WHERE NOT EXISTS (SELECT FROM pg_roles WHERE rolname = '%s')\\\\gexec\n" "$DB_FOYDALANUVCHI" "$DB_FOYDALANUVCHI"
    printf "ALTER ROLE %s WITH LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE PASSWORD '%s';\n" "$DB_FOYDALANUVCHI" "$parol"
    printf "SELECT 'CREATE DATABASE %s OWNER %s ENCODING ''UTF8'' TEMPLATE template0' WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = '%s')\\\\gexec\n" "$DB_NOMI" "$DB_FOYDALANUVCHI" "$DB_NOMI"
    printf "ALTER DATABASE %s OWNER TO %s;\n" "$DB_NOMI" "$DB_FOYDALANUVCHI"
    printf "REVOKE ALL ON DATABASE %s FROM PUBLIC;\n" "$DB_NOMI"
  } | (cd / && runuser -u postgres -- psql -X -q -v ON_ERROR_STOP=1 -d postgres >/dev/null)

  env_qoy PGHOST=127.0.0.1 PGPORT=5432 "PGDATABASE=$DB_NOMI" "PGUSER=$DB_FOYDALANUVCHI" "PGPASSWORD=$parol"

  # Parol bilan TCP orqali ulanib ko'ramiz (parol muhit orqali, buyruq qatorida emas).
  if (cd / && export PGPASSWORD="$parol" && psql -X -q -h 127.0.0.1 -U "$DB_FOYDALANUVCHI" -d "$DB_NOMI" \
    -tAc 'select 1' 2>/dev/null | topil -x 1); then
    ok "baza tayyor, ulanish tekshirildi (jadvallar sayt birinchi ishga tushganda o'zi yaratiladi)"
  else
    xato "sayt foydalanuvchisi bazaga ulana olmadi (pg_hba.conf: host 127.0.0.1 scram-sha-256 bormi?)"
  fi
}

# ---------- 8. Telegram kalitlari ----------
qadam_telegram() {
  log "Telegram kalitlari (.env)"
  id "$ILOVA" >/dev/null 2>&1 || qadam_foydalanuvchi
  local yangi=()
  if [ -n "$TG_TOKEN" ]; then
    if [[ "$TG_TOKEN" =~ ^[0-9]+:[A-Za-z0-9_-]+$ ]]; then yangi+=("TELEGRAM_BOT_TOKEN=$TG_TOKEN")
    else ogoh "TELEGRAM_BOT_TOKEN noto'g'ri ko'rinishda — yozilmadi"; fi
  fi
  if [ -n "$TG_CHAT" ]; then
    if [[ "$TG_CHAT" =~ ^(-?[0-9]+|@[A-Za-z0-9_]+)$ ]]; then yangi+=("TELEGRAM_CHAT_ID=$TG_CHAT")
    else ogoh "TELEGRAM_CHAT_ID noto'g'ri ko'rinishda — yozilmadi"; fi
  fi
  [ "${#yangi[@]}" -gt 0 ] && env_qoy "${yangi[@]}"
  if [ -n "$(env_ol TELEGRAM_BOT_TOKEN)" ] && [ -n "$(env_ol TELEGRAM_CHAT_ID)" ]; then
    ok "TELEGRAM_BOT_TOKEN va TELEGRAM_CHAT_ID bor${yangi[*]:+ (yangilandi)}"
  else
    ogoh "TELEGRAM_BOT_TOKEN yoki TELEGRAM_CHAT_ID yo'q — serverdagi sayt buyurtma qabul qilmaydi"
  fi
  [ -f "$ENV_FAYL" ] && { chown "$ILOVA:$ILOVA" "$ENV_FAYL"; chmod 600 "$ENV_FAYL"; }
  return 0
}

# ---------- 9. systemd xizmati ----------
qadam_xizmat() {
  log "systemd xizmati «$ILOVA»"
  [ -f "$SOZLAMA/node.env" ] || qadam_node
  local node
  node="$(sed -n 's/^AKVALIFE_NODE=//p' "$SOZLAMA/node.env")"
  [ -x "$node" ] || xato "Node.js topilmadi: $node"
  # Port band bo'lsa (bizdan boshqa dastur) — xabar beramiz. Tinglayotgan jarayon «akvalife» xizmatiniki
  # ekanini cgroup bo'yicha aniqlaymiz (jarayon nomi Node.js versiyasiga qarab har xil bo'ladi).
  local pid
  for pid in $(ss -Hltnp "sport = :$PORT" 2>/dev/null | grep -o 'pid=[0-9]*' | cut -d= -f2 | sort -u); do
    grep -F "/$ILOVA.service" "/proc/$pid/cgroup" >/dev/null 2>&1 \
      || xato "$PORT-port boshqa dastur tomonidan band (pid $pid)"
  done
  if yoz "/etc/systemd/system/$ILOVA.service" 644 root:root <<EOF; then
$BELGI
[Unit]
Description=Aqualife-Denov sayti ($DOMEN)
After=network-online.target postgresql.service
Wants=network-online.target postgresql.service
StartLimitIntervalSec=0

[Service]
Type=simple
User=$ILOVA
Group=$ILOVA
WorkingDirectory=$KOD
EnvironmentFile=$ENV_FAYL
Environment=NODE_ENV=production HOST=127.0.0.1 PORT=$PORT SAYT_NUSXA=server HOME=$UY
ExecStart=$node server.js
Restart=always
RestartSec=3
TimeoutStopSec=15
MemoryHigh=350M
MemoryMax=500M

NoNewPrivileges=yes
ProtectSystem=strict
ProtectHome=yes
ReadWritePaths=$UY
PrivateTmp=yes
PrivateDevices=yes
ProtectKernelTunables=yes
ProtectKernelModules=yes
ProtectKernelLogs=yes
ProtectControlGroups=yes
ProtectClock=yes
ProtectHostname=yes
RestrictSUIDSGID=yes
RestrictNamespaces=yes
LockPersonality=yes
RestrictRealtime=yes
RestrictAddressFamilies=AF_INET AF_INET6 AF_UNIX
CapabilityBoundingSet=
UMask=0077

[Install]
WantedBy=multi-user.target
EOF
    systemctl daemon-reload
    ok "xizmat fayli yozildi"
    if [ -f "$KOD/server.js" ] && systemctl is-active --quiet "$ILOVA"; then
      systemctl restart "$ILOVA"
      ok "xizmat yangi sozlama bilan qayta ishga tushirildi"
    fi
  fi
  systemctl enable "$ILOVA" >/dev/null 2>&1
  ok "yoqilgan: to'xtasa 3 soniyada va server qayta yoqilganda o'zi ishga tushadi"
}

# ---------- 10. Caddy (HTTPS) ----------
qadam_caddy() {
  log "Caddy: https://$DOMEN → 127.0.0.1:$PORT"
  apt_ornat caddy
  local asosiy=/etc/caddy/Caddyfile sayt=/etc/caddy/akvalife.caddy zaxira
  zaxira="$(mktemp -d)"
  cp -a "$asosiy" "$zaxira/Caddyfile" 2>/dev/null || true
  cp -a "$sayt" "$zaxira/akvalife.caddy" 2>/dev/null || true

  yoz "$sayt" 644 root:root <<EOF || true
$BELGI
# Bepul SSL sertifikatini Caddy o'zi oladi va yangilaydi (Let's Encrypt / ZeroSSL).
$DOMEN {
	encode zstd gzip
	header {
		defer
		X-Robots-Tag "noindex"
		-Server
	}
	reverse_proxy 127.0.0.1:$PORT
}
EOF
  # Paketning standart Caddyfile'i (yoki biznikini) almashtiramiz; boshqa saytlar bo'lsa — faqat import qo'shamiz.
  if [ ! -f "$asosiy" ] || grep -qF "$BELGI" "$asosiy" || ! grep -Eqv '^[[:space:]]*(#.*)?$' "$asosiy" \
    || { grep -Eq '^:80[[:space:]]*\{' "$asosiy" && grep -q '/usr/share/caddy' "$asosiy" \
      && [ "$(grep -Ev '^[[:space:]]*#' "$asosiy" | grep -c '{')" -le 1 ]; }; then
    yoz "$asosiy" 644 root:root <<EOF || true
$BELGI
# Boshqa saytlarni shu faylga qo'shish mumkin; Aqualife sozlamasi — $sayt.
import $sayt
EOF
  elif ! grep -qx "import $sayt" "$asosiy"; then
    printf '\n%s\nimport %s\n' "$BELGI" "$sayt" >>"$asosiy"
    ok "mavjud Caddyfile'ga import qo'shildi (boshqa saytlarga tegilmadi)"
  fi

  if ! caddy validate --config "$asosiy" --adapter caddyfile >/dev/null 2>"$zaxira/xato"; then
    cat "$zaxira/xato" >&2
    [ -f "$zaxira/Caddyfile" ] && cp -a "$zaxira/Caddyfile" "$asosiy"
    if [ -f "$zaxira/akvalife.caddy" ]; then cp -a "$zaxira/akvalife.caddy" "$sayt"; else rm -f "$sayt"; fi
    rm -rf "$zaxira"
    xato "Caddy sozlamasi xato — avvalgi holat qaytarildi"
  fi
  rm -rf "$zaxira"
  systemctl enable caddy >/dev/null 2>&1
  if systemctl is-active --quiet caddy; then systemctl reload caddy; else systemctl start caddy; fi
  ok "Caddy ishlayapti (X-Robots-Tag: noindex)"
}

# ---------- OpenClaw: faqat kuzatamiz ----------
openclaw_holati() {
  if ss -Hltn "sport = :$OPENCLAW_PORT" 2>/dev/null | topil .; then
    ok "OpenClaw (127.0.0.1:$OPENCLAW_PORT) ishlayapti — unga tegilmadi"
  else
    ok "127.0.0.1:$OPENCLAW_PORT da hech narsa tinglamayapti (OpenClaw'ga tegilmadi)"
  fi
}

BARCHA=(yangilash avto_yangilash firewall ssh foydalanuvchi node postgres telegram xizmat caddy)
QADAMLAR=("$@")
[ "${#QADAMLAR[@]}" -gt 0 ] || QADAMLAR=("${BARCHA[@]}")
for q in "${QADAMLAR[@]}"; do
  declare -F "qadam_$q" >/dev/null || xato "Noma'lum qadam: $q (bor: ${BARCHA[*]})"
done

# shellcheck disable=SC1091
printf 'Aqualife-Denov server sozlamasi: %s (%s)\n' "$DOMEN" "$(. /etc/os-release && echo "$PRETTY_NAME"), $(uname -m)"
for q in "${QADAMLAR[@]}"; do "qadam_$q"; done
openclaw_holati
printf '\n✅ Sozlash tugadi.\n'
