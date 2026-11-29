const { default: makeWASocket, useMultiFileAuthState, DisconnectReason } = require('@whiskeysockets/baileys');
const pino = require('pino');
const QRCode = require('qrcode');

const TELEGRAM_TOKEN = process.env.TELEGRAM_BOT_TOKEN;
const TELEGRAM_CHAT_ID = process.env.TELEGRAM_CHAT_ID;

async function sendQRToTelegram(qrString) {
  try {
    const buffer = await QRCode.toBuffer(qrString);
    const form = new FormData();
    form.append('chat_id', TELEGRAM_CHAT_ID);
    form.append('caption', '📱 תסרוק את ה-QR הזה בוואטסאפ:\nוואטסאפ > הגדרות > מכשירים מקושרים > קישור מכשיר');
    form.append('photo', new Blob([buffer], { type: 'image/png' }), 'qr.png');
    await fetch(`https://api.telegram.org/bot${TELEGRAM_TOKEN}/sendPhoto`, { method: 'POST', body: form });
    console.log('QR נשלח לטלגרם');
  } catch (e) { console.log('שגיאה בשליחת QR', e.message); }
}

async function start() {
  const { state, saveCreds } = await useMultiFileAuthState('auth');
  const sock = makeWASocket({
    logger: pino({ level: 'silent' }),
    auth: state,
    printQRInTerminal: false,
    browser: ['Shabbat Bot', 'Chrome', '1.0']
  });

  sock.ev.on('creds.update', saveCreds);

  sock.ev.on('connection.update', async (update) => {
    const { connection, lastDisconnect, qr } = update;
    if (qr) {
      console.log('הגיע QR חדש, שולח לטלגרם...');
      await sendQRToTelegram(qr);
    }
    if (connection === 'close') {
      const shouldReconnect = lastDisconnect?.error?.output?.statusCode !== DisconnectReason.loggedOut;
      if (shouldReconnect) start();
    }
    if (connection === 'open') {
      console.log('מחובר לוואטסאפ!');
      await fetch(`https://api.telegram.org/bot${TELEGRAM_TOKEN}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chat_id: TELEGRAM_CHAT_ID, text: '✅ הבוט מחובר לוואטסאפ!' })
      });
    }
  });

  sock.ev.on('messages.upsert', async ({ messages }) => {
    const msg = messages[0];
    if (!msg.message || msg.key.fromMe) return;
    const text = msg.message.conversation || msg.message.extendedTextMessage?.text || '';
    if (text.toLowerCase() === 'שבת שלום') {
      await sock.sendMessage(msg.key.remoteJid, { text: 'שבת שלום ומבורך! 🕯️🕯️' });
    }
  });
}

start();
