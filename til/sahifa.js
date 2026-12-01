// Ruscha sahifalarni o'zbekcha sahifadan va til/ru.js lug'atidan yasaydi.
//   - hostingda: server.js har so'rovda shu modulni chaqiradi (natija keshlanadi);
//   - Netlify'da: scripts/ru.js (netlify.toml → build.command) ru/index.html va ru/privacy.html yozadi.
// Shuning uchun ruscha matn sahifa HTML'ida tayyor keladi (JavaScript'siz ham ko'rinadi).

'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const LUGAT = path.join(__dirname, 'ru.js');
const SAHIFALAR = { index: 'index.html', privacy: 'privacy.html' };

const T_RE = /\/\*til\*\/([\s\S]*?)\/\*til\*\//;
const DATA_RE = /data:[a-z]+\/[a-z0-9.+-]+;base64,[A-Za-z0-9+/=]+/gi;
const UZ_ONLY_RE = /<!--uz-only-->[\s\S]*?<!--\/uz-only-->\n?/g;

function lugat() {
  delete require.cache[require.resolve(LUGAT)];
  return require(LUGAT);
}

const count = (s, part) => (part ? s.split(part).length - 1 : 0);

// Natija: { html, warnings }. Lug'atdagi bo'lak sahifada topilmasa — ogohlantirish (sahifa baribir yasaladi,
// o'sha joy o'zbekcha qoladi).
function render(name) {
  const file = SAHIFALAR[name];
  if (!file) throw new Error(`Noma'lum sahifa: ${name}`);
  const ru = lugat();
  const warnings = [];
  let s = fs.readFileSync(path.join(ROOT, file), 'utf8');

  // Rasmlar (base64) ichida tasodifan almashtirish bo'lmasligi uchun ularni vaqtincha olib turamiz.
  const saved = [];
  s = s.replace(DATA_RE, (m) => `\u0000${saved.push(m) - 1}\u0000`);

  // Skriptdagi T obyekti alohida almashtiriladi.
  let tJson = null;
  s = s.replace(T_RE, (m, body) => {
    tJson = body;
    return '\u0000T\u0000';
  });

  s = s.replace(UZ_ONLY_RE, '');

  for (const [uz, tarjima] of ru[name] || []) {
    const n = count(s, uz);
    if (!n) {
      warnings.push(`${file}: topilmadi — ${JSON.stringify(uz.length > 90 ? `${uz.slice(0, 90)}…` : uz)}`);
      continue;
    }
    s = s.split(uz).join(tarjima);
  }

  if (tJson !== null) {
    let t;
    try {
      t = JSON.parse(tJson);
    } catch (err) {
      throw new Error(`${file}: /*til*/ obyekti JSON emas: ${err.message}`);
    }
    for (const key of Object.keys(t)) {
      if (!(key in ru.js)) warnings.push(`${file}: til/ru.js → js da "${key}" tarjimasi yo'q`);
      else t[key] = ru.js[key];
    }
    for (const key of Object.keys(ru.js)) {
      if (!(key in t)) warnings.push(`${file}: "${key}" index.html dagi T obyektida yo'q`);
    }
    const out = `/*til*/${JSON.stringify(t, null, 4).replace(/</g, '\\u003c').replace(/\n}$/, '\n  }')}/*til*/`;
    s = s.replace('\u0000T\u0000', () => out);
  } else if (name === 'index') {
    warnings.push(`${file}: /*til*/ … /*til*/ obyekti topilmadi`);
  }

  s = s.replace(/\u0000(\d+)\u0000/g, (m, i) => saved[Number(i)]);
  return { html: s, warnings };
}

// Hosting uchun: fayllar o'zgarmaguncha natija keshda turadi.
const cache = new Map();
function cached(name) {
  const src = path.join(ROOT, SAHIFALAR[name]);
  const key = `${fs.statSync(src).mtimeMs}:${fs.statSync(LUGAT).mtimeMs}`;
  const hit = cache.get(name);
  if (hit && hit.key === key) return hit;
  const { html, warnings } = render(name);
  for (const w of warnings) console.warn(`Tarjima: ${w}`);
  const entry = { key, body: Buffer.from(html, 'utf8'), mtime: new Date(Math.max(fs.statSync(src).mtimeMs, fs.statSync(LUGAT).mtimeMs)) };
  cache.set(name, entry);
  return entry;
}

module.exports = { SAHIFALAR, render, cached };
