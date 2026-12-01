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

**Avtomatik yuklash:** `main` ga har push bo'lganda GitHub Actions (*Hostingga yuklash*) fayllarni FTPS orqali yuklaydi va `tmp/restart.txt` orqali ilovani qayta ishga tushiradi. GitHub → *Settings → Secrets and variables → Actions* bo'limida `FTP_SERVER`, `FTP_USERNAME`, `FTP_PASSWORD` sirlarini qo'shing (FTP hisobi papkasi ilova papkasiga — `akvalife-app` — qaragan bo'lishi kerak).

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
- **O'zbekcha matnni o'zgartirsangiz**, `til/ru.js` dagi mos juftni ham yangilang. Tekshirish: `node til/build.js --check` (topilmagan bo'laklarni ko'rsatadi; ular ruscha sahifada o'zbekcha qolib ketadi).
- **Hostingda** `server.js` ruscha sahifani har safar fayllardan yasaydi (keshlanadi). **Netlify'da** build paytida `node til/build.js` `ru/index.html` va `ru/privacy.html` ni yozadi (`netlify.toml`); `ru/` papkasi git'ga qo'shilmaydi.
- **Til tugmasi** (sarlavhada «UZ | RU»): joriy bo'lim (`#mahsulotlar` va h.k.), `?filial=N` va savat saqlanadi. Tanlov brauzerda eslab qolinadi: «RU» tanlagan mijoz keyingi safar bosh sahifani ochsa, ruschaga o'tadi. Birinchi kirishda hech qayerga yo'naltirilmaydi.

**Menyuning ruscha maydonlari** (hostingdagi `menyu` jadvali): `nomi_ru`, `tavsif_ru`, `narx_matn_ru`. Ustunlar birinchi ishga tushishda qo'shiladi va o'sha paytdagi suvlar lug'atning `menyu` bo'limi bo'yicha bir marta tarjima qilinadi; keyin ularni faqat admin o'zgartiradi (*Tahrirlash* → «Nomi (RU)», «Tavsif (RU)», «Narx matni (RU)»; «Yangi mahsulot» → «Nomi (RU)», «Tavsif (RU)»). Ruscha nomi yo'q suv admin panelda «RU yo'q» belgisi bilan ko'rinadi. `/ru` sahifada ruscha maydon bo'sh bo'lsa, o'zbekchasi ko'rsatiladi. Buyurtmada narx baribir suvning o'zbekcha nomi bo'yicha tekshiriladi.

**Buyurtma tili:** ruscha sahifadan kelgan buyurtmada Telegram xabarida «🌐 RU» qatori bo'ladi; `buyurtmalar` jadvalining `til` ustuniga `uz` yoki `ru` yoziladi (faqat hostingdagi PostgreSQL'da; Supabase'ga yozilmaydi).

**Yandex Metrika:** hisoblagich `114808462` (clickmap, trackLinks, accurateTrackBounce, webvisor) — bosh sahifa, `/ru`, `privacy.html`, `/ru/privacy` da; admin sahifada yo'q. Buyurtma muvaffaqiyatli yuborilgach **`buyurtma`** maqsadi yuboriladi (`order_price` — jami summa, `currency: 'UZS'`). Metrika → *Sozlamalar → Maqsadlar* da «JavaScript-hodisa» turidagi maqsadni `buyurtma` identifikatori bilan yarating. Ism, telefon va izoh maydonlarida `ym-disable-keys` — Vebvizor ularning ichini yozmaydi.
