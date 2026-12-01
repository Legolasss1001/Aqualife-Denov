// Admin sahifa (faqat hostingda — PGDATABASE bo'lsa): menyu narxlari, «Tugadi / Bor», tahrirlash,
// o'chirish, yangi mahsulot va filiallar uchun chop etishga tayyor QR-kodlar.
//
// Kirish: ADMIN_PAROL muhit o'zgaruvchisi (kamida 10 belgi). To'g'ri parol kiritilsa — ADMIN_PAROL dan
// HMAC bilan imzolangan HttpOnly cookie (30 kun). Parol o'zgartirilsa, barcha eski kirishlar bekor bo'ladi.
// Barcha o'zgartirishlar — POST + CSRF tokeni. Kiritilgan matnlar HTML'ga ekranlab chiqariladi.
// Manzillar: /admin (hosting, server.js) yoki /.netlify/functions/admin.

'use strict';

const crypto = require('crypto');
const db = require('../lib/db');

const COOKIE = 'aq_admin';
const SESSION_MS = 30 * 24 * 60 * 60 * 1000;
const MIN_PAROL = 10;
const FAIL_WINDOW = 15 * 60 * 1000;
const FAIL_MAX = 5;
const MAX_FILIAL = 99;
const MAX_NARX = 10000000;

// ---------- Yordamchilar ----------

const esc = (s) =>
  String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clean = (v) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '');
const som = (n) => Number(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + ' so‘m';

const parol = () => process.env.ADMIN_PAROL || '';
const sha256 = (s) => crypto.createHash('sha256').update(String(s)).digest();
// Vaqt bo'yicha xavfsiz solishtirish (uzunlik ham sizib chiqmasligi uchun avval xeshlanadi).
const safeEqual = (a, b) => crypto.timingSafeEqual(sha256(a), sha256(b));
const sign = (data) => crypto.createHmac('sha256', parol()).update(data).digest('base64url');

function makeSession() {
  const payload = `v1.${Date.now() + SESSION_MS}.${crypto.randomBytes(18).toString('base64url')}`;
  return `${payload}.${sign(`sessiya:${payload}`)}`;
}

function readCookie(event, name) {
  const raw = (event.headers && event.headers.cookie) || '';
  for (const part of raw.split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === name) return part.slice(i + 1).trim();
  }
  return '';
}

// Natija: { sid } yoki null.
function readSession(event) {
  const value = readCookie(event, COOKIE);
  const parts = value.split('.');
  if (parts.length !== 4 || parts[0] !== 'v1') return null;
  const payload = parts.slice(0, 3).join('.');
  if (!safeEqual(parts[3], sign(`sessiya:${payload}`))) return null;
  if (!(Number(parts[1]) > Date.now())) return null;
  return { sid: parts[2] };
}

const csrfFor = (session) => sign(`csrf:${session.sid}`);

function sessionCookie(value, maxAgeSec) {
  return `${COOKIE}=${value}; Path=/; Max-Age=${maxAgeSec}; HttpOnly; Secure; SameSite=Strict`;
}

function clientIp(event) {
  const h = event.headers || {};
  if (h['x-nf-client-connection-ip']) return h['x-nf-client-connection-ip'];
  // Proksi o'z manzilini oxiriga qo'shadi — birinchi qiymatni mijoz o'zi yozishi mumkin.
  const list = String(h['x-forwarded-for'] || '').split(',').map((s) => s.trim()).filter(Boolean);
  return list.length ? list[list.length - 1] : 'noma’lum';
}

// Noto'g'ri parollar: IP → [vaqtlar] (jarayon ishlab turgan vaqtda).
const failures = new Map();
function recentFailures(ip) {
  const now = Date.now();
  const list = (failures.get(ip) || []).filter((t) => now - t < FAIL_WINDOW);
  if (list.length) failures.set(ip, list);
  else failures.delete(ip);
  return list;
}
function addFailure(ip) {
  const list = recentFailures(ip);
  list.push(Date.now());
  failures.set(ip, list);
  if (failures.size > 5000) failures.clear();
}

function parseForm(event) {
  let raw = event.body || '';
  if (event.isBase64Encoded) raw = Buffer.from(raw, 'base64').toString('utf8');
  if (raw.length > 20000) return {};
  const out = {};
  for (const [k, v] of new URLSearchParams(raw)) if (!(k in out)) out[k] = v;
  return out;
}

