// Buyurtmalar va menyu bazasi bilan ishlovchi umumiy modul (order, telegram, kochirish, zaxira, menyu, admin uchun).
// Menyu ("menyu" jadvali) va buyurtmalardagi "filial", "til" ustunlari faqat hostingdagi PostgreSQL'da bor.
// netlify/functions ichida emas — aks holda Netlify uni alohida funksiya qilib qo'yadi.
//
// Qaysi baza ishlatiladi:
//   - PGDATABASE bor va "pg" paketi o'rnatilgan bo'lsa — hostingdagi PostgreSQL.
//     Ulanish standart muhit o'zgaruvchilaridan: PGHOST (bo'lmasa localhost), PGPORT,
//     PGDATABASE, PGUSER, PGPASSWORD — ularni "pg" o'zi o'qiydi.
//   - Aks holda (masalan Netlify'da) — Supabase REST: SUPABASE_URL, SUPABASE_SECRET_KEY.
//
// Barcha SQL so'rovlar parametrli ($1, $2 ...) — matn so'rov ichiga qo'shilmaydi.

'use strict';

const TABLE = 'buyurtmalar';
const MENU = 'menyu';
const ICHIMLIKLAR = '0.5L ichimliklar';
const TOIFALAR = ['5L suvlar', '10L suvlar', '19L suvlar', ICHIMLIKLAR];
const TOIFA_CHECK = `check (toifa in (${TOIFALAR.map((t) => `'${t}'`).join(', ')}))`;
const BELGILAR = ['Xit', 'Firma'];
const MENU_CACHE_MS = 60 * 1000;
const PAGE = 1000;
const SUPABASE_TIMEOUT = 8000;

let pg = null;
let pgMissing = false;
if (process.env.PGDATABASE) {
  try {
    pg = require('pg');
  } catch {
    pgMissing = true;
  }
}

const usingPostgres = !!pg;

// Bitta qator log — parol va manzil yozilmaydi.
if (usingPostgres) console.log('Baza: hostingdagi PostgreSQL');
else if (pgMissing) console.log('Baza: Supabase (PGDATABASE bor, lekin "pg" paketi o‘rnatilmagan)');
else console.log('Baza: Supabase');

// ---------- PostgreSQL ----------

let pool = null;
let tableReady = null;

function getPool() {
  if (!pool) {
    pool = new pg.Pool({
      host: process.env.PGHOST || 'localhost',
      max: 3,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 5000,
      statement_timeout: 15000,
    });
    // Bo'sh turgan ulanishdagi xato jarayonni to'xtatib qo'ymasin.
    pool.on('error', (err) => console.error('PostgreSQL ulanish xatosi:', err.message));
  }
  return pool;
}

const CREATE_TABLE = `
create table if not exists ${TABLE} (
  id         bigint generated always as identity primary key,
  yaratilgan timestamptz not null default now(),
  ism        text    not null,
  telefon    text    not null,
  izoh       text,
  suvlar     jsonb   not null,
  jami       integer not null check (jami >= 0),
  holat      text    default 'yangi',
  rozilik    boolean not null check (rozilik)
)`;

const ADD_FILIAL = `alter table ${TABLE} add column if not exists filial smallint check (filial between 1 and 99)`;
const ADD_TIL = `alter table ${TABLE} add column if not exists til text check (til in ('uz', 'ru'))`;

const CREATE_MENU = `
create table if not exists ${MENU} (
  id          bigint generated always as identity primary key,
  nomi        text    not null unique,
  tavsif      text,
  toifa       text    not null ${TOIFA_CHECK},
  narx        integer not null check (narx >= 0),
  narx_matn   text,
  belgi       text    check (belgi in ('Xit', 'Firma')),
  mavjud      boolean not null default true,
  tartib      integer not null default 0,
  yangilangan timestamptz not null default now()
)`;

// Menyuning ruscha ustunlari (ruscha sahifa /ru uchun). Bo'sh bo'lsa — o'zbekchasi ko'rsatiladi.
const RU_COLS = ['nomi_ru', 'tavsif_ru', 'narx_matn_ru'];
const ADD_MENU_RU = `alter table ${MENU} ${RU_COLS.map((c) => `add column if not exists ${c} text`).join(', ')}`;

