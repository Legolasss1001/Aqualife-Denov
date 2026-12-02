// Ruscha tarjima lug'ati — saytdagi barcha ruscha matnlar faqat shu faylda.
//
// O'zbekcha matnlar index.html va privacy.html da qoladi. Ruscha sahifalar (/ru, /ru/privacy)
// shu lug'at bo'yicha o'zbekcha sahifadan yasaladi (til/sahifa.js):
//   index, privacy — [o'zbekcha bo'lak, ruscha bo'lak] juftlari. O'zbekcha bo'lak HTML'dagi bilan
//                    harfma-harf bir xil bo'lishi kerak (barcha uchragan joylari almashtiriladi).
//                    index.html yoki privacy.html dagi matn o'zgartirilsa, shu yerdagi juftni ham
//                    yangilang. Tekshirish: node scripts/ru.js --check
//   js             — index.html skriptidagi T obyekti (/*til*/ … /*til*/) uchun ruscha matnlar.
//   menyu          — bazadagi menyuning ruscha ustunlarini birinchi marta to'ldirish uchun
//                    (nomi_ru, tavsif_ru, narx_matn_ru). Keyin ularni faqat admin o'zgartiradi.

'use strict';

const SITE = 'https://burgersmash.uz';

// Ikkala sahifada bir xil uchraydigan bo'laklar.
const UMUMIY = [
  ['<html lang="uz">', '<html lang="ru">'],
  ['aria-label="Aqualife-Denov, bosh sahifa"', 'aria-label="Aqualife-Denov, главная страница"'],
  ['alt="Aqualife logotipi"', 'alt="Логотип Aqualife"'],
  ['<div class="lang" role="group" aria-label="Til">', '<div class="lang" role="group" aria-label="Язык">'],
];

