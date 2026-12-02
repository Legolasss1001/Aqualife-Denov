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
| **Serverga joylash** | `main` ga push, «Avtomatik Merj»dan keyin, qo'lda | o'z serverimizga (server.akvalife.uz) joylash va tekshirish, Telegram — pastda «Server» bo'limi |
| **Sayt nazorati** | har soatda (`:17` da) va qo'lda | hosting (akvalife.uz) va server (server.akvalife.uz): bosh sahifa va `/ru/` ochiladimi; Telegram |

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

**Sayt nazorati:** hosting va serverni alohida tekshiradi (server — faqat `SERVER_HOST` siri bo'lsa). Ochilmasa 1 daqiqadan keyin qayta tekshiradi; yana ochilmasa «🔴 Sayt ochilmayapti — Hosting» yoki «… — Server» (sayt tiklanguncha har soatda) va workflow qizil bo'ladi. Sayt qayta ishlaganda bir marta «🟢 Sayt yana ishlayapti — …».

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
| Serverga joylash (testlar, sozlash, tekshiruv) | ~2–4 daq. (birinchi marta ~5–8 daq.) | o'zgarishlar soniga qarab |

## Server (server.akvalife.uz)

Saytning nusxasi o'z serverimizda ham ishlaydi: Hetzner Cloud, Ubuntu 26.04 (x86_64), manzil **https://server.akvalife.uz**. Jonli sayt (akvalife.uz) hostingda qoladi, Telegram bot ham hostingda — serverdagi nusxa Telegram webhook'ini o'rnatmaydi va o'zgartirmaydi (`telegram`, `telegram-setup`, `kochirish` funksiyalari serverda o'chiq). Serverdagi nusxadan kelgan buyurtmada Telegram xabarida **«🖥 Server»** qatori bo'ladi. Qidiruv tizimlari serverdagi nusxani indekslamaydi (`X-Robots-Tag: noindex`). Admin panel serverda yopiq (`ADMIN_PAROL` berilmaydi).

Serverda avvaldan **OpenClaw** (Telegram bot, `127.0.0.1:18789`) ishlaydi — sayt unga, uning fayllari, xizmatlari va Node.js'iga tegmaydi.

Serverga qo'lda kirish shart emas: hamma narsani **«Serverga joylash»** workflow'i SSH orqali qiladi (`main` yangilanganda, «Avtomatik Merj»dan keyin va *Actions → Serverga joylash → Run workflow*).

### Qaysi kalitlar kerak

GitHub → *Settings → Secrets and variables → Actions → Secrets*:

| Sir | Nima |
| --- | --- |
| `SERVER_HOST` | serverning IP manzili. Bo'lmasa workflow yiqilmaydi — faqat ogohlantiradi, «Sayt nazorati» serverni tekshirmaydi |
| `SERVER_SSH_KEY` | SSH **yopiq** kaliti (parolsiz, masalan ed25519). Uning **ochiq** qismi serverdagi `root` foydalanuvchisining `~/.ssh/authorized_keys` faylida bo'lishi kerak (bir marta qo'shiladi: serverni sozlagan odam yoki Hetzner Cloud Console'dagi veb-konsol orqali) |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID` | avvaldan bor; serverdagi `.env` ga ham yoziladi (buyurtmalar shu chatga keladi) |

*Variables* (ixtiyoriy): `SERVER_USER` — SSH foydalanuvchisi (standart `root`; boshqa foydalanuvchi bo'lsa, unga parolsiz `sudo` kerak), `SERVER_URL` — tekshiriladigan manzil (standart `https://server.akvalife.uz`).

Bundan tashqari: DNS'da `server.akvalife.uz` uchun **A yozuvi** server IP manziliga qaragan bo'lishi kerak (Caddy SSL sertifikatini shundagina oladi). Hetzner Cloud Firewall ishlatilsa, unda ham 22, 80 va 443 ochiq bo'lsin.

### Serverda nima sozlanadi (`server/sozlash.sh`)

Skript har joylashda ishga tushadi va qayta ishga tushirilsa ham xato bermaydi — faqat o'zgarganini o'zgartiradi.

- **Tizim yangilanadi** (kuniga ko'pi bilan bir marta) va **avtomatik xavfsizlik yangilanishlari** (unattended-upgrades) yoqiladi. Server o'zi qayta yoqilmaydi; `nodejs`/`npm` paketlari (OpenClaw'niki bo'lishi mumkin) yangilanmaydi.
- **Firewall (ufw):** kiruvchi faqat 22, 80, 443; chiquvchi cheklanmaydi. Yoqishdan oldin 22-port qoidasi borligi va SSH 22-portda ekani tekshiriladi. Boshqa kiruvchi ruxsatlar olib tashlanadi.
- **SSH:** parol bilan kirish o'chiriladi, faqat kalit (`/etc/ssh/sshd_config.d/00-akvalife.conf`). `authorized_keys` dagi kalitlarga tegilmaydi; birorta ham kalit bo'lmasa, parol o'chirilmaydi.
- **Node.js 22:** serverda Node.js 22 yoki yangisi bo'lsa (`/usr/bin/node`), o'sha ishlatiladi — qayta o'rnatilmaydi va pasaytirilmaydi. Bo'lmasa, sayt uchun alohida Node.js 22 `/opt/akvalife-node` ga o'rnatiladi (nodejs.org, nazorat summasi tekshiriladi) — tizimdagi Node.js o'zgarmaydi.
- **PostgreSQL:** `akvalife` bazasi va foydalanuvchisi. Parol serverning o'zida tasodifiy yaratiladi va faqat `.env` ga yoziladi. Kam xotira sozlamalari (`shared_buffers` 128 MB, 20 ta ulanish, faqat `localhost`) — 4 GB serverning yarmi OpenClaw'ga qoladi. Jadvallar sayt birinchi ishga tushganda o'zi yaratiladi, menyu hozirgi suvlar bilan (ruscha nomlari bilan) to'ldiriladi.
- **Sayt foydalanuvchisi** `akvalife` (tizimga kira olmaydi), kod — `/srv/akvalife` (root'ga tegishli, sayt faqat o'qiydi).
- **`/srv/akvalife/.env`** — faqat `akvalife` foydalanuvchisi o'qiy oladi: `PG*` (serverdagi baza), `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID` (GitHub Secrets'dan, SSH orqali kirishga beriladi — logga chiqmaydi). Qo'lda qo'shilgan qatorlar saqlanadi.
- **systemd xizmati `akvalife`:** `server.js` (`127.0.0.1:3080`); to'xtasa 3 soniyada, server qayta yoqilganda o'zi ishga tushadi.
- **Caddy:** `server.akvalife.uz` → sayt; bepul SSL sertifikatini o'zi oladi va yangilaydi; javoblarda `X-Robots-Tag: noindex`. Caddyfile'da boshqa saytlar bo'lsa, ularga tegilmaydi.

### Joylash qanday o'tadi

testlar → ruscha sahifalar (`node scripts/ru.js --check`) → kod serverga yuboriladi (faqat git'dagi fayllar; `.git`, testlar, workflow'lar va hujjatlarsiz) → `server/sozlash.sh` → `server/joylash.sh tayyorla` (`npm ci --omit=dev` — faqat kerakli paketlar) → `server/joylash.sh almashtir` (xizmat qayta ishga tushadi; sahifa yoki menyu ochilmasa — **avvalgi versiya o'zi qaytariladi**) → `https://server.akvalife.uz`, `/ru/`, `/privacy` va menyu tekshiriladi → Telegram: «🖥 Server yangilandi» + havola, ishlamasa «❌ Serverga joylash ishlamadi» + sabab.

**SSH barmoq izi:** birinchi ulanishda serverning kaliti `server/known_hosts` ga yozilib `main` ga saqlanadi (IP manzilsiz); keyingi joylashlarda server shu bilan tekshiriladi — mos kelmasa, ulanilmaydi. Server qayta o'rnatilsa yoki boshqa serverga o'tilsa, `server/known_hosts` faylini o'chiring (Claude'ga ayting) — keyingi joylashda yangisi saqlanadi.

Hostingdagi yangilanish ishlamay, eski versiya qaytarilsa, «Hostingga yuklash» serverga ham eski versiyani joylaydi.

### Serverni qayta sozlash

*Actions → Serverga joylash → Run workflow* (maydonlarni bo'sh qoldiring). Sozlash va joylash qaytadan o'tadi. Telegram kalitlari o'zgarsa — GitHub Secrets'ni yangilab, shu workflow'ni ishga tushiring. Server qayta yoqilishi kerak bo'lsa (yadro yangilanganda), workflow logida ogohlantirish chiqadi — server avtomatik qayta yoqilmaydi (OpenClaw to'xtab qolmasin).

### Kerak bo'lmasa — o'chirish

1. *Actions → Serverga joylash → Run workflow* → **«ochirish»** maydoniga `OCHIRISH` deb yozing. `server/ochirish.sh` xizmatni, Caddy'dagi `server.akvalife.uz` sozlamasini, bazani (oldin uning oxirgi nusxasi serverda `/root/akvalife-oxirgi-zaxira-SANA.sql.gz` ga olinadi), `/srv/akvalife`, sayt foydalanuvchisini va saytning alohida Node.js'ini o'chiradi. Firewall, SSH sozlamasi, avtomatik yangilanishlar va OpenClaw qoladi. Telegram: «🗑 Serverdagi sayt o'chirildi».
2. Keyin GitHub Secrets'dan `SERVER_HOST` ni o'chiring — aks holda keyingi o'zgarishda sayt qayta joylanadi. «Sayt nazorati» ham serverni tekshirishni to'xtatadi.
3. DNS'dagi `server.akvalife.uz` yozuvini o'chirishingiz mumkin.

**Sinov:** skriptlar Ubuntu 26.04 konteynerida (systemd bilan) sinalgan: toza server va Node.js 22 allaqachon o'rnatilgan server, qayta ishga tushirish, server qayta yoqilishi, xato versiyani qaytarish, SSH barmoq izini tekshirish va o'chirish. `npm test` (`test/server.test.js`) skriptlar va workflow'ning asosiy qoidalarini tekshiradi.