// Ruscha ustunlar birinchi marta qo'shilganda hozirgi suvlar uchun til/ru.js dagi lug'at bo'yicha
// tarjimani yozadi (bir marta). Lug'atda yo'q suvlar bo'sh qoladi — ularni admin to'ldiradi.
function ruTarjima(m) {
  let lug;
  try {
    lug = require('../../til/ru').menyu;
  } catch (err) {
    console.error('Menyu tarjimasi: til/ru.js ni o‘qib bo‘lmadi:', err.message);
    return null;
  }
  const nomi = String(m.nomi || '').trim();
  const rule = lug.nomi.find(([re]) => re.test(nomi));
  const tavsif = String(m.tavsif || '').trim();
  return {
    nomi_ru: rule ? nomi.replace(rule[0], rule[1]) : null,
    tavsif_ru: tavsif && Object.prototype.hasOwnProperty.call(lug.tavsif, tavsif) ? lug.tavsif[tavsif] : null,
    narx_matn_ru: m.narx_matn ? lug.narxMatn(String(m.narx_matn).trim()) : null,
  };
}

// «0.5L ichimliklar» guruhidagi standart ichimlik (sahifada apelsinli gazli ichimlik rasmi bilan chiqadi).
const ICHIMLIK_SEED = {
  nomi: 'Yahna ichimlik',
  tavsif: '0,5 litrlik apelsinli gazli ichimlik',
  toifa: ICHIMLIKLAR,
  narx: 15000,
  belgi: null,
  tartib: 4,
};

// Bo'sh bazaga yoziladigan menyu: index.html dagi suvlar (kartochkalar tartibida: 5 L, 19 L, 10 L) va ichimlik.
// Narx matni bo'sh — sahifada narx o'zi «7 000 so'm» ko'rinishida chiqadi (hozirgidek).
const MENU_SEED = [
  { nomi: '5 L ichimlik suvi', tavsif: 'Qadoqlangan ichimlik suvi', toifa: '5L suvlar', narx: 7000, belgi: null, tartib: 1 },
  { nomi: '19 L ichimlik suvi', tavsif: 'Qadoqlangan ichimlik suvi', toifa: '19L suvlar', narx: 12000, belgi: 'Xit', tartib: 2 },
  { nomi: '10 L ichimlik suvi', tavsif: 'Qadoqlangan ichimlik suvi', toifa: '10L suvlar', narx: 11000, belgi: null, tartib: 3 },
  ICHIMLIK_SEED,
];

// Bir martalik menyu qo'shimchalari (bazada belgilanadi — admin keyin o'chirsa, qayta qo'shilmaydi).
const QOSHIMCHA = 'menyu_qoshimchalar';
const CREATE_QOSHIMCHA = `
create table if not exists ${QOSHIMCHA} (
  nom       text primary key,
  qoshilgan timestamptz not null default now()
)`;