const HEADERS = {
  'Content-Type': 'text/html; charset=utf-8',
  'Cache-Control': 'no-store',
  'X-Robots-Tag': 'noindex, nofollow',
  'X-Frame-Options': 'DENY',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Content-Security-Policy':
    "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src data:; form-action 'self'; frame-ancestors 'none'; base-uri 'none'",
};

const html = (status, body, extra) => ({ statusCode: status, headers: { ...HEADERS, ...(extra || {}) }, body });
const redirect = (location, extra) => ({
  statusCode: 303,
  headers: { Location: location, 'Cache-Control': 'no-store', ...(extra || {}) },
  body: '',
});

// ---------- Sahifalar ----------

const CSS = `
*{box-sizing:border-box}
body{margin:0;padding:16px 12px 40px;font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;background:#F4F8FC;color:#0A2C5E;font-size:16px}
main{max-width:720px;margin:0 auto}
h1{font-size:1.35rem;margin:0}h2{font-size:1.1rem;margin:26px 0 10px}
.top{display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:14px}
.box{background:#fff;border-radius:14px;padding:14px;margin-bottom:12px;box-shadow:0 4px 16px rgba(10,44,94,.07)}
.box.off{background:#F1F2F5;color:#6B7A90}
.row{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
.name{font-weight:700;font-size:1.05rem;flex:1 1 auto;word-break:break-word}
.tag{display:inline-block;padding:2px 9px;border-radius:999px;font-size:.78rem;font-weight:800;background:#1FAE6B;color:#fff;margin-left:4px;vertical-align:middle}
.tag.hit{background:#E53935}.tag.off{background:#6B7A90}.tag.ru{background:#FFF4D6;color:#8A5A00;font-weight:700;font-size:.72rem}
.muted{color:#4A5B75;font-size:.9rem;word-break:break-word}
label{display:block;font-weight:600;font-size:.9rem;margin:10px 0 4px}
input,select,textarea{width:100%;font:inherit;padding:10px 12px;border:1px solid #D5E1EF;border-radius:10px;background:#fff;color:inherit}
button{font:inherit;font-weight:700;padding:10px 14px;border-radius:10px;border:0;background:#1FAE6B;color:#fff;cursor:pointer;min-height:44px}
button.sec{background:#EEF3FA;color:#0A2C5E}button.red{background:#FDECEC;color:#C62828}
.inline{display:flex;gap:8px;margin-top:10px}.inline input{flex:1;min-width:0}
.acts{display:flex;flex-wrap:wrap;gap:8px;margin-top:10px}.acts form{margin:0}
details{margin-top:10px}summary{cursor:pointer;font-weight:700;padding:6px 0}
.flash{padding:12px 14px;border-radius:12px;margin-bottom:12px;background:#EAF7EF;font-weight:600}
.flash.err{background:#FDECEC}
.wide{width:100%;margin-top:14px}
`;

function layout(title, body) {
  return `<!doctype html>
<html lang="uz"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow"><title>${esc(title)}</title><style>${CSS}</style></head>
<body><main>${body}</main></body></html>`;
}

function messagePage(status, title, text) {
  return html(status, layout(title, `<h1>${esc(title)}</h1><div class="box" style="margin-top:14px">${esc(text)}</div>`));
}

function loginPage(base, msg, status = 200) {
  const body = `<div class="top"><h1>Aqualife — admin</h1></div>
${msg ? `<div class="flash err">${esc(msg)}</div>` : ''}
<form class="box" method="post" action="${esc(base)}">
  <input type="hidden" name="amal" value="kirish">
  <label for="parol">Parol</label>
  <input type="password" id="parol" name="parol" autocomplete="current-password" required autofocus>
  <button type="submit" class="wide">Kirish</button>
</form>`;
  return html(status, layout('Admin — kirish', body));
}

