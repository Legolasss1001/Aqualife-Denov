// Buyurtma funksiyasi (netlify/functions/order.js) testlari.
// Haqiqiy Telegram'ga yozilmaydi: global fetch almashtirilgan, faqat soxta token manziliga "javob" beradi,
// boshqa har qanday tarmoq so'rovi xato bilan tugaydi. Haqiqiy bazaga ulanilmaydi: PG*/SUPABASE_*
// o'chirilgan, "hosting" holati uchun esa netlify/lib/db.js o'rniga soxta modul qo'yiladi.

'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');

for (const k of Object.keys(process.env)) {
  if (/^(PG|SUPABASE_|TELEGRAM_|Telegram_|SAYT_NUSXA)/.test(k)) delete process.env[k];
}
process.env.TELEGRAM_BOT_TOKEN = 'test-token';
process.env.TELEGRAM_CHAT_ID = '1';

const TG_URL = 'https://api.telegram.org/bottest-token/sendMessage';
const sent = [];
global.fetch = async (url, opts) => {
  if (String(url) !== TG_URL) throw new Error(`Testda tarmoq taqiqlangan: ${url}`);
  sent.push(JSON.parse(opts.body).text);
  return new Response(JSON.stringify({ ok: true }), { status: 200 });
};

const ORDER = path.join(__dirname, '..', 'netlify', 'functions', 'order.js');
const DB = path.join(__dirname, '..', 'netlify', 'lib', 'db.js');

// fakeDb berilsa — "hosting" (PostgreSQL) holati, aks holda Netlify holati (standart 3 ta suv).
function loadOrder(fakeDb) {
  delete require.cache[ORDER];
  delete require.cache[DB];
  if (fakeDb) require.cache[DB] = { id: DB, filename: DB, loaded: true, exports: fakeDb };
  return require(ORDER).handler;
}

let ipN = 0;
function call(handler, data, { method = 'POST' } = {}) {
  ipN++;
  const body = {
    name: 'Alisher',
    phone: '+998 90 123 45 67',
    note: 'Denov',
    consent: true,
    website: '',
    elapsed: 5000,
    ...data,
  };
  return handler({
    httpMethod: method,
    headers: { 'x-forwarded-for': `10.0.${Math.floor(ipN / 250)}.${ipN % 250}` },
    body: JSON.stringify(body),
    isBase64Encoded: false,
  }).then((r) => ({ status: r.statusCode, data: JSON.parse(r.body) }));
}

const item19 = { id: '19', name: '19 L ichimlik suvi', price: 12000, qty: 2 };

test.beforeEach(() => {
  sent.length = 0;
});

// ---------- Netlify holati (bazasiz) ----------

test('to‘g‘ri buyurtma qabul qilinadi va Telegram’ga (soxta) yuboriladi', async () => {
  const h = loadOrder();
  const r = await call(h, { items: [item19] });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal(sent.length, 1);
  assert.match(sent[0], /19 L ichimlik suvi — 2 dona × 12 000 so‘m = 24 000 so‘m/);
  assert.match(sent[0], /Jami summa: 24 000 so‘m/);
  assert.doesNotMatch(sent[0], /🌐 RU/);
});

test('serverdagi nusxadan (SAYT_NUSXA=server) kelgan buyurtmada «🖥 Server» qatori bor', async () => {
  const h = loadOrder();
  process.env.SAYT_NUSXA = 'server';
  try {
    const r = await call(h, { items: [item19], til: 'ru' });
    assert.equal(r.status, 200);
  } finally {
    delete process.env.SAYT_NUSXA;
  }
  assert.match(sent[0], /^🆕 Yangi buyurtma \(Aqualife-Denov\)\n🖥 Server\n🌐 RU\n/);
});

test('hostingdagi buyurtmada «🖥 Server» qatori yo‘q', async () => {
  const r = await call(loadOrder(), { items: [item19] });
  assert.equal(r.status, 200);
  assert.doesNotMatch(sent[0], /🖥 Server/);
});

test('ruscha sahifadan kelgan buyurtmada «🌐 RU» qatori bor, xabar o‘zbekcha', async () => {
  const h = loadOrder();
  const r = await call(h, { items: [item19], til: 'ru', filial: 3 });
  assert.equal(r.status, 200);
  assert.match(sent[0], /^🆕 Yangi buyurtma \(Aqualife-Denov\)\n🌐 RU\n🪑 Filial 3\n/);
});

