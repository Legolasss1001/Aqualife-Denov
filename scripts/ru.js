// Netlify (zaxira sayt) uchun ruscha sahifalarni fayl qilib yozadi: ru/index.html, ru/privacy.html.
// netlify.toml → [build] command = "node scripts/ru.js". Hostingda kerak emas (server.js o'zi yasaydi).
//
//   node scripts/ru.js          — fayllarni yozadi (lug'atda topilmagan bo'laklar haqida ogohlantiradi)
//   node scripts/ru.js --check  — faqat tekshiradi; ogohlantirish bo'lsa 1 kodi bilan tugaydi

'use strict';

const fs = require('fs');
const path = require('path');
const { SAHIFALAR, render } = require('../til/sahifa');

const check = process.argv.includes('--check');
const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'ru');
let warnCount = 0;

if (!check) fs.mkdirSync(OUT, { recursive: true });
for (const name of Object.keys(SAHIFALAR)) {
  const { html, warnings } = render(name);
  for (const w of warnings) console.warn(`⚠️  ${w}`);
  warnCount += warnings.length;
  if (!check) {
    const file = path.join(OUT, `${name}.html`);
    fs.writeFileSync(file, html);
    console.log(`✓ ${path.relative(ROOT, file)} (${Math.round(html.length / 1024)} KB)`);
  }
}

if (check) {
  console.log(warnCount ? `${warnCount} ta ogohlantirish` : '✓ Lug‘at sahifalarga to‘liq mos');
  process.exit(warnCount ? 1 : 0);
}
