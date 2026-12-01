// Menyuni JSON qilib beruvchi funksiya (faqat hostingda — PGDATABASE bo'lsa).
// Netlify'da (zaxira sayt) 404 qaytaradi va index.html dagi yozilgan menyu ishlatiladi.
// Javob 60 soniya keshlanadi (brauzerda va serverda).

'use strict';

const db = require('../lib/db');

const json = (status, data, cache) => ({
  statusCode: status,
  headers: {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': cache ? 'public, max-age=60' : 'no-store',
    'X-Content-Type-Options': 'nosniff',
  },
  body: JSON.stringify(data),
});

exports.handler = async (event) => {
  if (!process.env.PGDATABASE || !db.usingPostgres) return json(404, { ok: false, error: 'Topilmadi' });
  if (event.httpMethod !== 'GET' && event.httpMethod !== 'HEAD') return json(405, { ok: false, error: 'Faqat GET' });

  try {
    const rows = await db.getMenu();
    const menyu = rows.map((m) => ({
      id: m.id,
      nomi: m.nomi,
      tavsif: m.tavsif,
      toifa: m.toifa,
      narx: m.narx,
      narx_matn: m.narx_matn,
      belgi: m.belgi,
      mavjud: m.mavjud,
      // Ruscha sahifa (/ru) uchun; bo'sh bo'lsa o'zbekchasi ko'rsatiladi.
      nomi_ru: m.nomi_ru || null,
      tavsif_ru: m.tavsif_ru || null,
      narx_matn_ru: m.narx_matn_ru || null,
    }));
    return json(200, { ok: true, menyu }, true);
  } catch (err) {
    console.error('Menyu xatosi:', err.message);
    return json(503, { ok: false, error: 'Menyuni olib bo‘lmadi' });
  }
};