const RAD = [
  ['bo‘sh ism', { name: '', items: [item19] }],
  ['faqat bo‘shliqlardan iborat ism', { name: '   ', items: [item19] }],
  ['1 harfli ism', { name: 'A', items: [item19] }],
  ['juda uzun ism', { name: 'A'.repeat(61), items: [item19] }],
  ['noto‘g‘ri telefon (qisqa)', { phone: '12345', items: [item19] }],
  ['noto‘g‘ri telefon (harflar)', { phone: '+998 90 abc 45 67', items: [item19] }],
  ['noto‘g‘ri telefon (boshqa davlat)', { phone: '+1 555 123 4567', items: [item19] }],
  ['rozilik yo‘q', { consent: false, items: [item19] }],
  ['bo‘sh savat', { items: [] }],
  ['menyuda yo‘q suv', { items: [{ id: '20', name: '20 L ichimlik suvi', price: 1000, qty: 1 }] }],
  ['«constructor» nomli soxta suv', { items: [{ id: 'constructor', name: 'x', qty: 1 }] }],
  ['«__proto__» nomli soxta suv', { items: [{ id: '__proto__', name: 'x', qty: 1 }] }],
  ['nol dona', { items: [{ ...item19, qty: 0 }] }],
  ['101 dona', { items: [{ ...item19, qty: 101 }] }],
  ['kasr son', { items: [{ ...item19, qty: 1.5 }] }],
  ['bir suv ikki marta', { items: [item19, item19] }],
  ['yashirin maydon to‘ldirilgan (spam)', { website: 'http://spam', items: [item19] }],
  ['juda tez yuborilgan (spam)', { elapsed: 500, items: [item19] }],
  ['noto‘g‘ri filial', { filial: 100, items: [item19] }],
];
for (const [nom, data] of RAD) {
  test(`rad etiladi: ${nom}`, async () => {
    const r = await call(loadOrder(), data);
    assert.equal(r.status, 400, JSON.stringify(r.data));
    assert.equal(r.data.ok, false);
    assert.equal(sent.length, 0, 'Telegram’ga yuborilmasligi kerak');
  });
}

test('rad etiladi: o‘zgartirilgan narx (Netlify holati)', async () => {
  const r = await call(loadOrder(), { items: [{ ...item19, price: 1000 }] });
  assert.equal(r.status, 409);
  assert.equal(sent.length, 0);
});

test('faqat POST qabul qilinadi', async () => {
  const r = await call(loadOrder(), { items: [item19] }, { method: 'GET' });
  assert.equal(r.status, 405);
  assert.equal(sent.length, 0);
});

// ---------- Hosting holati (soxta baza) ----------

function fakeDb({ menu, menuError } = {}) {
  const saved = [];
  return {
    saved,
    usingPostgres: true,
    getMenu: async () => {
      if (menuError) throw new Error('baza javob bermadi (test)');
      return menu;
    },
    saveOrder: async (row) => {
      saved.push(row);
      return true;
    },
  };
}
const MENU = [
  { id: 1, nomi: '5 L ichimlik suvi', narx: 7000, mavjud: true },
  { id: 2, nomi: '19 L ichimlik suvi', narx: 13000, mavjud: true },
  { id: 3, nomi: '10 L ichimlik suvi', narx: 11000, mavjud: false },
];

test('hosting: narx bazadagi menyudan, buyurtma tili va filial bazaga yoziladi', async () => {
  const db = fakeDb({ menu: MENU });
  const r = await call(loadOrder(db), { items: [{ id: 'm2', name: '19 L ichimlik suvi', price: 13000, qty: 1 }], til: 'ru', filial: 5 });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal(db.saved.length, 1);
  assert.equal(db.saved[0].jami, 13000);
  assert.equal(db.saved[0].til, 'ru');
  assert.equal(db.saved[0].filial, 5);
  assert.match(sent[0], /🌐 RU/);
});

test('hosting: o‘zbekcha sahifa buyurtmasi til=uz', async () => {
  const db = fakeDb({ menu: MENU });
  const r = await call(loadOrder(db), { items: [{ id: 'm1', name: '5 L ichimlik suvi', price: 7000, qty: 1 }], til: 'xx' });
  assert.equal(r.status, 200);
  assert.equal(db.saved[0].til, 'uz');
});

for (const [nom, it, status] of [
  ['menyuda yo‘q suv', { id: 'm9', name: '20 L ichimlik suvi', price: 1000, qty: 1 }, 400],
  ['ruscha nom bilan (server o‘zbekcha nom kutadi)', { id: 'm2', name: 'Питьевая вода 19 л', price: 13000, qty: 1 }, 400],
  ['tugagan suv', { id: 'm3', name: '10 L ichimlik suvi', price: 11000, qty: 1 }, 400],
  ['o‘zgartirilgan narx', { id: 'm2', name: '19 L ichimlik suvi', price: 1, qty: 1 }, 409],
]) {
  test(`hosting: rad etiladi — ${nom}`, async () => {
    const db = fakeDb({ menu: MENU });
    const r = await call(loadOrder(db), { items: [it] });
    assert.equal(r.status, status, JSON.stringify(r.data));
    assert.equal(db.saved.length, 0);
    assert.equal(sent.length, 0);
  });
}

test('hosting: baza javob bermasa buyurtma baribir yuboriladi, xabarda ogohlantirish bor', async () => {
  const db = fakeDb({ menuError: true });
  const r = await call(loadOrder(db), { items: [{ id: 'm2', name: '19 L ichimlik suvi', price: 13000, qty: 1 }] });
  assert.equal(r.status, 200);
  assert.match(sent[0], /⚠️ Narxlar tekshirilmadi/);
});