const FLASH = {
  saqlandi: ['✅ Saqlandi'],
  qoshildi: ['✅ Yangi mahsulot qo‘shildi'],
  ochirildi: ['🗑 Mahsulot o‘chirildi'],
  topilmadi: ['❌ Mahsulot topilmadi', true],
  nom_band: ['❌ Bu nomdagi mahsulot allaqachon bor', true],
  nomi: ['❌ Nomi 2–80 belgidan iborat bo‘lishi kerak', true],
  tavsif: ['❌ Tavsif 200 belgidan oshmasin', true],
  toifa: ['❌ Toifa noto‘g‘ri', true],
  narx: ['❌ Narx 0 dan 10 000 000 gacha butun son bo‘lishi kerak', true],
  narx_matn: ['❌ Narx matni 40 belgidan oshmasin', true],
  nomi_ru: ['❌ Nomi (RU) 2–80 belgidan iborat bo‘lishi kerak (yoki bo‘sh)', true],
  tavsif_ru: ['❌ Tavsif (RU) 200 belgidan oshmasin', true],
  narx_matn_ru: ['❌ Narx matni (RU) 40 belgidan oshmasin', true],
  belgi: ['❌ Belgi noto‘g‘ri', true],
  filial: [`❌ Filiallar soni 1 dan ${MAX_FILIAL} gacha bo‘lishi kerak`, true],
  baza: ['❌ Baza xatosi. Birozdan so‘ng qayta urinib ko‘ring', true],
};

function toifaSelect(name, selected) {
  return `<select name="${name}">${db.TOIFALAR.map(
    (t) => `<option value="${esc(t)}"${t === selected ? ' selected' : ''}>${esc(t)}</option>`,
  ).join('')}</select>`;
}

function belgiSelect(selected) {
  const opts = [['', '— yo‘q —'], ...db.BELGILAR.map((b) => [b, b])];
  return `<select name="belgi">${opts.map(
    ([v, l]) => `<option value="${esc(v)}"${(selected || '') === v ? ' selected' : ''}>${esc(l)}</option>`,
  ).join('')}</select>`;
}

function productBox(m, base, csrf) {
  const hidden = (amal) =>
    `<input type="hidden" name="csrf" value="${esc(csrf)}"><input type="hidden" name="amal" value="${amal}"><input type="hidden" name="id" value="${m.id}">`;
  const tags = [
    m.belgi ? `<span class="tag${m.belgi === 'Xit' ? ' hit' : ''}">${esc(m.belgi)}</span>` : '',
    m.mavjud ? '' : '<span class="tag off">Tugadi</span>',
    m.nomi_ru ? '' : '<span class="tag ru" title="Ruscha nomi yo‘q — /ru sahifada o‘zbekcha nomi ko‘rinadi">RU yo‘q</span>',
  ].join('');
  const confirmText = JSON.stringify(`«${m.nomi}» o‘chirilsinmi?`);
  return `<div class="box${m.mavjud ? '' : ' off'}" id="m${m.id}">
  <div class="row"><div class="name">${esc(m.nomi)}${tags}</div></div>
  <div class="muted">${esc(m.narx_matn ? `${m.narx_matn} so‘m (narx: ${som(m.narx)})` : som(m.narx))}${m.tavsif ? ` · ${esc(m.tavsif)}` : ''}</div>
  ${m.nomi_ru ? `<div class="muted">RU: ${esc(m.nomi_ru)}${m.tavsif_ru ? ` · ${esc(m.tavsif_ru)}` : ''}${m.narx_matn_ru ? ` · ${esc(m.narx_matn_ru)} сум` : ''}</div>` : ''}
  <form method="post" action="${esc(base)}" class="inline">${hidden('narx')}
    <input type="text" name="narx" inputmode="numeric" pattern="[0-9 ]*" value="${m.narx}" aria-label="Narx (so‘m)" required>
    <button type="submit">Narxni saqlash</button>
  </form>
  <div class="acts">
    <form method="post" action="${esc(base)}">${hidden('holat')}<input type="hidden" name="mavjud" value="${m.mavjud ? '0' : '1'}">
      <button type="submit" class="sec">${m.mavjud ? '⛔ Tugadi' : '✅ Bor'}</button></form>
    <form method="post" action="${esc(base)}" onsubmit="return confirm(${esc(confirmText)})">${hidden('ochirish')}
      <button type="submit" class="red">O‘chirish</button></form>
  </div>
  <details><summary>Tahrirlash</summary>
    <form method="post" action="${esc(base)}">${hidden('tahrir')}
      <label>Nomi</label><input type="text" name="nomi" maxlength="80" value="${esc(m.nomi)}" required>
      <label>Tavsif</label><input type="text" name="tavsif" maxlength="200" value="${esc(m.tavsif || '')}">
      <label>Toifa</label>${toifaSelect('toifa', m.toifa)}
      <label>Nomi (RU)</label><input type="text" name="nomi_ru" maxlength="80" value="${esc(m.nomi_ru || '')}" lang="ru">
      <label>Tavsif (RU)</label><input type="text" name="tavsif_ru" maxlength="200" value="${esc(m.tavsif_ru || '')}" lang="ru">
      <label>Narx matni (ixtiyoriy, masalan «42–46 ming»)</label><input type="text" name="narx_matn" maxlength="40" value="${esc(m.narx_matn || '')}">
      <label>Narx matni (RU) (ixtiyoriy, masalan «42–46 тыс.»)</label><input type="text" name="narx_matn_ru" maxlength="40" value="${esc(m.narx_matn_ru || '')}" lang="ru">
      <label>Belgi</label>${belgiSelect(m.belgi)}
      <button type="submit" class="wide">Saqlash</button>
    </form>
  </details>
</div>`;
}

