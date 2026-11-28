const { makeWASocket, useMultiFileAuthState } = require('@whiskeysockets/baileys');
const pino = require('pino');

const PHONE_NUMBER = '972525716439';

async function startBot() {
  const { state, saveCreds } = await useMultiFileAuthState('auth_info');

  const sock = makeWASocket({
    auth: state,
    logger: pino({ level: 'silent' }),
    printQRInTerminal: false,
    browser: ['Shabbat Bot', 'Chrome', '1.0.0']
  });

  sock.ev.on('creds.update', saveCreds);

  if (!sock.authState.creds.registered) {
    setTimeout(async () => {
      try {
        const code = await sock.requestPairingCode(PHONE_NUMBER);
        console.log('YOUR PAIRING CODE: ' + code);
      } catch (e) {
        console.log('Pairing error:', e);
      }
    }, 3000);
  }

  sock.ev.on('connection.update', async (update) => {
    const { connection } = update;
    if (connection === 'open') {
      console.log('Bot connected!');
    }
    if (connection === 'close') {
      console.log('Connection closed, reconnecting...');
      startBot();
    }
  });

  sock.ev.on('messages.upsert', async ({ messages }) => {
    const msg = messages[0];
    if (!msg.message || msg.key.fromMe) return;
    const text = msg.message.conversation || msg.message.extendedTextMessage?.text || '';
    if (text.toLowerCase() === 'שלום') {
      await sock.sendMessage(msg.key.remoteJid, { text: 'שבת שלום!' });
    }
  });
}

startBot();
