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

test('«Tumanlar bo‘limlari»: har ikki tilda bo‘limlar va ish vaqti 10:00–23:00', async () => {
  const uz = (await get('/')).body;
  const sec = (h) => h.slice(h.indexOf('id="tumanlar"'), h.indexOf('id="aloqa"'));
  assert.ok(uz.includes('id="tumanlar"'), 'id="tumanlar" yo‘q');
  const u = sec(uz);
  assert.ok(u.includes('Tumanlar bo‘limlari'));
  assert.ok(u.includes('har kuni <b>10:00 dan 23:00 gacha</b> ishlaydi'));
  for (const t of ['<h3>Denov</h3>', '<h3>Termiz</h3>']) assert.ok(u.includes(t), t);
  assert.equal((u.match(/Har kuni 10:00–23:00/g) || []).length, 2, 'har bir bo‘limda ish vaqti');

  const r = sec((await get('/ru/')).body);
  assert.ok(r.includes('Районные отделения'));
  assert.ok(r.includes('ежедневно с 10:00 до 23:00'));
  for (const t of ['<h3>Денау</h3>', '<h3>Термез</h3>']) assert.ok(r.includes(t), t);
  assert.equal((r.match(/Ежедневно 10:00–23:00/g) || []).length, 2);
  assert.equal((r.match(/Открыть на карте/g) || []).length, 2);
});

test('«0.5L ichimliklar» guruhi: filtr tugmasi ikki tilda va o‘z rasmi bor', async () => {
  const uz = (await get('/')).body;
  assert.ok(uz.includes('data-filter="0.5">0.5L ichimliklar</button>'));
  assert.match(uz, /\.drink-photo\{[^}]*url\("data:image\/svg\+xml,[^"#]+"\)/, 'ichimlik rasmi (SVG, # siz) yo‘q');
  assert.ok(uz.includes("lit==='0.5'?'drink-photo'"), 'kartochka ichimlik rasmini tanlamaydi');
  assert.ok(uz.includes('0\\.5L ichimliklar'), 'menyu toifasi skriptda ruxsat etilmagan');
  const ru = (await get('/ru/')).body;
  assert.ok(ru.includes('data-filter="0.5">Напитки 0,5 л</button>'));
  assert.ok(ru.includes('"photoIchimlik": "Апельсиновый газированный напиток 0,5 л"'));
});