function dashboard(base, session, menu, flashCode) {
  const csrf = csrfFor(session);
  const flash = FLASH[flashCode];
  const groups = db.TOIFALAR.map((t) => {
    const items = menu.filter((m) => m.toifa === t);
    return `<h2>${esc(t)}</h2>${items.length ? items.map((m) => productBox(m, base, csrf)).join('') : '<div class="muted">Mahsulot yo‘q</div>'}`;
  }).join('');

  const body = `<div class="top"><h1>Aqualife — admin</h1>
  <form method="post" action="${esc(base)}"><input type="hidden" name="csrf" value="${esc(csrf)}"><input type="hidden" name="amal" value="chiqish">
  <button type="submit" class="sec">Chiqish</button></form></div>
${flash ? `<div class="flash${flash[1] ? ' err' : ''}">${esc(flash[0])}</div>` : ''}
<h2 style="margin-top:6px">Menyu</h2>
${groups}
<h2>Yangi mahsulot</h2>
<form class="box" method="post" action="${esc(base)}">
  <input type="hidden" name="csrf" value="${esc(csrf)}"><input type="hidden" name="amal" value="yangi">
  <label>Nomi</label><input type="text" name="nomi" maxlength="80" required>
  <label>Tavsif</label><input type="text" name="tavsif" maxlength="200">
  <label>Nomi (RU)</label><input type="text" name="nomi_ru" maxlength="80" lang="ru">
  <label>Tavsif (RU)</label><input type="text" name="tavsif_ru" maxlength="200" lang="ru">
  <label>Toifa</label>${toifaSelect('toifa', db.TOIFALAR[0])}
  <label>Narx (so‘m)</label><input type="text" name="narx" inputmode="numeric" pattern="[0-9 ]*" required>
  <button type="submit" class="wide">Qo‘shish</button>
</form>
<h2>Filial QR-kodlari</h2>
<form class="box" method="get" action="${esc(base)}" target="_blank">
  <label for="qr">Filiallar soni</label>
  <input type="number" id="qr" name="qr" min="1" max="${MAX_FILIAL}" value="1" inputmode="numeric" required>
  <div class="muted" style="margin-top:6px">Har bir filial uchun QR-kod (sayt?filial=N) va «Filial N» yozuvi — A4 varaqqa 6 tadan.</div>
  <button type="submit" class="wide">QR-kodlarni ochish</button>
</form>`;
  return html(200, layout('Admin — menyu', body));
}

