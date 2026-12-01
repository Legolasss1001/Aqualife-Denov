// server.js ni bazasiz va Telegram'siz ishga tushirib, sahifalarni tekshiradi.
// Muhit o'zgaruvchilari noldan beriladi: CI yoki kompyuterdagi haqiqiy kalitlar serverga o'tmaydi.
// PG* qiymatlari faqat /admin kirish sahifasi ochilishi uchun (u bazaga murojaat qilmaydi);
// PGHOST/PGPORT hech narsa tinglamaydigan manzilga qaratilgan — haqiqiy bazaga ulanish imkonsiz.

'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const net = require('node:net');
const path = require('node:path');
const { SAHIFALAR } = require('../scripts/tekshir');

const ROOT = path.join(__dirname, '..');
const METRIKA = '114808462';
let server;
let base;
let log = '';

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

async function get(p) {
  const res = await fetch(base + p, { redirect: 'manual' });
  return { status: res.status, headers: res.headers, body: await res.text() };
}

test.before(async () => {
  const port = await freePort();
  base = `http://127.0.0.1:${port}`;
  server = spawn(process.execPath, ['server.js'], {
    cwd: ROOT,
    env: {
      PATH: process.env.PATH,
      PORT: String(port),
      PGDATABASE: 'test_yoq',
      PGHOST: '127.0.0.1',
      PGPORT: '9',
      PGUSER: 'test',
      PGPASSWORD: 'test',
      ADMIN_PAROL: 'faqat-test-uchun-parol',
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

const OCHIQ = ['/', '/ru/', '/ru', '/privacy', '/privacy.html', '/ru/privacy'];

for (const p of OCHIQ) {
  test(`${p} ochiladi: Metrika, hreflang, canonical bor`, async () => {
    const r = await get(p);
    assert.equal(r.status, 200, `${p}: ${r.status}`);
    assert.match(r.headers.get('content-type'), /text\/html/);
    assert.ok(r.body.includes('https://mc.yandex.ru/metrika/tag.js'), 'Metrika tag.js yo‘q');
    assert.ok(r.body.includes(`ym(${METRIKA}, "init"`), 'Metrika init yo‘q');
    assert.ok(r.body.includes(`https://mc.yandex.ru/watch/${METRIKA}`), 'Metrika noscript yo‘q');
    for (const lang of ['uz', 'ru', 'x-default']) {
      assert.match(r.body, new RegExp(`<link rel="alternate" hreflang="${lang}" href="https://[^"]+">`), `hreflang=${lang} yo‘q`);
    }
    assert.match(r.body, /<link rel="canonical" href="https:\/\/[^"]+">/);
  });
}

test('bosh sahifa (uz): asosiy bo‘limlar, til tugmasi, buyurtma formasi', async () => {
  const { body } = await get('/');
  assert.ok(body.includes('<html lang="uz">'));
  for (const id of ['biz-haqimizda', 'mahsulotlar', 'savat', 'afzalliklar', 'aloqa', 'orderModal', 'orderForm']) {
    assert.ok(body.includes(`id="${id}"`), `id="${id}" yo‘q`);
  }
  assert.ok(body.includes('data-lang="uz" class="on" aria-current="page">UZ</a>'));
  assert.ok(body.includes('href="/ru/" hreflang="ru" lang="ru" data-lang="ru">RU</a>'));
  assert.equal((body.match(/class="ym-disable-keys"/g) || []).length, 3, 'ism, telefon, izoh maydonlarida ym-disable-keys');
  assert.ok(body.includes("'reachGoal','buyurtma'"), 'Metrika «buyurtma» maqsadi yo‘q');
  assert.ok(body.includes('href="/privacy.html"'));
});

test('ruscha sahifa: lang=ru, ruscha matn, ruscha T obyekti, o‘zbekcha qoldiq yo‘q', async () => {
  const { body } = await get('/ru/');
  assert.ok(body.includes('<html lang="ru">'));
  for (const id of ['biz-haqimizda', 'mahsulotlar', 'savat', 'afzalliklar', 'aloqa', 'orderForm']) {
    assert.ok(body.includes(`id="${id}"`), `id="${id}" yo‘q`);
  }
  assert.ok(body.includes('Продукция и цены'));
  assert.ok(body.includes('"lang": "ru"'), 'T obyekti ruscha emas');
  assert.ok(body.includes('data-lang="ru" class="on" aria-current="page">RU</a>'));
  assert.ok(body.includes('href="/ru/privacy"'));
  assert.ok(!body.includes('uz-only'), 'faqat o‘zbekcha sahifadagi skript ruschada qolmasin');
  // Ko'rinadigan matn va atributlarda o'zbekcha apostrof (‘ ’) bo'lmasligi kerak.
  const visible = body
    .replace(/<style[\s\S]*?<\/style>/g, '')
    .replace(/<script[\s\S]*?<\/script>/g, '')
    .replace(/data:[^"')]+/g, '');
  const qoldiq = visible.match(/[^<>"]*[‘’][^<>"]*/g);
  assert.equal(qoldiq, null, `ruscha sahifada o‘zbekcha matn qolgan: ${qoldiq && qoldiq.slice(0, 5).join(' | ')}`);
});

test('maxfiylik sahifalarida Yandex Metrika bo‘limi bor', async () => {
  assert.ok((await get('/privacy')).body.includes('Yandex Metrika (sayt statistikasi)'));
  const ru = (await get('/ru/privacy')).body;
  assert.ok(ru.includes('<html lang="ru">'));
  assert.ok(ru.includes('Яндекс Метрика (статистика сайта)'));
});

test('joylashdan keyingi tekshiruv kutadigan matnlar lokal sahifalarda bor (scripts/tekshir.js)', async () => {
  for (const s of SAHIFALAR) {
    const r = await get(s.yol);
    assert.equal(r.status, 200, s.yol);
    for (const m of s.bor) assert.ok(r.body.includes(m), `${s.yol}: «${m}» yo‘q — scripts/tekshir.js va sahifa mos emas`);
  }
});

test('/admin ochiladi (kirish sahifasi), Metrikasiz va indekslanmaydi', async () => {
  const r = await get('/admin');
  assert.equal(r.status, 200, log);
  assert.ok(r.body.includes('Aqualife — admin'));
  assert.ok(r.body.includes('name="parol"'));
  assert.ok(!r.body.includes('mc.yandex.ru'), 'admin sahifada Metrika bo‘lmasin');
  assert.match(r.headers.get('x-robots-tag') || '', /noindex/);
});

for (const p of ['/til/ru.js', '/scripts/tekshir.js', '/test/sahifalar.test.js', '/netlify/lib/db.js', '/package.json', '/server.js', '/.github/workflows/tekshiruv.yml']) {
  test(`${p} tashqariga berilmaydi`, async () => {
    assert.equal((await get(p)).status, 404);
  });
}
