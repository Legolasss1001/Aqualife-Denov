// Netlify (zaxira sayt) uchun ruscha sahifalarni fayl qilib yozadi: ru/index.html, ru/privacy.html.
// netlify.toml → [build] command = "node til/build.js". Hostingda kerak emas (server.js o'zi yasaydi).
//
//   node til/build.js          — fayllarni yozadi (lug'atda topilmagan bo'laklar haqida ogohlantiradi)
//   node til/build.js --check  — faqat tekshiradi; ogohlantirish bo'lsa 1 kodi bilan tugaydi

'use strict';

const fs = require('fs');
const path = require('path');
const { SAHIFALAR, render } = require('./sahifa');

const check = process.argv.includes('--check');
const OUT = path.join(__dirname, '..', 'ru');
let warnCount = 0;

if (!check) fs.mkdirSync(OUT, { recursive: true });
for (const name of Object.keys(SAHIFALAR)) {
  const { html, warnings } = render(name);
  for (const w of warnings) console.warn(`⚠️  ${w}`);
  warnCount += warnings.length;
  if (!check) {
    const file = path.join(OUT, `${name}.html`);
    fs.writeFileSync(file, html);
    console.log(`✓ ${path.relative(path.join(__dirname, '..'), file)} (${Math.round(html.length / 1024)} KB)`);
  }
}

if (check) {
  console.log(warnCount ? `${warnCount} ta ogohlantirish` : '✓ Lug‘at sahifalarga to‘liq mos');
  process.exit(warnCount ? 1 : 0);
}