async function qrPage(event, count) {
  const QRCode = require('qrcode');
  let host = '';
  try {
    host = new URL(event.rawUrl).host;
  } catch {
    host = String((event.headers && event.headers.host) || '');
  }
  if (!/^[a-z0-9.-]+(:\d{1,5})?$/i.test(host)) return messagePage(400, 'QR-kodlar', 'Sayt manzilini aniqlab bo‘lmadi.');
  const site = `https://${host.toLowerCase()}`;

  const cells = [];
  for (let n = 1; n <= count; n++) {
    const url = `${site}/?filial=${n}`;
    const svg = await QRCode.toString(url, { type: 'svg', margin: 1, errorCorrectionLevel: 'M' });
    cells.push(`<div class="cell"><div class="qr">${svg}</div><div class="fil">Filial ${n}</div><div class="url">${esc(url)}</div></div>`);
  }

  const page = `<!doctype html>
<html lang="uz"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow"><title>Filial QR-kodlari</title>
<style>
@page{size:A4 portrait;margin:10mm}
*{box-sizing:border-box}
body{margin:0;font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:#0A2C5E;background:#fff}
.bar{display:flex;gap:10px;align-items:center;justify-content:center;padding:12px;background:#F4F8FC}
.bar button{font:inherit;font-weight:700;padding:10px 18px;border:0;border-radius:10px;background:#1FAE6B;color:#fff;cursor:pointer}
.grid{display:grid;grid-template-columns:repeat(2,1fr);gap:0;width:190mm;margin:0 auto}
.cell{height:92mm;display:flex;flex-direction:column;align-items:center;justify-content:center;border:1px dashed #C9D6E6;break-inside:avoid;page-break-inside:avoid;padding:4mm}
.qr svg{width:62mm;height:62mm;display:block}
.fil{font-size:30pt;font-weight:800;margin-top:3mm;line-height:1}
.url{font-size:8pt;color:#4A5B75;margin-top:2mm;word-break:break-all;text-align:center}
@media print{.bar{display:none}}
@media screen and (max-width:200mm){.grid{width:100%;grid-template-columns:1fr}.cell{height:auto;min-height:92mm}}
</style></head><body>
<div class="bar"><button type="button" onclick="window.print()">🖨 Chop etish</button></div>
<div class="grid">${cells.join('')}</div>
</body></html>`;
  return html(200, page);
}

// ---------- Kiritilgan ma'lumotlarni tekshirish ----------

function parseNarx(v) {
  const s = String(v == null ? '' : v).replace(/[\s ]/g, '');
  if (!/^\d{1,8}$/.test(s)) return null;
  const n = Number(s);
  return n <= MAX_NARX ? n : null;
}

const parseId = (v) => (/^\d{1,15}$/.test(String(v || '')) ? Number(v) : null);

// Natija: { fields } yoki { error: kod }.
function productFields(form, { full }) {
  const nomi = clean(form.nomi);
  if (nomi.length < 2 || nomi.length > 80) return { error: 'nomi' };
  const tavsif = clean(form.tavsif);
  if (tavsif.length > 200) return { error: 'tavsif' };
  const toifa = String(form.toifa || '');
  if (!db.TOIFALAR.includes(toifa)) return { error: 'toifa' };
  // Ruscha maydonlar ixtiyoriy: bo'sh bo'lsa /ru sahifada o'zbekchasi ko'rinadi.
  const nomiRu = clean(form.nomi_ru);
  if (nomiRu && (nomiRu.length < 2 || nomiRu.length > 80)) return { error: 'nomi_ru' };
  const tavsifRu = clean(form.tavsif_ru);
  if (tavsifRu.length > 200) return { error: 'tavsif_ru' };
  const fields = { nomi, tavsif: tavsif || null, toifa, nomi_ru: nomiRu || null, tavsif_ru: tavsifRu || null };
  if (full) {
    const narxMatn = clean(form.narx_matn);
    if (narxMatn.length > 40) return { error: 'narx_matn' };
    const narxMatnRu = clean(form.narx_matn_ru);
    if (narxMatnRu.length > 40) return { error: 'narx_matn_ru' };
    fields.narx_matn_ru = narxMatnRu || null;
    const belgi = String(form.belgi || '');
    if (belgi && !db.BELGILAR.includes(belgi)) return { error: 'belgi' };
    fields.narx_matn = narxMatn || null;
    fields.belgi = belgi || null;
  } else {
    const narx = parseNarx(form.narx);
    if (narx === null) return { error: 'narx' };
    fields.narx = narx;
  }
  return { fields };
}

async function runAction(form) {
  const amal = form.amal;
  if (amal === 'yangi') {
    const r = productFields(form, { full: false });
    if (r.error) return { code: r.error };
    await db.addMenuItem(r.fields);
    return { code: 'qoshildi' };
  }

  const id = parseId(form.id);
  if (id === null) return { code: 'topilmadi' };
  let changed;
  if (amal === 'narx') {
    const narx = parseNarx(form.narx);
    if (narx === null) return { code: 'narx', id };
    changed = await db.updateMenuItem(id, { narx });
  } else if (amal === 'holat') {
    if (form.mavjud !== '0' && form.mavjud !== '1') return { code: 'topilmadi' };
    changed = await db.updateMenuItem(id, { mavjud: form.mavjud === '1' });
  } else if (amal === 'tahrir') {
    const r = productFields(form, { full: true });
    if (r.error) return { code: r.error, id };
    changed = await db.updateMenuItem(id, r.fields);
  } else if (amal === 'ochirish') {
    changed = await db.deleteMenuItem(id);
    return { code: changed ? 'ochirildi' : 'topilmadi' };
  } else {
    return { code: 'topilmadi' };
  }
  return { code: changed ? 'saqlandi' : 'topilmadi', id };
}

