# Aqualife-Denov 
Сурхондаре буйлаб ичимлик сувларини етказиш.
Муаммо: Мижозлар телефонда буюртма беришга кийналади.
Ечим: сайт оркали 1 дакикада буюртма бериш.

## cPanel hostingga joylash (Node.js)

Sayt Netlify'da ham ishlashda davom etadi. Hostingda esa `server.js` statik sahifalarni beradi va `/.netlify/functions/order`, `telegram`, `telegram-setup` so'rovlarini `netlify/functions/` dagi funksiyalarga uzatadi.

**Node.js ilovani sozlash** (cPanel → *Setup Node.js App* → *Create Application*):

| Maydon | Qiymat |
| --- | --- |
| Node.js version | 22 |
| Application mode | Production |
| Application root | `akvalife-app` |
| Application startup file | `server.js` |

**Muhit o'zgaruvchilari** (shu sahifadagi *Environment variables* bo'limida):

- `TELEGRAM_BOT_TOKEN`
- `TELEGRAM_CHAT_ID`
- `SUPABASE_URL`
- `SUPABASE_SECRET_KEY`

O'zgaruvchilarni qo'shgach, *Restart* tugmasini bosing.

**Avtomatik yuklash:** `main` ga har push bo'lganda (va «Avtomatik Merj»dan keyin) GitHub Actions (*Hostingga yuklash*) fayllarni FTPS orqali yuklaydi va `tmp/restart.txt` orqali ilovani qayta ishga tushiradi. GitHub → *Settings → Secrets and variables → Actions* bo'limida `FTP_SERVER`, `FTP_USERNAME`, `FTP_PASSWORD` sirlarini qo'shing (FTP hisobi papkasi ilova papkasiga — `akvalife-app` — qaragan bo'lishi kerak).

## Buyurtmalar bazasi: hostingdagi PostgreSQL

Hostingda buyurtmalar cPanel'dagi PostgreSQL bazasiga yoziladi. Netlify'da (zaxira sayt) `PGDATABASE` yo'q, shuning uchun u Supabase bilan ishlashda davom etadi. Baza kodi — `netlify/lib/db.js`; jadval birinchi ulanishda o'zi yaratiladi.

1. cPanel → *PostgreSQL Databases*: baza va foydalanuvchi yarating, foydalanuvchini bazaga qo'shing.
2. *Setup Node.js App* → *Environment variables* ga qo'shing (mavjudlariga qo'shimcha):
   - `PGHOST` = `localhost`
   - `PGDATABASE` — baza nomi
   - `PGUSER` — foydalanuvchi nomi
   - `PGPASSWORD` — foydalanuvchi paroli
3. Shu sahifada **«Установить NPM пакеты»** (*Run NPM Install*) tugmasini bosing (`pg` paketi o'rnatiladi), so'ng *Restart*.
4. **Ko'chirish:** brauzerda `https://DOMEN/.netlify/functions/kochirish` ni bir marta oching. Jadval bo'sh bo'lsa, Supabase'dagi barcha buyurtmalar ko'chiriladi (buning uchun `SUPABASE_URL` va `SUPABASE_SECRET_KEY` hali turgan bo'lishi kerak). Jadvalda buyurtma bo'lsa, sahifa hech narsa qilmaydi.

**Kunlik zaxira** (cPanel → *Cron Jobs*, har kuni 03:00):

```
0 3 * * * curl -s https://DOMEN/.netlify/functions/zaxira > /dev/null
```

Zaxira `~/zaxira/buyurtmalar-YYYY-MM-DD.sql.gz` ga saqlanadi va Telegram'ga (`TELEGRAM_CHAT_ID`) yuboriladi; 14 kundan eskilari o'chiriladi. Kuniga bir martadan ko'p olinmaydi.

**Zaxiradan tiklash** (cPanel → *Terminal*):

```
gunzip -c buyurtmalar-YYYY-MM-DD.sql.gz | psql -h localhost -U FOYDALANUVCHI BAZA
```

## Admin panel, menyu va filial QR-kodlari (faqat hostingda)

