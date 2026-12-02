# Aqualife-Denov — Claude Code uchun doimiy qoidalar

Sayt: suv yetkazib berish (Denov). Hosting — cPanel Node.js (`server.js`), zaxira — Netlify.
Ish tartibi: vazifa → `claude/...` shoxcha → PR → «Tekshiruv» (npm test) → «Avtomatik Merj» → «Hostingga yuklash» →
joylashdan keyingi tekshiruv → Telegram. Batafsil: README.md → «Avtomatik ish tartibi».

## Har o'zgarishda

- **Testlar.** Har o'zgarishda testlarni (`test/*.test.js`) yangilang yoki qo'shing; PR ochishdan oldin `npm ci && npm test` o'tishi shart. Testni o'tkazish uchun testni o'chirmang, o'tkazib yubormang va kuchsizlantirmang.
- **Shoxcha** nomi `claude/` bilan boshlansin. main'ga to'g'ridan-to'g'ri push qilmang.
- **Dizayn va matnlar.** So'ralmasa sayt dizayni (CSS, joylashuv, ranglar) va matnlarini o'zgartirmang.
- **Kalit va parollar** kodga, testlarga, commit va PR matniga yozilmaydi — faqat muhit o'zgaruvchilari (cPanel) va GitHub Secrets.
- **`.github/`** dagi fayllarni o'zgartirsangiz, foydalanuvchiga albatta ayting: bunday PR avtomatik Merj qilinmaydi, egasi o'zi Merj qiladi.
- **Ikki til.** O'zbekcha matn (`index.html`, `privacy.html`) o'zgarsa, ruschasini ham yangilang: lug'at — `til/ru.js` (`[o'zbekcha, ruscha]` juftlari va skriptdagi `T` obyekti uchun `js` bo'limi). Tekshirish: `node scripts/ru.js --check`.
- **Joylashdan keyingi tekshiruv** kutadigan matnlar `scripts/tekshir.js` dagi `SAHIFALAR` ro'yxatida. Shu matnlar sahifada o'zgarsa, ro'yxatni ham yangilang (aks holda yangilanish avtomatik qaytariladi). `npm test` buni tekshiradi.

## Server (server.akvalife.uz)

Saytning nusxasi o'z serverimizda ham ishlaydi (Hetzner, Ubuntu 26.04). Batafsil: README.md → «Server».

- Joylash — «Serverga joylash» workflow'i (SSH): `server/sozlash.sh` (serverni sozlash, qayta ishga tushirsa bo'ladi) → `server/joylash.sh` (npm ci, xizmat, ishlamasa eski versiya). O'chirish — `server/ochirish.sh` (Run workflow → `ochirish` = `OCHIRISH`).
- Kalitlar (GitHub Secrets): `SERVER_HOST` (IP), `SERVER_SSH_KEY` (yopiq kalit), `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`. Serverdagi `/srv/akvalife/.env` ni sozlash.sh yozadi; PG paroli serverning o'zida yaratiladi.
- Serverda **OpenClaw** (Telegram bot, 127.0.0.1:18789) bor — unga, uning fayllari, xizmatlari va Node.js'iga tegmang. Jonli sayt (akvalife.uz) va Telegram bot hostingda qoladi: serverdagi nusxa (`SAYT_NUSXA=server`) webhook'ni o'rnatmaydi, buyurtma xabarida «🖥 Server» qatori bor.
- `server/known_hosts` — serverning SSH barmoq izi (workflow birinchi ulanishda saqlaydi). Server qayta o'rnatilsa — o'chiring.
- Skriptlarni o'zgartirsangiz: `bash -n`, `shellcheck` va `test/server.test.js`.

## «Oxirgi o'zgarishni bekor qil»

Foydalanuvchi shunday so'rasa: main'dagi oxirgi o'zgarish commitini toping (`git log origin/main`), uni `git revert` qiluvchi `claude/bekor-...` shoxcha va PR oching (PR matnida nima bekor qilinayotganini yozing). Testlar o'tsa, PR avtomatik Merj qilinadi va sayt qayta joylanadi.

## Foydali buyruqlar

- `npm test` — barcha testlar (bazasiz, Telegram'siz).
- `node scripts/ru.js --check` — ruscha lug'at sahifalarga mosmi.
- `node scripts/tekshir.js https://akvalife.uz --toliq` — ishlab turgan saytni tekshirish.
- `PORT=3000 node server.js` — saytni lokal ishga tushirish.