// Jadvallarni yaratadi, "filial" ustunini qo'shadi va menyu bo'sh bo'lsa uni to'ldiradi.
// Hammasi bitta tranzaksiyada, advisory lock bilan (ikki jarayon bir vaqtda to'ldirib yubormasligi uchun).
async function setupTables() {
  const client = await getPool().connect();
  try {
    await client.query('begin');
    await client.query('select pg_advisory_xact_lock($1)', [740211]);
    await client.query(CREATE_TABLE);
    await client.query(ADD_FILIAL);
    await client.query(ADD_TIL);
    let ichimlikMoved = [];
    await client.query(CREATE_MENU);
    const { rows } = await client.query(`select count(*)::int as count from ${MENU}`);
    if (Number(rows[0].count) === 0) {
      for (const m of MENU_SEED) {
        await client.query(
          `insert into ${MENU} (nomi, tavsif, toifa, narx, narx_matn, belgi, tartib) values ($1, $2, $3, $4, $5, $6, $7)`,
          [m.nomi, m.tavsif, m.toifa, m.narx, null, m.belgi, m.tartib],
        );
      }
    }
    // «0.5L ichimliklar» toifasi: eski jadvalda toifa cheklovi faqat suvlarni ruxsat etadi — kengaytiriladi.
    // Shu paytda (bir marta) 5L guruhiga qo'yilgan «Yaxna ichimliklar» yangi guruhga o'tkaziladi.
    const toifaDef = await client.query(
      `select pg_get_constraintdef(oid) as def from pg_constraint where conrelid = $1::regclass and conname = 'menyu_toifa_check'`,
      [MENU],
    );
    if (!toifaDef.rowCount || !toifaDef.rows[0].def.includes(ICHIMLIKLAR)) {
      await client.query(`alter table ${MENU} drop constraint if exists menyu_toifa_check`);
      await client.query(`alter table ${MENU} add constraint menyu_toifa_check ${TOIFA_CHECK}`);
      const moved = await client.query(
        `update ${MENU} set toifa = $1, yangilangan = now()
          where toifa = '5L suvlar' and (nomi ilike '%yaxna%' or nomi ilike '%yahna%') returning id, nomi`,
        [ICHIMLIKLAR],
      );
      console.log(`Menyu: «${ICHIMLIKLAR}» toifasi qo'shildi, ${moved.rowCount} ta mahsulot o'tkazildi`);
      ichimlikMoved = moved.rows;
    }
    const ruExists = await client.query(
      `select 1 from information_schema.columns where table_schema = current_schema() and table_name = $1 and column_name = 'nomi_ru'`,
      [MENU],
    );
    if (!ruExists.rowCount) {
      await client.query(ADD_MENU_RU);
      const menu = await client.query(`select id, nomi, tavsif, narx_matn from ${MENU}`);
      let filled = 0;
      for (const m of menu.rows) {
        const t = ruTarjima(m);
        if (!t || (!t.nomi_ru && !t.tavsif_ru && !t.narx_matn_ru)) continue;
        await client.query(
          `update ${MENU} set nomi_ru = $1, tavsif_ru = $2, narx_matn_ru = $3 where id = $4`,
          [t.nomi_ru, t.tavsif_ru, t.narx_matn_ru, m.id],
        );
        filled++;
      }
      console.log(`Menyu: ruscha ustunlar qo'shildi, ${filled} ta suv tarjima qilindi`);
    } else {
      // O'tkazilgan ichimlikning ruscha nomi bo'sh bo'lsa — lug'at bo'yicha (bir marta, shu yerda).
      for (const m of ichimlikMoved) {
        const t = ruTarjima(m);
        if (t && t.nomi_ru) {
          await client.query(`update ${MENU} set nomi_ru = $1 where id = $2 and nomi_ru is null`, [t.nomi_ru, m.id]);
        }
      }
    }

    // 0.5L ichimlik (bir marta): menyuda «0.5L ichimliklar» guruhida ham, «Yaxna/Yahna» nomli ham mahsulot
    // bo'lmasa — standart ichimlik ruscha nomi bilan qo'shiladi. Masalan, ichimlik qo'shilishidan oldin
    // to'ldirilgan bazaga (server). Hostingda ichimlik avvaldan bor — u yerda hech narsa o'zgarmaydi.
    await client.query(CREATE_QOSHIMCHA);
    const belgi = await client.query(`select 1 from ${QOSHIMCHA} where nom = $1`, ['ichimlik-0.5']);
    if (!belgi.rowCount) {
      const bor = await client.query(
        `select 1 from ${MENU} where toifa = $1 or nomi ilike '%yaxna%' or nomi ilike '%yahna%' limit 1`,
        [ICHIMLIKLAR],
      );
      if (!bor.rowCount) {
        const m = ICHIMLIK_SEED;
        const t = ruTarjima(m) || {};
        await client.query(
          `insert into ${MENU} (nomi, tavsif, toifa, narx, belgi, nomi_ru, tavsif_ru, tartib)
           values ($1, $2, $3, $4, $5, $6, $7, (select coalesce(max(tartib), 0) + 1 from ${MENU}))
           on conflict (nomi) do nothing`,
          [m.nomi, m.tavsif, m.toifa, m.narx, m.belgi, t.nomi_ru || null, t.tavsif_ru || null],
        );
        console.log(`Menyu: «${m.nomi}» (${ICHIMLIKLAR}) qo'shildi`);
      }
      await client.query(`insert into ${QOSHIMCHA} (nom) values ($1) on conflict do nothing`, ['ichimlik-0.5']);
    }
    await client.query('commit');
  } catch (err) {
    await client.query('rollback').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

// Birinchi ulanishda jadvallarni tayyorlaydi (bir marta; xato bo'lsa keyingi safar qayta urinadi).
function ensureTable() {
  if (!tableReady) {
    tableReady = setupTables().then(() => undefined, (err) => {
      tableReady = null;
      throw err;
    });
  }
  return tableReady;
}

async function pgQuery(text, params) {
  await ensureTable();
  return getPool().query(text, params);
}

// ---------- Supabase REST ----------

function supabaseConfig() {
  const url = (process.env.SUPABASE_URL || '').replace(/\/+$/, '');
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) return null;
  const headers = { apikey: key, Accept: 'application/json' };
  // Eski (JWT ko'rinishidagi) service_role kaliti Authorization sarlavhasini ham talab qiladi.
  if (key.startsWith('eyJ')) headers.Authorization = `Bearer ${key}`;
  return { url, headers };
}

async function supabaseGet(query, range) {
  const cfg = supabaseConfig();
  if (!cfg) throw new Error('Supabase sozlanmagan');
  const headers = { ...cfg.headers };
  if (range) {
    headers['Range-Unit'] = 'items';
    headers.Range = range;
  }
  const res = await fetch(`${cfg.url}/rest/v1/${TABLE}?${query}`, {
    headers,
    signal: AbortSignal.timeout(SUPABASE_TIMEOUT),
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => '');
    throw new Error(`Supabase ${res.status}: ${detail.slice(0, 300)}`);
  }
  return res.json();
}

// So'rovga mos barcha qatorlarni 1000 tadan sahifalab oladi.
async function supabaseGetAll(params) {
  const query = params.toString();
  const all = [];
  for (let offset = 0; ; offset += PAGE) {
    const rows = await supabaseGet(query, `${offset}-${offset + PAGE - 1}`);
    all.push(...rows);
    if (rows.length < PAGE) break;
  }
  return all;
}

function rangeParams(select, fromIso, toIso) {
  const q = new URLSearchParams({ select, order: 'id.asc' });
  q.append('yaratilgan', `gte.${fromIso}`);
  q.append('yaratilgan', `lt.${toIso}`);
  return q;
}

// ---------- Umumiy funksiyalar ----------

// Supabase jadvalida "filial" va "til" ustunlari yo'q — ular faqat hostingdagi bazaga yoziladi.
function withoutHostingCols(row) {
  const copy = { ...row };
  delete copy.filial;
  delete copy.til;
  return copy;
}

// Buyurtmani yozadi. Hech qachon xato tashlamaydi: muvaffaqiyatsiz bo'lsa logga yozib false qaytaradi.
async function saveOrder(row) {
  if (usingPostgres) {
    try {
      await pgQuery(
        `insert into ${TABLE} (ism, telefon, izoh, suvlar, jami, rozilik, filial, til) values ($1, $2, $3, $4::jsonb, $5, $6, $7, $8)`,
        [row.ism, row.telefon, row.izoh ?? null, JSON.stringify(row.suvlar), row.jami, row.rozilik, row.filial ?? null, row.til ?? null],
      );
      return true;
    } catch (err) {
      console.error('PostgreSQL xatosi:', err.message);
      return false;
    }
  }

  const cfg = supabaseConfig();
  if (!cfg) {
    console.error('Supabase sozlanmagan: SUPABASE_URL yoki SUPABASE_SECRET_KEY yo‘q.');
    return false;
  }
  try {
    const res = await fetch(`${cfg.url}/rest/v1/${TABLE}`, {
      method: 'POST',
      headers: { ...cfg.headers, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
      body: JSON.stringify(withoutHostingCols(row)),
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) {
      const detail = await res.text().catch(() => '');
      console.error('Supabase xatosi:', res.status, detail.slice(0, 300));
      return false;
    }
    return true;
  } catch (err) {
    console.error('Supabase tarmoq xatosi:', err.message);
    return false;
  }
}

// [fromIso, toIso) oralig'idagi buyurtmalar soni va jami summasi.
async function todayStats(fromIso, toIso) {
  if (usingPostgres) {
    const { rows } = await pgQuery(
      `select count(*)::int as count, coalesce(sum(jami), 0)::bigint as sum
         from ${TABLE} where yaratilgan >= $1 and yaratilgan < $2`,
      [fromIso, toIso],
    );
    return { count: Number(rows[0].count) || 0, sum: Number(rows[0].sum) || 0 };
  }
  const rows = await supabaseGetAll(rangeParams('jami', fromIso, toIso));
  return { count: rows.length, sum: rows.reduce((s, r) => s + (Number(r.jami) || 0), 0) };
}

// [fromIso, toIso) oralig'idagi buyurtmalar: [{ yaratilgan, jami }] (/hafta uchun).
async function ordersBetween(fromIso, toIso) {
  if (usingPostgres) {
    const { rows } = await pgQuery(
      `select yaratilgan, jami from ${TABLE} where yaratilgan >= $1 and yaratilgan < $2 order by id`,
      [fromIso, toIso],
    );
    return rows;
  }
  return supabaseGetAll(rangeParams('yaratilgan,jami', fromIso, toIso));
}

// Oxirgi buyurtmalar: [{ yaratilgan, ism, telefon, jami }].
async function lastOrders(limit) {
  const n = Math.max(1, Math.min(100, Number(limit) || 10));
  if (usingPostgres) {
    const { rows } = await pgQuery(
      `select yaratilgan, ism, telefon, jami from ${TABLE} order by yaratilgan desc, id desc limit $1`,
      [n],
    );
    return rows;
  }
  const q = new URLSearchParams({ select: 'yaratilgan,ism,telefon,jami', order: 'yaratilgan.desc', limit: String(n) });
  return supabaseGet(q.toString());
}

// ---------- Menyu (faqat PostgreSQL) ----------

const MENU_COLS = 'id, nomi, tavsif, toifa, narx, narx_matn, belgi, mavjud, tartib, yangilangan, nomi_ru, tavsif_ru, narx_matn_ru';
let menuCache = null; // { at, rows }

function menuRow(r) {
  return {
    id: Number(r.id),
    nomi: r.nomi,
    tavsif: r.tavsif,
    toifa: r.toifa,
    narx: Number(r.narx),
    narx_matn: r.narx_matn,
    belgi: r.belgi,
    mavjud: r.mavjud,
    tartib: Number(r.tartib),
    yangilangan: r.yangilangan,
    nomi_ru: r.nomi_ru,
    tavsif_ru: r.tavsif_ru,
    narx_matn_ru: r.narx_matn_ru,
  };
}

// Butun menyu (tartib bo'yicha). fresh=false bo'lsa 60 soniyalik keshdan olinadi.
async function getMenu({ fresh = false } = {}) {
  if (!fresh && menuCache && Date.now() - menuCache.at < MENU_CACHE_MS) return menuCache.rows;
  const { rows } = await pgQuery(`select ${MENU_COLS} from ${MENU} order by tartib, id`);
  const list = rows.map(menuRow);
  menuCache = { at: Date.now(), rows: list };
  return list;
}

function clearMenuCache() {
  menuCache = null;
}

async function addMenuItem(m) {
  const { rows } = await pgQuery(
    `insert into ${MENU} (nomi, tavsif, toifa, narx, narx_matn, belgi, nomi_ru, tavsif_ru, tartib)
     values ($1, $2, $3, $4, $5, $6, $7, $8, (select coalesce(max(tartib), 0) + 1 from ${MENU}))
     returning id`,
    [m.nomi, m.tavsif ?? null, m.toifa, m.narx, m.narx_matn ?? null, m.belgi ?? null, m.nomi_ru ?? null, m.tavsif_ru ?? null],
  );
  clearMenuCache();
  return Number(rows[0].id);
}

// Faqat ruxsat etilgan ustunlarni yangilaydi (ustun nomlari shu ro'yxatdan, qiymatlar — parametr).
const EDITABLE = ['nomi', 'tavsif', 'toifa', 'narx', 'narx_matn', 'belgi', 'mavjud', 'nomi_ru', 'tavsif_ru', 'narx_matn_ru'];
async function updateMenuItem(id, fields) {
  const sets = [];
  const params = [];
  for (const key of EDITABLE) {
    if (Object.prototype.hasOwnProperty.call(fields, key)) {
      params.push(fields[key]);
      sets.push(`${key} = $${params.length}`);
    }
  }
  if (!sets.length) return 0;
  params.push(id);
  const res = await pgQuery(
    `update ${MENU} set ${sets.join(', ')}, yangilangan = now() where id = $${params.length}`,
    params,
  );
  clearMenuCache();
  return res.rowCount;
}

async function deleteMenuItem(id) {
  const res = await pgQuery(`delete from ${MENU} where id = $1`, [id]);
  clearMenuCache();
  return res.rowCount;
}

// ---------- Ko'chirish va zaxira uchun (faqat PostgreSQL) ----------

async function countOrders() {
  const { rows } = await pgQuery(`select count(*)::int as count from ${TABLE}`);
  return Number(rows[0].count) || 0;
}

// Supabase'dagi barcha buyurtmalar (id bo'yicha tartiblangan, sahifalab).
function supabaseAllOrders() {
  return supabaseGetAll(new URLSearchParams({ select: '*', order: 'id.asc' }));
}

// Jadval bo'sh bo'lsagina buyurtmalarni asl id va yaratilgan vaqti bilan yozadi, so'ng id
// ketma-ketligini to'g'rilaydi. Hammasi bitta tranzaksiyada. Natija: { imported } yoki { existing }.
async function importOrders(list) {
  await ensureTable();
  const client = await getPool().connect();
  try {
    await client.query('begin');
    await client.query(`lock table ${TABLE} in exclusive mode`);
    const { rows } = await client.query(`select count(*)::int as count from ${TABLE}`);
    const existing = Number(rows[0].count) || 0;
    if (existing > 0) {
      await client.query('rollback');
      return { existing };
    }

    const COLS = 9;
    const BATCH = 500;
    for (let i = 0; i < list.length; i += BATCH) {
      const chunk = list.slice(i, i + BATCH);
      const params = [];
      const values = chunk.map((r, j) => {
        params.push(
          r.id,
          r.yaratilgan,
          r.ism,
          r.telefon,
          r.izoh ?? null,
          JSON.stringify(r.suvlar ?? []),
          r.jami,
          r.holat === undefined ? 'yangi' : r.holat,
          r.rozilik,
        );
        const b = j * COLS;
        return `($${b + 1}, $${b + 2}, $${b + 3}, $${b + 4}, $${b + 5}, $${b + 6}::jsonb, $${b + 7}, $${b + 8}, $${b + 9})`;
      });
      await client.query(
        `insert into ${TABLE} (id, yaratilgan, ism, telefon, izoh, suvlar, jami, holat, rozilik)
         overriding system value values ${values.join(', ')}`,
        params,
      );
    }

    await client.query(
      `select setval(pg_get_serial_sequence($1, 'id'), coalesce(max(id), 1), max(id) is not null) from ${TABLE}`,
      [TABLE],
    );
    await client.query('commit');
    return { imported: list.length };
  } catch (err) {
    await client.query('rollback').catch(() => {});
    throw err;
  } finally {
    client.release();
  }
}

module.exports = {
  usingPostgres,
  TOIFALAR,
  ICHIMLIKLAR,
  BELGILAR,
  getMenu,
  addMenuItem,
  updateMenuItem,
  deleteMenuItem,
  saveOrder,
  todayStats,
  ordersBetween,
  lastOrders,
  countOrders,
  supabaseAllOrders,
  importOrders,
  // Testlar uchun (test/server.test.js): bo'sh bazaga yoziladigan menyu va uning ruscha tarjimasi.
  _test: { MENU_SEED, ICHIMLIK_SEED, ruTarjima },
};