Hostingda menyu PostgreSQL'dagi `menyu` jadvalida saqlanadi (birinchi ulanishda o'zi yaratiladi va saytdagi hozirgi 3 ta mahsulot bilan to'ldiriladi). Sayt ochilganda menyuni `/.netlify/functions/menyu` dan oladi; olib bo'lmasa (masalan Netlify'da) `index.html` dagi yozilgan menyu ko'rinadi. Buyurtma narxlari brauzerdan emas, bazadagi menyudan olinadi.

1. *Setup Node.js App* → *Environment variables* ga qo'shing:
   - `ADMIN_PAROL` — admin paroli, **kamida 10 ta belgi** (bo'lmasa yoki qisqa bo'lsa, admin sahifa yopiq turadi).
2. **«Установить NPM пакеты»** (*Run NPM Install*) tugmasini bosing (`qrcode` paketi o'rnatiladi), so'ng *Restart*.
3. Admin sahifa: `https://DOMEN/admin` — narxlar, «Tugadi / Bor», tahrirlash, o'chirish, yangi mahsulot. Kirish 30 kun saqlanadi; `ADMIN_PAROL` o'zgartirilsa, barcha kirishlar bekor bo'ladi. Bitta IP'dan 15 daqiqada 5 marta noto'g'ri parol kiritilsa, kirish vaqtincha to'xtatiladi.
4. **Filial QR-kodlari:** admin sahifadagi «Filial QR-kodlari» bo'limiga filiallar sonini kiriting → chop etishga tayyor sahifa ochiladi (A4 varaqqa 6 tadan). Har bir QR `https://DOMEN/?filial=N` ni ochadi; savatda va buyurtma oynasida «🪑 Filial N» ko'rinadi, Telegram xabarida ham shu qator bo'ladi va buyurtma bazaga filial raqami bilan yoziladi.

## Ikki til (o'zbekcha / ruscha) va Yandex Metrika

**Ruscha sahifalar:** `https://DOMEN/ru` (`/ru/`) va `https://DOMEN/ru/privacy`. Ruscha matn sahifa HTML'ida serverdan tayyor keladi (JavaScript'siz ham ko'rinadi). Ikkala tilda `hreflang` (uz, ru, x-default = uz) va `canonical` bor.

- **Lug'at:** barcha ruscha matnlar faqat `til/ru.js` da. O'zbekcha matnlar `index.html` va `privacy.html` da qoladi; ruscha sahifa ulardan lug'atdagi `[o'zbekcha, ruscha]` juftlari bo'yicha yasaladi (`til/sahifa.js`). Skriptdagi xabarlar (savat, xatolar va h.k.) — `index.html` dagi `T` obyekti (`/*til*/ … /*til*/`) va lug'atning `js` bo'limi.
- **O'zbekcha matnni o'zgartirsangiz**, `til/ru.js` dagi mos juftni ham yangilang. Tekshirish: `node scripts/ru.js --check` (topilmagan bo'laklarni ko'rsatadi; ular ruscha sahifada o'zbekcha qolib ketadi).
- **Hostingda** `server.js` ruscha sahifani har safar fayllardan yasaydi (keshlanadi). **Netlify'da** build paytida `node scripts/ru.js` `ru/index.html` va `ru/privacy.html` ni yozadi (`netlify.toml`); `ru/` papkasi git'ga qo'shilmaydi.
- **Til tugmasi** (sarlavhada «UZ | RU»): joriy bo'lim (`#mahsulotlar` va h.k.), `?filial=N` va savat saqlanadi. Tanlov brauzerda eslab qolinadi: «RU» tanlagan mijoz keyingi safar bosh sahifani ochsa, ruschaga o'tadi. Birinchi kirishda hech qayerga yo'naltirilmaydi.

**Menyuning ruscha maydonlari** (hostingdagi `menyu` jadvali): `nomi_ru`, `tavsif_ru`, `narx_matn_ru`. Ustunlar birinchi ishga tushishda qo'shiladi va o'sha paytdagi suvlar lug'atning `menyu` bo'limi bo'yicha bir marta tarjima qilinadi; keyin ularni faqat admin o'zgartiradi (*Tahrirlash* → «Nomi (RU)», «Tavsif (RU)», «Narx matni (RU)»; «Yangi mahsulot» → «Nomi (RU)», «Tavsif (RU)»). Ruscha nomi yo'q suv admin panelda «RU yo'q» belgisi bilan ko'rinadi. `/ru` sahifada ruscha maydon bo'sh bo'lsa, o'zbekchasi ko'rsatiladi. Buyurtmada narx baribir suvning o'zbekcha nomi bo'yicha tekshiriladi.

**Buyurtma tili:** ruscha sahifadan kelgan buyurtmada Telegram xabarida «🌐 RU» qatori bo'ladi; `buyurtmalar` jadvalining `til` ustuniga `uz` yoki `ru` yoziladi (faqat hostingdagi PostgreSQL'da; Supabase'ga yozilmaydi).

**Yandex Metrika:** hisoblagich `114808462` (clickmap, trackLinks, accurateTrackBounce, webvisor) — bosh sahifa, `/ru`, `privacy.html`, `/ru/privacy` da; admin sahifada yo'q. Buyurtma muvaffaqiyatli yuborilgach **`buyurtma`** maqsadi yuboriladi (`order_price` — jami summa, `currency: 'UZS'`). Metrika → *Sozlamalar → Maqsadlar* da «JavaScript-hodisa» turidagi maqsadni `buyurtma` identifikatori bilan yarating. Ism, telefon va izoh maydonlarida `ym-disable-keys` — Vebvizor ularning ichini yozmaydi.

## Avtomatik ish tartibi

Siz Claude Code'ga vazifa berasiz → Claude `claude/...` shoxchada ishlab PR ochadi → testlar o'tsa PR o'zi Merj bo'ladi → sayt hostingga joylanadi → sayt tekshiriladi → natija Telegram'ga keladi.

| Workflow | Qachon | Nima qiladi |
| --- | --- | --- |
| **Tekshiruv** | har PR'da, `main` ga har push'da | `npm test` (bazasiz va Telegram'siz) |
| **Avtomatik Merj** | «Tekshiruv» PR uchun tugaganda | shartlarga mos PR'ni squash Merj qiladi va «Hostingga yuklash»ni ishga tushiradi |
| **Hostingga yuklash** | `main` ga push, «Avtomatik Merj»dan keyin, qo'lda | FTPS orqali yuklash, ~1–2 daqiqadan keyin saytni tekshirish, kerak bo'lsa eski versiyani qaytarish, Telegram |
| **Sayt nazorati** | har soatda (`:17` da) va qo'lda | bosh sahifa va `/ru/` ochiladimi; Telegram |

**Testlar** (`npm test`, Node'ning o'z `node --test` vositasi, qo'shimcha kutubxonasiz): `server.js` bazasiz ishga tushiriladi va `/`, `/ru/`, `/privacy`, `/ru/privacy`, `/admin` tekshiriladi (Metrika, hreflang, asosiy bo'limlar); `node scripts/ru.js --check`; buyurtma funksiyasi noto'g'ri buyurtmalarni (bo'sh ism, noto'g'ri telefon, menyuda yo'q suv, o'zgartirilgan narx va h.k.) rad etishi. Testlar haqiqiy Telegram'ga yozmaydi va haqiqiy bazaga ulanmaydi.

### Qaysi PR avtomatik Merj bo'ladi

Hammasi bajarilsa:

- shoxcha nomi `claude/` bilan boshlanadi (Claude Code ochgan PR), PR shu repozitoriydan va `main` ga;
- PR'ni repozitoriy egasi ochgan (Claude Code PR'lari sizning nomingizdan ochiladi);
- PR qoralama (draft) emas;
- `.github/` papkasidagi fayllarni o'zgartirmaydi;
- «Tekshiruv» o'tgan va shundan keyin PR'ga yangi commit qo'shilmagan.

**Siz o'zingiz Merj qilasiz:** boshqa nomdagi shoxchalar, draft PR'lar va `.github/` ni o'zgartirgan PR'lar (ularga «Bu PR'ni egasi o'zi Merj qiladi» izohi qoldiriladi). Testlar o'tmagan PR Merj qilinmaydi. Siz Merj qilganingizda ham sayt avtomatik joylanadi va tekshiriladi.

### Joylashdan keyin

1–2 daqiqa kutib `/`, `/ru/`, `/privacy` va menyu ma'lumoti (`/.netlify/functions/menyu`) tekshiriladi (kutilgan matnlar — `scripts/tekshir.js`).

- O'tsa — Telegram: «✅ Sayt yangilandi», o'zgarish nomi va GitHub havolasi.
- O'tmasa — `main` ga oxirgi o'zgarishni bekor qiluvchi (revert) commit qo'shiladi, eski versiya qayta yuklanib yana tekshiriladi; Telegram: «❌ Yangilanish ishlamadi, eski versiya qaytarildi» va sabab.
- Qaytarishdan keyin ham ochilmasa — «🆘 Sayt ochilmayapti, darhol tekshiring».
- Sayt yuklashdan **oldin** ham ochilmayotgan bo'lsa (hosting yoki baza muammosi), o'zgarish qaytarilmaydi — darhol «🆘» xabari keladi.

**Sayt nazorati:** ochilmasa 1 daqiqadan keyin qayta tekshiradi; yana ochilmasa «🔴 Sayt ochilmayapti» (sayt tiklanguncha har soatda) va workflow qizil bo'ladi. Sayt qayta ishlaganda bir marta «🟢 Sayt yana ishlayapti».

### «Oxirgi o'zgarishni bekor qil»

- **Claude orqali:** Claude Code'ga «oxirgi o'zgarishni bekor qil» deb yozing. Claude `main` dagi oxirgi o'zgarishni bekor qiluvchi (revert) PR ochadi; testlar o'tsa u avtomatik Merj bo'ladi va eski versiya joylanadi.
- **O'zingiz:** GitHub'da Merj bo'lgan PR sahifasida **Revert** tugmasini bosing → ochilgan PR'ni Merj qiling (bu shoxcha `claude/` emas, shuning uchun Merj'ni o'zingiz bosasiz) → sayt avtomatik joylanadi.

### Sozlash (bir marta)

GitHub → *Settings → Secrets and variables → Actions*:

- **Secrets:** `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID` (bo'lmasa xabar yuborilmaydi, workflow faqat ogohlantiradi); `FTP_SERVER`, `FTP_USERNAME`, `FTP_PASSWORD` (avvaldan bor).
- **Variables (ixtiyoriy):** `SITE_URL` — tekshiriladigan manzil, bo'lmasa `https://akvalife.uz`.

«Avtomatik Merj» va «Sayt nazorati» faqat `main` dagi versiyadan ishlaydi — ular shu o'zgarishlar `main` ga tushgandan keyin ishga tushadi. GitHub jadvaldagi (har soatlik) workflow'larni repozitoriyda 60 kun faollik bo'lmasa o'chirib qo'yadi — *Actions → Sayt nazorati → Enable workflow* bilan yoqiladi.

### Actions daqiqalari

Repozitoriy ochiq (public) — GitHub Actions daqiqalari bepul va cheklanmagan. Taxminiy sarf (yopiq repozitoriy bo'lsa, bepul limit oyiga 2000 daqiqa):

| Ish | Bir marta | Oyiga taxminan |
| --- | --- | --- |
| Sayt nazorati (har soatda, ~1 daq.) | 1 daq. | ~720 daq. |
| Tekshiruv (har PR yangilanishi va `main` ga push) | ~1 daq. | o'zgarishlar soniga qarab |
| Avtomatik Merj | <1 daq. | o'zgarishlar soniga qarab |
| Hostingga yuklash (kutish va tekshiruv bilan) | ~3–5 daq., qaytarishda ~8 daq. | o'zgarishlar soniga qarab |