const index = [
  ...UMUMIY,

  // <head>
  ['<title>Aqualife-Denov | 19 L qadoqlangan ichimlik suvi</title>',
    '<title>Aqualife-Denov | Питьевая вода 19 л с доставкой</title>'],
  ['<meta name="description" content="Aqualife-Denov: 19 L, 10 L va 5 L qadoqlangan ichimlik suvi. Ishlab chiqaruvchidan ulgurji narxlarda, Denov bo‘ylab yetkazib berish.">',
    '<meta name="description" content="Aqualife-Denov: питьевая вода в бутылях 19 л, 10 л и 5 л. Оптовые цены от производителя, доставка по Денау.">'],
  [`<link rel="canonical" href="${SITE}/">`, `<link rel="canonical" href="${SITE}/ru/">`],
  ['<meta property="og:title" content="Aqualife-Denov | 19 L qadoqlangan ichimlik suvi">',
    '<meta property="og:title" content="Aqualife-Denov | Питьевая вода 19 л с доставкой">'],
  ['<meta property="og:description" content="19 L, 10 L va 5 L qadoqlangan ichimlik suvi ishlab chiqaruvchidan. Denov bo‘ylab yetkazib berish.">',
    '<meta property="og:description" content="Питьевая вода в бутылях 19 л, 10 л и 5 л от производителя. Доставка по Денау.">'],
  [`<meta property="og:url" content="${SITE}/">`, `<meta property="og:url" content="${SITE}/ru/">`],
  ['<meta property="og:locale" content="uz_UZ">\n<meta property="og:locale:alternate" content="ru_RU">',
    '<meta property="og:locale" content="ru_RU">\n<meta property="og:locale:alternate" content="uz_UZ">'],

  // Sarlavha
  ['<a href="#biz-haqimizda">Biz haqimizda</a>', '<a href="#biz-haqimizda">О нас</a>'],
  ['<a href="#mahsulotlar">Mahsulotlar</a>', '<a href="#mahsulotlar">Продукция</a>'],
  ['<a href="#afzalliklar">Afzalliklar</a>', '<a href="#afzalliklar">Преимущества</a>'],
  ['<a href="#aloqa">Aloqa</a>', '<a href="#aloqa">Контакты</a>'],
  ['<a href="/" hreflang="uz" lang="uz" data-lang="uz" class="on" aria-current="page">UZ</a>',
    '<a href="/" hreflang="uz" lang="uz" data-lang="uz">UZ</a>'],
  ['<a href="/ru/" hreflang="ru" lang="ru" data-lang="ru">RU</a>',
    '<a href="/ru/" hreflang="ru" lang="ru" data-lang="ru" class="on" aria-current="page">RU</a>'],
  ['aria-label="Qo‘ng‘iroq">', 'aria-label="Позвонить">'],
  ['<span class="t">Qo‘ng‘iroq</span>', '<span class="t">Позвонить</span>'],

  // Bosh qism
  ['<h1>Surxondaryo uchun toza ichimlik suvi</h1>', '<h1>Чистая питьевая вода для Сурхандарьи</h1>'],
  ['<p class="lead">19 litrlik qadoqlangan suv to‘g‘ridan-to‘g‘ri ishlab chiqaruvchidan: ko‘p bosqichli filtrlash, kimyoviy qo‘shimchalarsiz, hamyonbop narxda.</p>',
    '<p class="lead">Вода в 19-литровых бутылях напрямую от производителя: многоступенчатая фильтрация, без химических добавок, по доступной цене.</p>'],
  ['<a class="btn btn-green" href="tel:+998950091980">Buyurtma berish</a>',
    '<a class="btn btn-green" href="tel:+998950091980">Заказать</a>'],
  ['<a class="btn btn-line" href="#mahsulotlar">Narxlarni ko‘rish</a>',
    '<a class="btn btn-line" href="#mahsulotlar">Посмотреть цены</a>'],
  ['alt="Aqualife 19 litrlik ichimlik suvi: tabiatning toza ne’mati, narxi 12 000 so‘m"',
    'alt="Питьевая вода Aqualife 19 литров: чистый дар природы, цена 12 000 сум"'],

  // Biz haqimizda
  ['<h2 class="section-title">Biz haqimizda</h2>', '<h2 class="section-title">О нас</h2>'],
  ['<p>“AQUALIFE” kompaniyasi 2004-yilda tashkil etilgan. Asosiy faoliyatimiz gazlangan va gazlanmagan ichimlik suvini ishlab chiqarish hamda ulgurji narxlarda sotishdan iborat. Suvimiz bir necha bosqichli filtrlash jarayonidan o‘tadi, tarkibida kimyoviy qo‘shimchalar yo‘q va barcha xalqaro sifat standartlariga to‘liq javob beradi.</p>',
    '<p>Компания «AQUALIFE» основана в 2004 году. Мы производим газированную и негазированную питьевую воду и продаём её по оптовым ценам. Наша вода проходит многоступенчатую фильтрацию, не содержит химических добавок и полностью соответствует международным стандартам качества.</p>'],
  ['<p>Biz nafaqat yetkazib beruvchi, balki bevosita ishlab chiqaruvchimiz. Shuning uchun mahsulotimiz har qanday do‘kondagidan sezilarli darajada arzon tushadi. Asosiy maqsadimiz: aholini salomatlik uchun foydali, xavfsiz va sifatli ichimlik suvi bilan ta’minlash hamda uni ko‘rsatilgan manzilga tez va qulay yetkazib berish.</p>',
    '<p>Мы не просто поставщик, а сам производитель. Поэтому наша вода заметно дешевле, чем в любом магазине. Наша главная цель — обеспечить людей полезной для здоровья, безопасной и качественной питьевой водой и быстро и удобно доставить её по указанному адресу.</p>'],
  ['<p>“AQUALIFE” yuqori sifat toifasidagi, o‘ta toza va fiziologik jihatdan foydali idishdagi suvni ishlab chiqaruvchi kam sonli kompaniyalardan biri. Sifatli suv iste’mol qilish faqat yuqori daromadli insonlarning imtiyozi bo‘lib qolmasligi uchun narxlarni arzon va hamyonbop saqlaymiz.</p>',
    '<p>«AQUALIFE» — одна из немногих компаний, которые производят бутилированную воду высшей категории качества: очень чистую и физиологически полезную. Мы держим цены низкими и доступными, чтобы качественная вода не была привилегией только людей с высоким доходом.</p>'],
  ['<span>yildan beri suv ishlab chiqaramiz</span>', '<span>года производим воду</span>'],
  ['<span>bevosita ishlab chiqaruvchi, vositachilarsiz</span>', '<span>напрямую от производителя, без посредников</span>'],
  ['<span>kimyoviy qo‘shimcha suv tarkibida</span>', '<span>химических добавок в составе воды</span>'],

  // Mahsulotlar
  ['<h2 class="section-title">Mahsulotlar va narxlar</h2>', '<h2 class="section-title">Продукция и цены</h2>'],
  ['<p class="section-sub">Qadoqlangan ichimlik suvi uch xil hajmda. Ulgurji buyurtma uchun qo‘ng‘iroq qiling.</p>',
    '<p class="section-sub">Питьевая вода в бутылях трёх объёмов. Для оптового заказа позвоните нам.</p>'],
  ['aria-label="Bo‘limlar"', 'aria-label="Разделы"'],
  ['data-filter="all">Hammasi</button>', 'data-filter="all">Все</button>'],
  ['data-filter="5">5L suvlar</button>', 'data-filter="5">Вода 5 л</button>'],
  ['data-filter="10">10L suvlar</button>', 'data-filter="10">Вода 10 л</button>'],
  ['data-filter="19">19L suvlar <span', 'data-filter="19">Вода 19 л <span'],
  ['data-filter="0.5">0.5L ichimliklar</button>', 'data-filter="0.5">Напитки 0,5 л</button>'],
  ['title="Eng ko‘p sotiladigan">Hit</span>', 'title="Самый популярный">Хит</span>'],
  ['href="#savat">Savat</a>', 'href="#savat">Корзина</a>'],
  ['aria-label="Aqualife 5 va 10 litrlik suv butilkalari"', 'aria-label="Бутылки воды Aqualife 5 и 10 литров"'],
  ['aria-label="Aqualife 19 litrlik suv butilkasi"', 'aria-label="Бутыль воды Aqualife 19 литров"'],
  ['<span class="badge">Asosiy mahsulot</span>', '<span class="badge">Основной товар</span>'],
  ['<small>L</small>', '<small>л</small>'],
  ['<h3>Qadoqlangan ichimlik suvi</h3>', '<h3>Питьевая вода в бутылях</h3>'],
  ['<small>so‘m</small>', '<small>сум</small>'],
  ['">Savatga</button>', '">В корзину</button>'],

  // Savat
  ['<h3>Savat</h3>', '<h3>Корзина</h3>'],
  ['Savat hozircha bo‘sh. Suvni tanlab, «Savatga» tugmasini bosing.', 'Корзина пока пуста. Выберите воду и нажмите «В корзину».'],
  ['Jami: <b id="cartTotal">0 so‘m</b>', 'Итого: <b id="cartTotal">0 сум</b>'],
  ['id="orderBtn" disabled>Buyurtma berish</button>', 'id="orderBtn" disabled>Оформить заказ</button>'],
  ['<p class="note">Buyurtma berish uchun:', '<p class="note">Заказ по телефону:'],

  // Afzalliklar
  ['<h2 class="section-title">Nima uchun Aqualife</h2>', '<h2 class="section-title">Почему Aqualife</h2>'],
  ['<p class="section-sub">Suv tozaligi va xavfsizligiga ishonch hosil qilishingiz uchun.</p>',
    '<p class="section-sub">Чтобы вы были уверены в чистоте и безопасности воды.</p>'],
  ['<h3>Ko‘p bosqichli filtrlash</h3><p>Suv bir necha tozalash bosqichidan o‘tadi.</p>',
    '<h3>Многоступенчатая фильтрация</h3><p>Вода проходит несколько этапов очистки.</p>'],
  ['<h3>Kimyoviy qo‘shimchalarsiz</h3><p>Tarkibida kimyoviy qo‘shimcha yo‘q.</p>',
    '<h3>Без химических добавок</h3><p>В составе нет никакой химии.</p>'],
  ['<h3>Xalqaro standartlarga mos</h3><p>Sifat jahon talablariga to‘liq javob beradi.</p>',
    '<h3>Соответствует международным стандартам</h3><p>Качество полностью отвечает мировым требованиям.</p>'],
  ['<h3>Doimiy sifat nazorati</h3><p>Yetakchi mutaxassislarimiz suvni muntazam tekshiradi.</p>',
    '<h3>Постоянный контроль качества</h3><p>Наши ведущие специалисты регулярно проверяют воду.</p>'],
  ['<h3>Ishlab chiqaruvchidan arzon narx</h3><p>Vositachi yo‘q, shuning uchun do‘kondagidan arzon.</p>',
    '<h3>Низкая цена от производителя</h3><p>Без посредников, поэтому дешевле, чем в магазине.</p>'],
  ['<h3>Tez va qulay yetkazib berish</h3><p>Suvni ko‘rsatgan manzilingizga olib boramiz.</p>',
    '<h3>Быстрая и удобная доставка</h3><p>Привезём воду по вашему адресу.</p>'],

  // Tumanlar bo'limlari
  ['<h2 class="section-title">Tumanlar bo‘limlari</h2>', '<h2 class="section-title">Районные отделения</h2>'],
  ['<span>Barcha tuman bo‘limlari har kuni <b>10:00 dan 23:00 gacha</b> ishlaydi.</span>',
    '<span>Все районные отделения работают <b>ежедневно с 10:00 до 23:00</b>.</span>'],
  ['Har kuni 10:00–23:00</p>', 'Ежедневно 10:00–23:00</p>'],
  ['<h3>Denov</h3>', '<h3>Денау</h3>'],
  ['<p>Bog‘i Eram mahallasi, Sh. Rashidov ko‘chasi, 5-uy</p>', '<p>Махалля Боги Эрам, улица Ш. Рашидова, дом 5</p>'],
  ['<h3>Termiz</h3>', '<h3>Термез</h3>'],
  ['<p>Surxondaryo viloyati, Termiz shahri, Saxovat mahalla fuqarolar yig‘ini</p>',
    '<p>Сурхандарьинская область, г. Термез, махаллинский сход граждан «Саховат»</p>'],

  // Aloqa
  ['<h2 class="section-title">Aloqa</h2>', '<h2 class="section-title">Контакты</h2>'],
  ['<p class="section-sub">Qo‘ng‘iroq qiling yoki xat yozing, buyurtmangizni qabul qilamiz.</p>',
    '<p class="section-sub">Позвоните или напишите нам — мы примем ваш заказ.</p>'],
  ['<small>Telefon</small>', '<small>Телефон</small>'],
  ['<small>Manzil</small>', '<small>Адрес</small>'],
  ['<b>Surxondaryo viloyati, Denov tumani, Bog‘i Eram mahallasi, Sh. Rashidov ko‘chasi, 5-uy</b>',
    '<b>Сурхандарьинская область, Денауский район, махалля Боги Эрам, улица Ш. Рашидова, дом 5</b>'],
  ['rel="noopener">Xaritada ochish</a>', 'rel="noopener">Открыть на карте</a>'],
  ['href="tel:+998950091980">Hozir qo‘ng‘iroq qilish</a>', 'href="tel:+998950091980">Позвонить сейчас</a>'],

  // Pastki qism
  ['<span>Denov, Surxondaryo · <a href="/privacy.html">Maxfiylik siyosati</a></span>',
    '<span>Денау, Сурхандарья · <a href="/ru/privacy">Политика конфиденциальности</a></span>'],
  ['</svg>\n    Buyurtma berish\n  </a>', '</svg>\n    Заказать\n  </a>'],

  // Buyurtma oynasi
  ['<h3 id="orderTitle">Buyurtmangiz</h3>', '<h3 id="orderTitle">Ваш заказ</h3>'],
  ['<label for="oName">Ismingiz *</label>', '<label for="oName">Ваше имя *</label>'],
  ['placeholder="Masalan: Alisher"', 'placeholder="Например: Алишер"'],
  ['<label for="oPhone">Telefon raqamingiz *</label>', '<label for="oPhone">Номер телефона *</label>'],
  ['<label for="oNote">Manzil yoki izoh</label>', '<label for="oNote">Адрес или комментарий</label>'],
  ['placeholder="Masalan: Denov, Mustaqillik ko‘chasi, 12-uy"', 'placeholder="Например: Денау, улица Мустакиллик, дом 12"'],
  ['<span>Ma’lumotlarim buyurtmani bajarish uchun ishlatilishiga roziman. <a href="/privacy.html" target="_blank" rel="noopener">Maxfiylik siyosati</a></span>',
    '<span>Я согласен(-на) на использование моих данных для выполнения заказа. <a href="/ru/privacy" target="_blank" rel="noopener">Политика конфиденциальности</a></span>'],
  ['<label for="oWebsite">Bu maydonni bo‘sh qoldiring</label>', '<label for="oWebsite">Оставьте это поле пустым</label>'],
  ['id="orderSend">Yuborish</button>', 'id="orderSend">Отправить</button>'],
  ['data-close>Yopish</button>', 'data-close>Закрыть</button>'],
  ['<small>Buyurtmani yuborib bo‘lmadi. Iltimos, qo‘ng‘iroq qiling:</small>',
    '<small>Не удалось отправить заказ. Пожалуйста, позвоните:</small>'],
  ['<p>Rahmat! Buyurtmangiz qabul qilindi</p>', '<p>Спасибо! Ваш заказ принят</p>'],
  ['<small>Tez orada siz bilan bog‘lanamiz.</small>', '<small>Мы скоро с вами свяжемся.</small>'],
];

