// Buyurtmani bazaga yozib, so'ng Telegram'ga yuboruvchi Netlify funksiyasi.
// Barcha maxfiy sozlamalar faqat muhit o'zgaruvchilaridan olinadi:
//   TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID — Telegram bot (eski nomlar Telegram_Bot_Token, Telegram_Chat_ID ham ishlaydi)
//   Baza — ../lib/db.js ga qarang (hostingda PostgreSQL, Netlify'da Supabase).

const db = require('../lib/db');

// Narxlar serverda saqlanadi — mijoz yuborgan summaga ishonilmaydi.
// Hostingda (PostgreSQL) narxlar "menyu" jadvalidan olinadi; bu ro'yxat Netlify uchun
// va baza javob bermaganda zaxira sifatida ishlatiladi.
const PRODUCTS = {
  '5': { name: '5 L ichimlik suvi', price: 7000 },
  '10': { name: '10 L ichimlik suvi', price: 11000 },
  '19': { name: '19 L ichimlik suvi', price: 12000 },
};
const MAX_BODY = 4000;
const MAX_BODY_DB = 12000; // hostingda savatda 30 tagacha mahsulot bo'lishi mumkin
const MAX_QTY = 100;
const MAX_ITEMS_DB = 30; // hostingda menyu kattaroq bo'lishi mumkin
const MAX_PRICE = 10000000;
const RATE_WINDOW = 60 * 1000;
const RATE_MAX = 3;

// Oddiy IP bo'yicha cheklov (funksiya "issiq" turgan vaqtda ishlaydi).
const hits = new Map();
function rateLimited(ip) {
  const now = Date.now();
  const list = (hits.get(ip) || []).filter((t) => now - t < RATE_WINDOW);
  list.push(now);
  hits.set(ip, list);
  if (hits.size > 1000) hits.clear();
  return list.length > RATE_MAX;
}

const json = (status, data) => ({
  statusCode: status,
  headers: { 'Content-Type': 'application/json; charset=utf-8' },
  body: JSON.stringify(data),
});

const clean = (v) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '');
const som = (n) => n.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ') + ' so‘m';

const productByName = (name) => Object.keys(PRODUCTS).find((id) => PRODUCTS[id].name === clean(name));
// Faqat ro'yxatdagi o'z kalitlar ("constructor", "__proto__" kabi nomlar mahsulot emas).
const product = (id) => (typeof id === 'string' && Object.prototype.hasOwnProperty.call(PRODUCTS, id) ? PRODUCTS[id] : undefined);

