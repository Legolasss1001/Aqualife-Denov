// O'z serverimiz (server.akvalife.uz) uchun: server.js ning «serverdagi nusxa» holati (SAYT_NUSXA=server),
// bo'sh bazaga yoziladigan menyu, server/sozlash.sh, server/joylash.sh va «Serverga joylash» workflow'i.
// Haqiqiy serverga, bazaga va Telegram'ga ulanilmaydi: skriptlar faqat sintaksis va mazmun bo'yicha tekshiriladi
// (to'liq sinov — Ubuntu 26.04 konteynerida, README → «Server»).

'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { spawn, spawnSync } = require('node:child_process');
const fs = require('node:fs');
const net = require('node:net');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const oqi = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const SOZLASH = oqi('server/sozlash.sh');
const JOYLASH = oqi('server/joylash.sh');
const WF = oqi('.github/workflows/deploy-server.yml');

function freePort() {
  return new Promise((resolve, reject) => {
    const s = net.createServer();
    s.once('error', reject);
    s.listen(0, '127.0.0.1', () => {
      const { port } = s.address();
      s.close(() => resolve(port));
    });
  });
}

// ---------- server.js: serverdagi nusxa ----------

test.describe('server.js (SAYT_NUSXA=server)', () => {
  let server;
  let base;
  let log = '';

  test.before(async () => {
    const port = await freePort();
    base = `http://127.0.0.1:${port}`;
    server = spawn(process.execPath, ['server.js'], {
      cwd: ROOT,
      // Kalitlarsiz va bazasiz (PGHOST hech narsa tinglamaydigan manzil).
      env: {
        PATH: process.env.PATH,
        PORT: String(port),
        HOST: '127.0.0.1',
        SAYT_NUSXA: 'server',
        PGDATABASE: 'test_yoq',
        PGHOST: '127.0.0.1',
        PGPORT: '9',
        PGUSER: 'test',
        PGPASSWORD: 'test',
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    server.stdout.on('data', (d) => { log += d; });
    server.stderr.on('data', (d) => { log += d; });
    const until = Date.now() + 15000;
    for (;;) {
      try {
        await fetch(base + '/favicon-yoq');
        return;
      } catch {
        if (Date.now() > until || server.exitCode !== null) throw new Error(`server.js ishga tushmadi:\n${log}`);
        await new Promise((r) => setTimeout(r, 100));
      }
    }
  });

  test.after(() => {
    if (server) server.kill();
  });

  test('faqat HOST (127.0.0.1) da tinglaydi va buni logga yozadi', () => {
    assert.match(log, /serverdagi nusxa/);
  });

  test('sahifalar ochiladi', async () => {
    for (const p of ['/', '/ru/', '/privacy']) {
      const r = await fetch(base + p);
      assert.equal(r.status, 200, p);
    }
  });

  for (const f of ['telegram', 'telegram-setup', 'kochirish']) {
    test(`/.netlify/functions/${f} o‘chiq (Telegram webhook hostingda qoladi)`, async () => {
      for (const method of ['GET', 'POST']) {
        const r = await fetch(`${base}/.netlify/functions/${f}`, { method, body: method === 'POST' ? '{}' : undefined });
        assert.equal(r.status, 404, `${method} ${f}`);
      }
    });
  }

  test('buyurtma funksiyasi ishlaydi (kalitsiz — «Server sozlanmagan», 404 emas)', async () => {
    const r = await fetch(`${base}/.netlify/functions/order`, { method: 'POST', body: '{}' });
    assert.equal(r.status, 500);
  });

  for (const p of ['/server/sozlash.sh', '/server/joylash.sh', '/server/known_hosts', '/.env']) {
    test(`${p} tashqariga berilmaydi`, async () => {
      assert.equal((await fetch(base + p)).status, 404);
    });
  }
});

// ---------- Bo'sh baza: menyu hozirgi suvlar bilan, ruscha nomlari bilan ----------

test('bo‘sh bazaga yoziladigan menyu = sahifadagi hozirgi suvlar va 0.5L ichimlik, ruscha nom va tavsif bilan', () => {
  const { MENU_SEED, ICHIMLIK_SEED, ruTarjima } = require('../netlify/lib/db')._test;
  const html = oqi('index.html');
  // index.html dagi standart menyu: '5':{name:'5 L ichimlik suvi',label:T.n5,price:7000}
  const sahifa = [...html.matchAll(/'(\d+)':\{name:'([^']+)',label:T\.n\d+,price:(\d+)\}/g)].map((m) => ({ nomi: m[2], narx: Number(m[3]) }));
  assert.equal(sahifa.length, 3, 'index.html dagi standart menyu topilmadi');
  const suvlar = MENU_SEED.filter((m) => m !== ICHIMLIK_SEED);
  assert.deepEqual(
    suvlar.map((m) => ({ nomi: m.nomi, narx: m.narx })).sort((a, b) => a.narx - b.narx),
    sahifa.sort((a, b) => a.narx - b.narx),
  );
  for (const m of suvlar) {
    const t = ruTarjima(m);
    assert.match(t.nomi_ru || '', /^Питьевая вода \d+ л$/, m.nomi);
    assert.equal(t.tavsif_ru, 'Питьевая вода в бутылях', m.nomi);
  }

  // 0.5L ichimlik: o'z guruhida (sahifa unga apelsinli ichimlik rasmini qo'yadi), ruscha nomi va tavsifi bor.
  assert.ok(MENU_SEED.includes(ICHIMLIK_SEED));
  assert.equal(ICHIMLIK_SEED.toifa, '0.5L ichimliklar');
  assert.ok(html.includes("lit==='0.5'?'drink-photo'"), 'sahifa 0.5L guruhiga ichimlik rasmini qo‘yadi');
  const t = ruTarjima(ICHIMLIK_SEED);
  assert.equal(t.nomi_ru, 'Прохладительный напиток');
  assert.equal(t.tavsif_ru, 'Апельсиновый газированный напиток 0,5 л');
});

test('ichimlik ilgari to‘ldirilgan bazaga bir marta qo‘shiladi (hostingdagi ichimlik takrorlanmaydi)', () => {
  const db = oqi('netlify/lib/db.js');
  assert.match(db, /select 1 from \$\{QOSHIMCHA\} where nom = \$1`, \['ichimlik-0\.5'\]/, 'bir martalik belgi');
  assert.match(db, /where toifa = \$1 or nomi ilike '%yaxna%' or nomi ilike '%yahna%'/, 'ichimlik bor bo‘lsa qo‘shilmaydi');
  assert.ok(db.includes('on conflict (nomi) do nothing'));
});

// ---------- server/sozlash.sh va server/joylash.sh ----------

for (const f of ['server/sozlash.sh', 'server/joylash.sh', 'server/ochirish.sh']) {
  test(`${f}: bash sintaksisi to‘g‘ri, set -Eeuo pipefail, kalitlar ekranga chiqmaydi`, () => {
    const r = spawnSync('bash', ['-n', path.join(ROOT, f)], { encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
    const s = oqi(f);
    assert.match(s, /^set -Eeuo pipefail$/m);
    assert.doesNotMatch(s, /^\s*set -[a-z]*x/m, 'set -x kalitlarni logga chiqaradi');
    // Yagona istisno — parol psql'ning kirishiga (stdin) beriladi: «ALTER ROLE … PASSWORD '%s'» va quvur psql'ga.
    const qatorlar = s.split('\n').filter((q) => /(echo|printf)[^\n]*\$\{?(TG_TOKEN|TG_CHAT|parol)\b/.test(q));
    assert.deepEqual(qatorlar.filter((q) => !q.includes("PASSWORD '%s'")), [], 'kalit qiymati ekranga chiqmasin');
    if (qatorlar.length) assert.match(s, /PASSWORD '%s'[\s\S]{0,800}\} \| \(cd \/ && runuser -u postgres -- psql/);
  });

  test(`${f}: shellcheck (o‘rnatilgan bo‘lsa)`, (t) => {
    const r = spawnSync('shellcheck', ['-s', 'bash', path.join(ROOT, f)], { encoding: 'utf8' });
    if (r.error) return t.skip('shellcheck o‘rnatilmagan');
    assert.equal(r.status, 0, r.stdout);
  });
}

test('sozlash.sh: firewall — 22-port ufw yoqilishidan oldin ochiladi, chiquvchi cheklanmaydi', () => {
  const s = SOZLASH;
  const allow22 = s.indexOf('ufw allow 22/tcp');
  const enable = s.indexOf('ufw --force enable');
  assert.ok(allow22 > 0 && enable > allow22, 'ufw allow 22/tcp — ufw --force enable dan oldin');
  assert.ok(s.indexOf("topil -E '^ufw allow 22/tcp") < enable, 'yoqishdan oldin 22-port qoidasi tekshiriladi');
  for (const q of ['ufw default deny incoming', 'ufw default allow outgoing', 'ufw allow 80/tcp', 'ufw allow 443/tcp']) {
    assert.ok(s.includes(q), q);
  }
  assert.doesNotMatch(s, /ufw[^\n]*18789/, 'OpenClaw porti tashqariga ochilmaydi');
  assert.doesNotMatch(s, /ufw (--force )?reset/);
});

test('sozlash.sh: SSH — parol o‘chiriladi, authorized_keys o‘zgartirilmaydi', () => {
  const s = SOZLASH;
  assert.match(s, /^PasswordAuthentication no$/m);
  assert.match(s, /^KbdInteractiveAuthentication no$/m);
  assert.ok(s.includes('sshd -t'), 'sshd sozlamasi qo‘llashdan oldin tekshiriladi');
  assert.doesNotMatch(s, /(>|>>|tee|rm|sed -i|mv)[^\n]*authorized_keys/, 'authorized_keys ga yozilmaydi');
});

test('sozlash.sh: Node.js — tizimdagi 22+ qayta o‘rnatilmaydi, OpenClaw Node.js’iga tegilmaydi', () => {
  const s = SOZLASH;
  assert.match(s, /^NODE_MAJOR=22$/m);
  assert.doesNotMatch(s, /apt(-get)? (install|remove|purge)[^\n]*\bnodejs\b/, 'tizimdagi nodejs paketi o‘rnatilmaydi/o‘chirilmaydi');
  assert.doesNotMatch(s, /nodesource|\bnvm\b|npm (install|i) -g/);
  assert.match(s, /NODE_SHAXSIY=\/opt\/akvalife-node$/m, 'kerak bo‘lsa — alohida papkaga');
  assert.ok(s.includes('sha256sum -c'), 'yuklangan Node.js nazorat summasi tekshiriladi');
  assert.match(s, /Package-Blacklist[\s\S]*"nodejs\\\$"/, 'avtomatik yangilanish nodejs’ga tegmaydi');
  assert.ok(s.includes('apt-mark hold'), 'tizim yangilanganda nodejs yangilanmaydi');
});

test('sozlash.sh: PostgreSQL — tasodifiy parol faqat .env ga, kam xotira sozlamalari', () => {
  const s = SOZLASH;
  assert.ok(s.includes('/dev/urandom'), 'parol serverda tasodifiy yaratiladi');
  assert.match(s, /PGPASSWORD=\$parol/);
  assert.match(s, /^shared_buffers = 128MB$/m);
  assert.match(s, /^max_connections = 20$/m);
  assert.match(s, /^listen_addresses = 'localhost'$/m);
  assert.doesNotMatch(s, /psql[^\n]*(-c|-v)[^\n]*\$parol/, 'parol psql buyruq qatoriga yozilmaydi');
  assert.doesNotMatch(s, /ADMIN_PAROL/, 'ADMIN_PAROL berilmaydi — admin panel yopiq');
});

test('sozlash.sh: .env faqat sayt foydalanuvchisiga, kod /srv/akvalife da', () => {
  const s = SOZLASH;
  assert.match(s, /^KOD=\/srv\/akvalife$/m);
  assert.match(s, /^ENV_FAYL="\$KOD\/.env"$/m);
  assert.ok(s.includes('chmod 600 "$ENV_FAYL"'));
  assert.ok(s.includes('chown "$ILOVA:$ILOVA" "$vaqt"'));
  assert.ok(s.includes('--shell /usr/sbin/nologin'));
});

test('sozlash.sh: systemd xizmati «akvalife» — o‘zi qayta ishga tushadi, server nusxasi belgisi bilan', () => {
  const s = SOZLASH;
  for (const q of ['Restart=always', 'WantedBy=multi-user.target', 'User=$ILOVA', 'EnvironmentFile=$ENV_FAYL', 'SAYT_NUSXA=server', 'HOST=127.0.0.1', 'systemctl enable "$ILOVA"']) {
    assert.ok(s.includes(q), q);
  }
});

test('sozlash.sh: port tekshiruvi o‘z xizmatimizni (cgroup bo‘yicha) «band» demaydi', () => {
  assert.ok(SOZLASH.includes('"/$ILOVA.service" "/proc/$pid/cgroup"'));
  assert.doesNotMatch(SOZLASH, /grep -v '"node"'/, 'jarayon nomi bo‘yicha emas (Node.js 24 da nom boshqacha)');
});

test('sozlash.sh: Caddy — server.akvalife.uz, X-Robots-Tag: noindex, avtomatik SSL', () => {
  const s = SOZLASH;
  assert.match(s, /^DOMEN="\$\{DOMEN:-server\.akvalife\.uz\}"$/m);
  assert.match(s, /X-Robots-Tag "noindex"/);
  assert.match(s, /reverse_proxy 127\.0\.0\.1:\$PORT/);
  assert.ok(s.includes('caddy validate'), 'sozlama qo‘llashdan oldin tekshiriladi');
  assert.doesNotMatch(s, /tls internal|auto_https off/);
});

test('joylash.sh: npm ci faqat kerakli paketlar, ishlamasa avvalgi versiya qaytariladi', () => {
  assert.ok(JOYLASH.includes('ci --omit=dev --ignore-scripts'));
  assert.ok(JOYLASH.includes('mv -T "$OLDINGI" "$KOD"'), 'avvalgi versiyani qaytarish');
  assert.ok(JOYLASH.includes('/.netlify/functions/menyu'), 'menyu ham tekshiriladi');
});

test('ochirish.sh: OpenClaw, firewall va SSH’ga tegmaydi, bazadan oldin nusxa oladi', () => {
  const s = oqi('server/ochirish.sh');
  // Izohlar va ekranga chiqadigan xabarlarsiz — faqat buyruqlar.
  const kod = s.split('\n').filter((q) => !/^\s*(#|printf |ok )/.test(q)).join('\n');
  assert.doesNotMatch(kod, /openclaw|18789|\bufw\b|sshd_config|authorized_keys|apt(-get)? (remove|purge)/i);
  assert.ok(kod.indexOf('pg_dump') > 0 && kod.indexOf('pg_dump') < kod.indexOf('dropdb'), 'bazadan oldin nusxa');
});

test('«Serverga joylash»: o‘chirish faqat OCHIRISH yozilganda', () => {
  assert.match(WF, /ochirish:\n\s+description:/);
  assert.ok(WF.includes('elif [ "$OCHIRISH" = "OCHIRISH" ]; then'));
  assert.ok(WF.includes("if: steps.bor.outputs.amal == 'ochirish'"));
  assert.ok(WF.includes('< server/ochirish.sh'));
});

// ---------- Workflow'lar ----------

test('«Serverga joylash»: qachon ishlaydi va qaysi sirlar', () => {
  assert.match(WF, /^name: Serverga joylash$/m);
  assert.match(WF, /push:\n\s+branches: \[main\]/);
  assert.match(WF, /workflow_dispatch:/);
  for (const k of ['secrets.SERVER_HOST', 'secrets.SERVER_SSH_KEY', 'secrets.TELEGRAM_BOT_TOKEN', 'secrets.TELEGRAM_CHAT_ID']) {
    assert.ok(WF.includes(k), k);
  }
  assert.ok(WF.includes("::warning::SERVER_HOST yoki SERVER_SSH_KEY"), 'SERVER_HOST yo‘q bo‘lsa — faqat ogohlantirish');
  assert.match(WF, /if \[ -z "\$HOST" \] \|\| \[ -z "\$KEY" \]; then[\s\S]*?echo "bor=false"/);
});

test('«Serverga joylash»: qadamlar tartibi', () => {
  const tartib = ['npm test', 'node scripts/ru.js --check', 'git archive', 'akvalife-joylash/server/sozlash.sh', 'joylash.sh" tayyorla', 'joylash.sh" almashtir', 'scripts/tekshir.js "$SERVER_URL" --toliq'];
  let oldingi = -1;
  for (const q of tartib) {
    const i = WF.indexOf(q);
    assert.ok(i > oldingi, `«${q}» tartibda emas yoki yo‘q`);
    oldingi = i;
  }
  for (const yoq of ['.github', 'test', 'scripts', 'server/known_hosts']) {
    assert.ok(WF.includes(`':(exclude)${yoq}'`), `${yoq} serverga yuborilmaydi`);
  }
});

test('«Serverga joylash»: SSH barmoq izi saqlanadi va tekshiriladi, kalitlar buyruq qatorida emas', () => {
  assert.ok(WF.includes('StrictHostKeyChecking yes'));
  assert.ok(WF.includes('HostKeyAlias akvalife-server'));
  assert.ok(WF.includes('server/known_hosts'));
  assert.ok(WF.includes('ssh-keyscan'));
  assert.doesNotMatch(WF, /StrictHostKeyChecking (no|accept-new)/);
  // Telegram kalitlari serverga faqat stdin orqali.
  assert.match(WF, /printf '%s\\n%s\\n' "\$TG_TOKEN" "\$TG_CHAT" \\\n\s+\| ssh akvalife/);
});

test('«Serverga joylash»: Telegram xabarlari', () => {
  assert.ok(WF.includes("🖥 Server yangilandi\\n%s\\n%s\\n%s' \"$NOMI\" \"$SERVER_URL\""));
  assert.ok(WF.includes('❌ Serverga joylash ishlamadi'));
  assert.ok(WF.includes('Sabab: %s'));
});

test('«Avtomatik Merj» va qaytarish «Serverga joylash»ni ham ishga tushiradi', () => {
  assert.ok(oqi('.github/workflows/avtomatik-merj.yml').includes('actions/workflows/deploy-server.yml/dispatches'));
  assert.ok(oqi('.github/workflows/deploy-hosting.yml').includes('actions/workflows/deploy-server.yml/dispatches'));
});

test('«Sayt nazorati» server.akvalife.uz ni ham tekshiradi, xabarda sayt nomi bor', () => {
  const s = oqi('.github/workflows/sayt-nazorati.yml');
  assert.ok(s.includes("https://server.akvalife.uz"));
  assert.match(s, /- nom: Hosting/);
  assert.match(s, /- nom: Server/);
  assert.ok(s.includes("🔴 Sayt ochilmayapti — %s"));
  assert.ok(s.includes("🟢 Sayt yana ishlayapti — %s"));
});
