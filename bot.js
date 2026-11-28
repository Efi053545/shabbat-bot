const { makeWASocket, useMultiFileAuthState, DisconnectReason } = require('@whiskeysockets/baileys');
const pino = require('pino');

const PHONE_NUMBER = 'const PHONE_NUMBER = '972525716439';'; // <-- תחליף למספר שלך

async function startBot() {
    const { state, saveCreds } = await useMultiFileAuthState('auth');
    
    const sock = makeWASocket({
        auth: state,
        logger: pino({ level: 'silent' }),
        printQRInTerminal: false,
        browser: ['Shabbat Bot', 'Chrome', '1.0.0']
    });

    sock.ev.on('creds.update', saveCreds);

    // קוד 8 ספרות - רק אם לא מחובר עדיין
    if (!sock.authState.creds.registered) {
        setTimeout(async () => {
            try {
                const code = await sock.requestPairingCode(PHONE_NUMBER);
                console.log('====================================');
                console.log('הקוד שלך:', code);
                console.log('====================================');
            } catch (e) {
                console.log('שגיאה בקוד:', e.message);
            }
        }, 3000);
    }

    sock.ev.on('connection.update', (update) => {
        const { connection, lastDisconnect } = update;
        if (connection === 'open') {
            console.log('✅ הבוט מחובר ומוכן!');
        }
        if (connection === 'close') {
            const shouldReconnect = lastDisconnect?.error?.output?.statusCode !== DisconnectReason.loggedOut;
            console.log('התנתק, מנסה שוב...', shouldReconnect);
            if (shouldReconnect) startBot();
        }
    });

    sock.ev.on('messages.upsert', async ({ messages }) => {
        const msg = messages[0];
        if (!msg.message || msg.key.fromMe) return;
        const text = (msg.message.conversation || msg.message.extendedTextMessage?.text || '').trim();
        const jid = msg.key.remoteJid;

        // בדיוק כמו הבוט הישן שלך:
        if (text === '!שבת' || text === '!זמנים' || text === '!שבת שלום') {
            await sock.sendMessage(jid, { text: `🕯️ *שבת שלום לכולם* 🕯️

*זמני שבת - כל הארץ:*
ירושלים: 16:12 - 17:28
תל אביב: 16:28 - 17:30
חיפה: 16:20 - 17:29
באר שבע: 16:31 - 17:31
אשדוד: 16:29 - 17:31
נתניה: 16:27 - 17:30
אילת: 16:24 - 17:33

שבת שקטה לכולם ❤️` });
        }

        if (text === '!עזרה' || text === '!help') {
            await sock.sendMessage(jid, { text: `🤖 *הבוט של שבת* 🤖

פקודות:
!שבת - זמני שבת בכל הארץ
!עזרה - הודעה זו` });
        }
    });
}

startBot();