const privacy = [
  ...UMUMIY,

  // <head>
  ['<title>Maxfiylik siyosati | Aqualife-Denov</title>', '<title>Политика конфиденциальности | Aqualife-Denov</title>'],
  ['<meta name="description" content="Aqualife-Denov maxfiylik siyosati: qanday ma’lumot yig‘iladi, nima uchun, qancha saqlanadi va o‘chirishni qanday so‘rash mumkin.">',
    '<meta name="description" content="Политика конфиденциальности Aqualife-Denov: какие данные мы собираем, зачем, как долго храним и как попросить их удалить.">'],
  [`<link rel="canonical" href="${SITE}/privacy.html">`, `<link rel="canonical" href="${SITE}/ru/privacy">`],

  // Sarlavha
  [`<a href="/privacy.html" hreflang="uz" lang="uz" class="on" aria-current="page" onclick=`,
    `<a href="/privacy.html" hreflang="uz" lang="uz" onclick=`],
  [`<a href="/ru/privacy" hreflang="ru" lang="ru" onclick=`,
    `<a href="/ru/privacy" hreflang="ru" lang="ru" class="on" aria-current="page" onclick=`],
  ['<a class="brand" href="/"', '<a class="brand" href="/ru/"'],
  ['<a class="btn" href="/">Bosh sahifa</a>', '<a class="btn" href="/ru/">На главную</a>'],
  ['<h1>Maxfiylik siyosati</h1>', '<h1>Политика конфиденциальности</h1>'],
  ['<p>Oxirgi yangilanish: 2026-yil 1-dekabr</p>', '<p>Последнее обновление: 1 декабря 2026 года</p>'],

  // Matn
  ['<p>Aqualife-Denov (bundan keyin — «biz») saytimiz orqali buyurtma berganingizda sizdan ayrim ma’lumotlarni oladi. Ushbu sahifada qaysi ma’lumotlar yig‘ilishi, ular nima uchun ishlatilishi, qancha muddat saqlanishi va ularni o‘chirishni qanday so‘rashingiz mumkinligi tushuntirilgan.</p>',
    '<p>Когда вы оформляете заказ на нашем сайте, Aqualife-Denov (далее — «мы») получает от вас некоторые данные. На этой странице объясняется, какие данные мы собираем, для чего используем, как долго храним и как можно попросить их удалить.</p>'],
  ['<h2>1. Qanday ma’lumotlar yig‘iladi</h2>', '<h2>1. Какие данные мы собираем</h2>'],
  ['<p>Buyurtma formasini to‘ldirganingizda quyidagilar saqlanadi:</p>', '<p>Когда вы заполняете форму заказа, сохраняются:</p>'],
  ['<li><b>Ismingiz</b>;</li>', '<li><b>ваше имя</b>;</li>'],
  ['<li><b>Telefon raqamingiz</b>;</li>', '<li><b>номер телефона</b>;</li>'],
  ['<li><b>Manzil yoki izoh</b> — agar o‘zingiz yozgan bo‘lsangiz;</li>', '<li><b>адрес или комментарий</b> — если вы их указали;</li>'],
  ['<li><b>Buyurtma tarkibi</b> — tanlangan mahsulotlar, soni va jami summa;</li>', '<li><b>состав заказа</b> — выбранные товары, их количество и общая сумма;</li>'],
  ['<li><b>Roziligingiz</b> — ma’lumotlaringiz ishlatilishiga rozi ekaningiz haqidagi belgi;</li>', '<li><b>ваше согласие</b> — отметка о том, что вы согласны на использование ваших данных;</li>'],
  ['<li><b>Buyurtma vaqti</b>.</li>', '<li><b>время заказа</b>.</li>'],
  ['<p>Biz pasport ma’lumotlari, bank kartasi raqami yoki boshqa ortiqcha ma’lumotlarni so‘ramaymiz. Sayt reklama cookie-fayllarini ishlatmaydi. Brauzeringizda faqat oxirgi buyurtma vaqti (takroriy yuborishning oldini olish uchun), tanlangan til va savatdagi suvlar (24 soatgacha) saqlanadi. Sayt statistikasi uchun Yandex Metrika ishlatiladi — 4-bo‘limga qarang.</p>',
    '<p>Мы не запрашиваем паспортные данные, номер банковской карты и другие лишние сведения. Сайт не использует рекламные cookie. В вашем браузере сохраняются только время последнего заказа (чтобы избежать повторной отправки), выбранный язык и содержимое корзины (до 24 часов). Для статистики сайта используется Яндекс Метрика — см. раздел 4.</p>'],
  ['<h2>2. Ma’lumotlar nima uchun ishlatiladi</h2>', '<h2>2. Для чего используются данные</h2>'],
  ['<li>buyurtmangizni qabul qilish va bajarish;</li>', '<li>чтобы принять и выполнить ваш заказ;</li>'],
  ['<li>buyurtmani tasdiqlash, yetkazib berish vaqti va manzilini aniqlashtirish uchun siz bilan bog‘lanish;</li>',
    '<li>чтобы связаться с вами для подтверждения заказа, уточнения времени и адреса доставки;</li>'],
  ['<li>buyurtmalar tarixini yuritish va xizmat sifatini nazorat qilish.</li>', '<li>чтобы вести историю заказов и следить за качеством обслуживания.</li>'],
  ['<p>Ma’lumotlaringiz reklama tarqatish uchun ishlatilmaydi, sotilmaydi va uchinchi shaxslarga berilmaydi.</p>',
    '<p>Ваши данные не используются для рассылки рекламы, не продаются и не передаются третьим лицам.</p>'],
  ['<h2>3. Ma’lumotlar qayerda saqlanadi</h2>', '<h2>3. Где хранятся данные</h2>'],
  ['<p>Buyurtma ma’lumotlari himoyalangan ma’lumotlar bazasida saqlanadi va buyurtmani qabul qiluvchi xodimlarimizga Telegram orqali yuboriladi. Ularga faqat buyurtmalar bilan ishlaydigan xodimlarimiz kira oladi.</p>',
    '<p>Данные заказа хранятся в защищённой базе данных и отправляются через Telegram нашим сотрудникам, которые принимают заказы. Доступ к ним есть только у сотрудников, работающих с заказами.</p>'],
  ['<h2>4. Yandex Metrika (sayt statistikasi)</h2>', '<h2>4. Яндекс Метрика (статистика сайта)</h2>'],
  ['<p>Saytdan qanday foydalanilayotganini tushunish va uni qulayroq qilish uchun Yandex Metrika xizmatidan foydalanamiz. U <b>anonim statistika</b> yig‘adi: qaysi sahifalar ochilgani, saytda qancha vaqt bo‘lingani, qurilma va brauzer turi, taxminiy hudud (shahar) va saytga qayerdan kelingani. Buning uchun Yandex brauzeringizga <b>cookie-fayllar</b> qo‘yadi.</p>',
    '<p>Чтобы понимать, как люди пользуются сайтом, и делать его удобнее, мы используем сервис Яндекс Метрика. Он собирает <b>анонимную статистику</b>: какие страницы открывались, сколько времени провели на сайте, тип устройства и браузера, примерный регион (город) и откуда пришли на сайт. Для этого Яндекс сохраняет в вашем браузере <b>файлы cookie</b>.</p>'],
  ['<p>Vebvizor funksiyasi sahifadagi harakatlarni (bosish, sahifani aylantirish) yozib oladi, lekin buyurtma formasidagi <b>ism, telefon va manzil maydonlariga yozgan matningizni yozmaydi</b>. Buyurtma berilgani haqida Metrikaga faqat buyurtma summasi yuboriladi. Metrika orqali biz sizning shaxsingizni aniqlay olmaymiz.</p>',
    '<p>Функция Вебвизор записывает действия на странице (клики, прокрутку), но <b>не записывает текст, который вы вводите в поля имени, телефона и адреса</b> в форме заказа. О сделанном заказе в Метрику передаётся только его сумма. Через Метрику мы не можем установить вашу личность.</p>'],
  ['<p>Bu ma’lumotlarni Yandex o‘zining <a href="https://yandex.ru/legal/confidential/" target="_blank" rel="noopener">maxfiylik siyosati</a> asosida qayta ishlaydi. Statistikada qatnashmaslik uchun brauzeringizda cookie-fayllarni bloklashingiz yoki <a href="https://yandex.ru/support/metrica/general/opt-out.html" target="_blank" rel="noopener">Yandex Metrika’dan voz kechish</a> qo‘shimchasini o‘rnatishingiz mumkin — bu buyurtma berishga ta’sir qilmaydi.</p>',
    '<p>Эти данные Яндекс обрабатывает в соответствии со своей <a href="https://yandex.ru/legal/confidential/" target="_blank" rel="noopener">политикой конфиденциальности</a>. Чтобы не участвовать в статистике, можно заблокировать cookie в браузере или установить <a href="https://yandex.ru/support/metrica/general/opt-out.html" target="_blank" rel="noopener">блокировщик Яндекс Метрики</a> — на оформление заказа это не повлияет.</p>'],
  ['<h2>5. Qancha muddat saqlanadi</h2>', '<h2>5. Как долго хранятся данные</h2>'],
  ['<p>Buyurtma ma’lumotlari buyurtma berilgan kundan boshlab <b>1 yil</b> davomida saqlanadi, so‘ng o‘chirib tashlanadi. Agar siz avvalroq o‘chirishni so‘rasangiz, ma’lumotlar so‘rovingiz bo‘yicha o‘chiriladi.</p>',
    '<p>Данные заказа хранятся <b>1 год</b> со дня заказа, после чего удаляются. Если вы попросите удалить их раньше, мы удалим их по вашему запросу.</p>'],
  ['<h2>6. Sizning huquqlaringiz</h2>', '<h2>6. Ваши права</h2>'],
  ['<p>Siz istalgan vaqtda:</p>', '<p>В любое время вы можете попросить:</p>'],
  ['<li>biz sizning qaysi ma’lumotlaringizni saqlayotganimizni bilishni;</li>', '<li>сообщить, какие ваши данные мы храним;</li>'],
  ['<li>noto‘g‘ri ma’lumotlarni tuzatishni;</li>', '<li>исправить неверные данные;</li>'],
  ['<li>ma’lumotlaringizni o‘chirishni va roziligingizni qaytarib olishni</li>', '<li>удалить ваши данные и отозвать согласие.</li>'],
  ['\n    <p>so‘rashingiz mumkin.</p>', ''],
  ['<h2>7. O‘chirishni qanday so‘rash mumkin</h2>', '<h2>7. Как попросить удалить данные</h2>'],
  ['<p>Quyidagi telefon raqamiga qo‘ng‘iroq qiling va buyurtma berishda ko‘rsatgan ismingiz hamda telefon raqamingizni ayting. Shaxsingizni tasdiqlaganimizdan so‘ng ma’lumotlaringiz <b>10 ish kuni</b> ichida o‘chiriladi va bu haqda sizga xabar beramiz.</p>',
    '<p>Позвоните по номеру ниже и назовите имя и номер телефона, которые вы указали при заказе. После подтверждения вашей личности мы удалим данные в течение <b>10 рабочих дней</b> и сообщим вам об этом.</p>'],
  ['Telefon: <a href="tel:+998950091980">', 'Телефон: <a href="tel:+998950091980">'],
  ['Manzil: Surxondaryo viloyati, Denov tumani, Bog‘i Eram mahallasi, Sh. Rashidov ko‘chasi, 5-uy',
    'Адрес: Сурхандарьинская область, Денауский район, махалля Боги Эрам, улица Ш. Рашидова, дом 5'],
  ['<p class="muted">Eslatma: ma’lumotlaringiz o‘chirilgandan so‘ng hali bajarilmagan buyurtmangizni yetkazib bera olmasligimiz mumkin.</p>',
    '<p class="muted">Обратите внимание: после удаления данных мы можем не успеть доставить ещё не выполненный заказ.</p>'],
  ['<h2>8. Siyosatdagi o‘zgarishlar</h2>', '<h2>8. Изменения политики</h2>'],
  ['<p>Ushbu siyosat yangilanishi mumkin. O‘zgarishlar shu sahifada e’lon qilinadi va yuqoridagi «Oxirgi yangilanish» sanasi o‘zgartiriladi.</p>',
    '<p>Эта политика может обновляться. Изменения публикуются на этой странице, а дата «Последнее обновление» вверху меняется.</p>'],
  ['<span>Denov, Surxondaryo</span>', '<span>Денау, Сурхандарья</span>'],
];