// ---------- Asosiy funksiya ----------

exports.handler = async (event) => {
  if (!process.env.PGDATABASE) {
    return { statusCode: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8' }, body: 'Not found' };
  }

  const base = String(event.path || '').startsWith('/admin') ? '/admin' : '/.netlify/functions/admin';
  const method = event.httpMethod;
  if (method !== 'GET' && method !== 'HEAD' && method !== 'POST') {
    return { statusCode: 405, headers: { Allow: 'GET, POST', 'Content-Type': 'text/plain; charset=utf-8' }, body: 'Method not allowed' };
  }

  const pw = parol();
  if (pw.length < MIN_PAROL) {
    return messagePage(
      503,
      'Admin — kirish yopiq',
      pw
        ? `ADMIN_PAROL juda qisqa (kamida ${MIN_PAROL} ta belgi kerak). cPanel → Setup Node.js App → Environment variables da uzunroq parol qo‘ying va ilovani qayta ishga tushiring.`
        : 'ADMIN_PAROL muhit o‘zgaruvchisi qo‘yilmagan. cPanel → Setup Node.js App → Environment variables ga ADMIN_PAROL (kamida 10 ta belgi) qo‘shing va ilovani qayta ishga tushiring.',
    );
  }
  if (!db.usingPostgres) {
    return messagePage(503, 'Admin', '"pg" paketi o‘rnatilmagan. cPanel → Setup Node.js App → «Установить NPM пакеты» tugmasini bosing va ilovani qayta ishga tushiring.');
  }

  const form = method === 'POST' ? parseForm(event) : {};

  // Kirish
  if (method === 'POST' && form.amal === 'kirish') {
    const ip = clientIp(event);
    if (recentFailures(ip).length >= FAIL_MAX) return loginPage(base, 'Biroz kuting: noto‘g‘ri parol ko‘p marta kiritildi. 15 daqiqadan so‘ng qayta urinib ko‘ring.', 429);
    if (!safeEqual(String(form.parol || ''), pw)) {
      addFailure(ip);
      return loginPage(base, 'Parol noto‘g‘ri.', 401);
    }
    failures.delete(ip);
    return redirect(base, { 'Set-Cookie': sessionCookie(makeSession(), Math.floor(SESSION_MS / 1000)) });
  }

  const session = readSession(event);
  if (!session) {
    return loginPage(base, method === 'POST' ? 'Kirish muddati tugagan. Qayta kiring.' : '', method === 'POST' ? 401 : 200);
  }

  if (method === 'POST') {
    if (!form.csrf || !safeEqual(form.csrf, csrfFor(session))) {
      return messagePage(403, 'Admin', 'Sahifa eskirgan. Admin sahifani qayta ochib, yana urinib ko‘ring.');
    }
    if (form.amal === 'chiqish') {
      return redirect(base, { 'Set-Cookie': sessionCookie('', 0) });
    }
    let result;
    try {
      result = await runAction(form);
    } catch (err) {
      if (err && err.code === '23505') result = { code: 'nom_band', id: parseId(form.id) };
      else {
        console.error('Admin: baza xatosi:', err.message);
        result = { code: 'baza' };
      }
    }
    return redirect(`${base}?x=${encodeURIComponent(result.code)}${result.id ? `#m${result.id}` : ''}`);
  }

  // GET
  const q = event.queryStringParameters || {};
  if (q.qr !== undefined) {
    const count = /^\d{1,2}$/.test(String(q.qr)) ? Number(q.qr) : 0;
    if (count < 1 || count > MAX_FILIAL) return redirect(`${base}?x=filial`);
    return qrPage(event, count);
  }

  let menu;
  try {
    menu = await db.getMenu({ fresh: true });
  } catch (err) {
    console.error('Admin: menyuni olib bo‘lmadi:', err.message);
    return messagePage(503, 'Admin', 'Baza javob bermadi. Birozdan so‘ng sahifani yangilang.');
  }
  return dashboard(base, session, menu, String(q.x || ''));
};
