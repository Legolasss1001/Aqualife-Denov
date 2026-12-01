// Saytni tashqaridan tekshiradi: sahifalar ochiladimi va ularda kutilgan matn bormi.
//   node scripts/tekshir.js https://akvalife.uz            — bosh sahifa va /ru/ (Sayt nazorati)
//   node scripts/tekshir.js https://akvalife.uz --toliq    — + /privacy va menyu ma'lumoti (joylashdan keyin)
//   … --faqat-ochilish  — matnni tekshirmaydi, faqat ochilishini (joylashdan oldingi holatni bilish uchun)
// Natija: kod 0 — hammasi joyida, kod 1 — nimadir ishlamadi (sababi chiqariladi va GitHub Actions'da
// `sabab` chiqishiga yoziladi).
//
// Kutilgan matnlar shu yerda. Sahifadagi shu matnlar o'zgartirilsa, bu ro'yxatni ham yangilang —
// npm test (test/sahifalar.test.js) ularni lokal serverda tekshiradi.

'use strict';

const fs = require('fs');

const SAHIFALAR = [
  { yol: '/', nom: 'Bosh sahifa', bor: ['<html lang="uz"', 'id="mahsulotlar"', 'id="orderForm"', 'Mahsulotlar va narxlar', '114808462'] },
  { yol: '/ru/', nom: 'Ruscha sahifa', bor: ['<html lang="ru"', 'id="mahsulotlar"', 'id="orderForm"', 'Продукция и цены', '114808462'] },
  { yol: '/privacy', nom: 'Maxfiylik siyosati', toliq: true, bor: ['<h1>Maxfiylik siyosati</h1>', '114808462'] },
];
const MENYU = '/.netlify/functions/menyu';

const URINISH = 3; // har bir manzil uchun
const ORALIQ_MS = 15000; // urinishlar orasida (hosting ilovasi qayta ishga tushayotgan bo'lishi mumkin)
const TIMEOUT_MS = 30000;

const kut = (ms) => new Promise((r) => setTimeout(r, ms));

async function ol(url) {
  const res = await fetch(url, {
    headers: { 'Cache-Control': 'no-cache', 'User-Agent': 'Aqualife-sayt-tekshiruvi' },
    redirect: 'follow',
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  return { status: res.status, body: await res.text() };
}

// Bitta tekshiruv: muvaffaqiyatsiz bo'lsa sabab matnini qaytaradi, aks holda null.
async function sahifaXatosi(base, s, matn) {
  const { status, body } = await ol(base + s.yol);
  if (status !== 200) return `${s.nom} (${s.yol}): HTTP ${status}`;
  if (!matn) return null;
  const yoq = s.bor.filter((m) => !body.includes(m));
  if (yoq.length) return `${s.nom} (${s.yol}): kutilgan matn yo‘q — ${yoq.map((m) => `«${m}»`).join(', ')}`;
  return null;
}

async function menyuXatosi(base) {
  const { status, body } = await ol(base + MENYU);
  if (status !== 200) return `Menyu ma’lumoti: HTTP ${status}`;
  let d;
  try {
    d = JSON.parse(body);
  } catch {
    return 'Menyu ma’lumoti: JSON emas';
  }
  if (!d.ok || !Array.isArray(d.menyu) || !d.menyu.length) return 'Menyu ma’lumoti: ro‘yxat bo‘sh';
  if (!d.menyu.every((m) => typeof m.nomi === 'string' && Number(m.narx) >= 0)) return 'Menyu ma’lumoti: noto‘g‘ri format';
  return null;
}

async function urin(fn, nom) {
  let oxirgi = null;
  for (let i = 1; i <= URINISH; i++) {
    try {
      oxirgi = await fn();
    } catch (err) {
      oxirgi = `${nom}: ${err.name === 'TimeoutError' ? 'javob kelmadi (30 soniya)' : err.message}`;
    }
    if (!oxirgi) return null;
    if (i < URINISH) await kut(ORALIQ_MS);
  }
  return oxirgi;
}

// Natija: sabablar ro'yxati (bo'sh — hammasi joyida).
async function tekshir(base, { toliq = false, menyu = toliq, matn = true } = {}) {
  base = String(base).replace(/\/+$/, '');
  const sabablar = [];
  for (const s of SAHIFALAR) {
    if (s.toliq && !toliq) continue;
    const x = await urin(() => sahifaXatosi(base, s, matn), s.nom);
    console.log(x ? `✗ ${x}` : `✓ ${s.nom} (${s.yol})`);
    if (x) sabablar.push(x);
  }
  if (menyu) {
    const x = await urin(() => menyuXatosi(base), 'Menyu ma’lumoti');
    console.log(x ? `✗ ${x}` : '✓ Menyu ma’lumoti');
    if (x) sabablar.push(x);
  }
  return sabablar;
}

module.exports = { SAHIFALAR, tekshir };

if (require.main === module) {
  const base = process.argv[2];
  if (!/^https?:\/\//.test(base || '')) {
    console.error('Foydalanish: node scripts/tekshir.js https://sayt.uz [--toliq]');
    process.exit(2);
  }
  const opts = { toliq: process.argv.includes('--toliq'), matn: !process.argv.includes('--faqat-ochilish') };
  tekshir(base, opts).then((sabablar) => {
    if (process.env.GITHUB_OUTPUT) {
      fs.appendFileSync(process.env.GITHUB_OUTPUT, `sabab=${sabablar.join('; ').replace(/[\r\n]+/g, ' ')}\n`);
    }
    process.exit(sabablar.length ? 1 : 0);
  });
}