// index.html skriptidagi T obyekti (kalitlar o'sha yerdagi bilan bir xil).
const js = {
  lang: 'ru',
  som: 'сум',
  ming: 'тыс.',
  l: 'л',
  n5: 'Питьевая вода 5 л',
  n10: 'Питьевая вода 10 л',
  n19: 'Питьевая вода 19 л',
  filial: '🪑 Филиал ',
  firma: 'Фирменная',
  asosiy: 'Основной товар',
  tugadi: 'Нет в наличии',
  hit: 'Хит',
  hitTitle: 'Самый популярный',
  photo19: 'Бутыль воды Aqualife 19 литров',
  photo510: 'Бутылки воды Aqualife 5 и 10 литров',
  photoIchimlik: 'Апельсиновый газированный напиток 0,5 л',
  savatga: 'В корзину',
  qoshildi: 'Добавлено ✓',
  dona: 'шт.',
  kamaytirish: 'Уменьшить',
  kopaytirish: 'Увеличить',
  jamiSumma: 'Итого: ',
  tgYopish: 'Закрыть окно Telegram',
  savatBosh: 'Корзина пуста. Сначала выберите воду.',
  ism: 'Введите ваше имя.',
  ismUzun: 'Имя слишком длинное (не более 60 символов).',
  telefon: 'Введите правильный номер телефона, например: +998 90 123 45 67.',
  izohUzun: 'Комментарий слишком длинный (не более 300 символов).',
  rozilik: 'Чтобы оформить заказ, отметьте согласие на использование ваших данных.',
  kuting: 'Пожалуйста, подождите несколько секунд и нажмите ещё раз.',
  yaqinda: 'Заказ уже отправлен. Повторить можно через минуту.',
  yuborilmoqda: 'Отправляем…',
  yuborish: 'Отправить',
  xato: 'Произошла ошибка.',
};