function phoneOk(v) {
  const d = v.replace(/\D/g, '');
  return /^[+\d\s()\-]+$/.test(v) && (d.length === 9 || (d.length === 12 && d.startsWith('998')));
}

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') return json(405, { ok: false, error: 'Faqat POST so‘rov qabul qilinadi.' });

  const token = process.env.TELEGRAM_BOT_TOKEN || process.env.Telegram_Bot_Token;
  const chatId = process.env.TELEGRAM_CHAT_ID || process.env.Telegram_Chat_ID;
  if (!token || !chatId) return json(500, { ok: false, error: 'Server sozlanmagan.' });

  const raw = event.body || '';
  if (!raw || raw.length > (db.usingPostgres ? MAX_BODY_DB : MAX_BODY)) return json(400, { ok: false, error: 'So‘rov noto‘g‘ri.' });

  let data;
  try {
    data = JSON.parse(event.isBase64Encoded ? Buffer.from(raw, 'base64').toString('utf8') : raw);
  } catch {
    return json(400, { ok: false, error: 'So‘rov noto‘g‘ri.' });
  }

  // Spamdan himoya: yashirin maydon to'ldirilgan yoki forma juda tez yuborilgan
  if (data.website || !(Number(data.elapsed) >= 3000)) {
    return json(400, { ok: false, error: 'So‘rov rad etildi.' });
  }

  const ip = event.headers['x-nf-client-connection-ip'] || event.headers['x-forwarded-for'] || 'noma’lum';
  if (rateLimited(ip)) return json(429, { ok: false, error: 'Juda ko‘p so‘rov. Birozdan so‘ng urinib ko‘ring.' });

  const name = clean(data.name);
  const phone = clean(data.phone);
  const note = clean(data.note);
  if (name.length < 2 || name.length > 60) return json(400, { ok: false, error: 'Ism noto‘g‘ri.' });
  if (!phoneOk(phone)) return json(400, { ok: false, error: 'Telefon raqami noto‘g‘ri.' });
  if (note.length > 300) return json(400, { ok: false, error: 'Izoh juda uzun.' });
  if (data.consent !== true) {
    return json(400, { ok: false, error: 'Ma’lumotlarni ishlatishga rozilik berilmagan.' });
  }

  // Filial (stol QR-kodi orqali ?filial=N) — ixtiyoriy, 1–99.
  let filial = null;
  if (data.filial !== undefined && data.filial !== null && data.filial !== '') {
    const f = Number(data.filial);
    if (!Number.isInteger(f) || f < 1 || f > 99) return json(400, { ok: false, error: 'Filial raqami noto‘g‘ri.' });
    filial = f;
  }

  // Til: ruscha sahifadan (/ru) kelgan buyurtmada "ru". Savat va narxlar baribir suvning o'zbekcha nomi bo'yicha.
  const til = data.til === 'ru' ? 'ru' : 'uz';

  const maxItems = db.usingPostgres ? MAX_ITEMS_DB : 3;
  if (!Array.isArray(data.items) || !data.items.length || data.items.length > maxItems) {
    return json(400, { ok: false, error: 'Savat bo‘sh.' });
  }

  // Hostingda narxlar bazadagi menyudan olinadi (nomi bo'yicha). Baza javob bermasa — buyurtma
  // baribir yuboriladi, lekin xabarda narxlar tekshirilmagani yoziladi.
  let menu = null;
  let unchecked = false;
  if (db.usingPostgres) {
    try {
      menu = await db.getMenu({ fresh: true });
    } catch (err) {
      console.error('Menyuni olib bo‘lmadi (narxlar tekshirilmaydi):', err.message);
      unchecked = true;
    }
  }

  // Brauzer yuborgan narx bazadagi (yoki standart) narxdan farq qilsa — buyurtma rad etiladi
  // (mijoz boshqa summani ko'rgan bo'ladi). Baza javob bermaganda (unchecked) tekshirilmaydi.
  const priceChanged = (it, p) => it.price !== undefined && it.price !== null && Number(it.price) !== p.price;

  const seen = new Set();
  const lines = [];
  const dbItems = [];
  let total = 0;
  for (const it of data.items) {
    const qty = Number(it && it.qty);
    if (!it || typeof it !== 'object' || !Number.isInteger(qty) || qty < 1 || qty > MAX_QTY) {
      return json(400, { ok: false, error: 'Savat noto‘g‘ri.' });
    }
    let p;
    let key;
    if (menu) {
      const nomi = clean(it.name);
      const m = menu.find((row) => row.nomi === nomi);
      if (!m || !m.mavjud) {
        return json(400, { ok: false, error: 'Savatdagi mahsulot menyuda yo‘q yoki tugagan.' });
      }
      p = { name: m.nomi, price: m.narx };
      key = `m:${m.id}`;
      if (priceChanged(it, p)) return json(409, { ok: false, error: 'Narx o‘zgargan. Sahifani yangilang.' });
    } else if (unchecked && !product(it.id) && !productByName(it.name)) {
      // Baza javob bermadi va mahsulot standart uchtasidan emas — brauzer yuborgan nom va narx.
      const nomi = clean(it.name);
      const price = Number(it.price);
      if (nomi.length < 1 || nomi.length > 100 || !Number.isInteger(price) || price < 0 || price > MAX_PRICE) {
        return json(400, { ok: false, error: 'Savat noto‘g‘ri.' });
      }
      p = { name: nomi, price };
      key = `n:${nomi}`;
    } else if (unchecked && !product(it.id)) {
      // Baza javob bermadi: standart mahsulot nomi bo'yicha (narx — yuqoridagi ro'yxatdan).
      const id = productByName(it.name);
      p = PRODUCTS[id];
      key = `p:${id}`;
    } else {
      p = product(it.id);
      key = `p:${it.id}`;
      if (p && !unchecked && priceChanged(it, p)) return json(409, { ok: false, error: 'Narx o‘zgargan. Sahifani yangilang.' });
    }
    if (!p || seen.has(key)) {
      return json(400, { ok: false, error: 'Savat noto‘g‘ri.' });
    }
    seen.add(key);
    const sum = qty * p.price;
    total += sum;
    dbItems.push({ nomi: p.name, miqdor: qty, narx: p.price, summa: sum });
    lines.push(`• ${p.name} — ${qty} dona × ${som(p.price)} = ${som(sum)}`);
  }

  // 1) Avval bazaga yozamiz (muvaffaqiyatsiz bo'lsa ham davom etamiz)
  // db.saveOrder xato tashlamaydi: yozib bo'lmasa logga yozadi va false qaytaradi.
  await db.saveOrder({
    ism: name,
    telefon: phone,
    izoh: note || null,
    suvlar: dbItems,
    jami: total,
    rozilik: true,
    filial,
    til,
  });

  // 2) So'ng Telegram'ga yuboramiz
  const text = [
    '🆕 Yangi buyurtma (Aqualife-Denov)',
    // O'z serverimizdagi nusxa (server.akvalife.uz) — SAYT_NUSXA=server (server/sozlash.sh).
    ...(process.env.SAYT_NUSXA === 'server' ? ['🖥 Server'] : []),
    ...(til === 'ru' ? ['🌐 RU'] : []),
    ...(filial ? [`🪑 Filial ${filial}`] : []),
    ...(unchecked ? ['⚠️ Narxlar tekshirilmadi (baza javob bermadi)'] : []),
    '',
    ...lines,
    '',
    `💰 Jami summa: ${som(total)}`,
    '',
    `👤 Ism: ${name}`,
    `📞 Telefon: ${phone}`,
    `📍 Manzil / izoh: ${note || '—'}`,
  ].join('\n');

  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: chatId, text, disable_web_page_preview: true }),
    });
    const out = await res.json().catch(() => ({}));
    if (!res.ok || !out.ok) {
      console.error('Telegram xatosi:', res.status, out.description);
      return json(502, { ok: false, error: 'Telegram’ga yuborib bo‘lmadi.' });
    }
  } catch (err) {
    console.error('Tarmoq xatosi:', err.message);
    return json(502, { ok: false, error: 'Telegram’ga yuborib bo‘lmadi.' });
  }

  return json(200, { ok: true });
};
