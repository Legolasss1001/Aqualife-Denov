// GitHub Actions'dan Telegram'ga qisqa xabar yuboradi.
//   node scripts/telegram.js "matn"
// Kalitlar faqat muhit o'zgaruvchilaridan (GitHub Secrets): TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID.
// Kalit yo'q bo'lsa yoki Telegram javob bermasa — faqat ogohlantirish, workflow yiqilmaydi (kod 0).

'use strict';

const text = process.argv.slice(2).join(' ').trim();
const token = process.env.TELEGRAM_BOT_TOKEN;
const chatId = process.env.TELEGRAM_CHAT_ID;

function warn(msg) {
  console.log(`::warning::${msg}`);
}

(async () => {
  if (!text) return warn('Telegram: xabar matni bo‘sh');
  if (!token || !chatId) {
    warn('Telegram: TELEGRAM_BOT_TOKEN yoki TELEGRAM_CHAT_ID GitHub Secrets’da yo‘q — xabar yuborilmadi');
    console.log(text);
    return;
  }
  try {
    const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: chatId, text: text.slice(0, 4000), disable_web_page_preview: true }),
      signal: AbortSignal.timeout(15000),
    });
    const out = await res.json().catch(() => ({}));
    if (!res.ok || !out.ok) warn(`Telegram xatosi: ${res.status} ${out.description || ''}`.trim());
    else console.log('Telegram: xabar yuborildi');
  } catch (err) {
    warn(`Telegram’ga ulanib bo‘lmadi: ${err.message}`);
  }
})();