// Bazadagi menyuni birinchi marta to'ldirish uchun (netlify/lib/db.js).
// Bu yerda topilmagan suvlarning ruscha maydonlari bo'sh qoladi — ularni admin to'ldiradi
// (admin panelda «RU yo'q» belgisi bilan ko'rinadi).
const menyu = {
  nomi: [
    [/^(\d+) ?L ichimlik suvi$/i, 'Питьевая вода $1 л'],
    [/^(\d+) ?L gazlangan suv$/i, 'Газированная вода $1 л'],
    [/^(\d+) ?L gazlanmagan suv$/i, 'Негазированная вода $1 л'],
    [/^ya[xh]na ichimliklar$/i, 'Прохладительные напитки'],
    [/^ya[xh]na ichimlik$/i, 'Прохладительный напиток'],
  ],
  tavsif: {
    'Qadoqlangan ichimlik suvi': 'Питьевая вода в бутылях',
    '0,5 litrlik apelsinli gazli ichimlik': 'Апельсиновый газированный напиток 0,5 л',
    'Gazlangan ichimlik suvi': 'Газированная питьевая вода',
    'Gazlanmagan ichimlik suvi': 'Негазированная питьевая вода',
  },
  // Narx matni: «42–46 ming» → «42–46 тыс.»
  narxMatn: (s) => (/^[\d\s.,–-]+\s*ming$/i.test(s) ? s.replace(/\s*ming$/i, ' тыс.') : null),
};

module.exports = { SITE, index, privacy, js, menyu };
