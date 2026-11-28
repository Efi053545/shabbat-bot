const { default: makeWASocket, useMultiFileAuthState, DisconnectReason, fetchLatestBaileysVersion } = require('@whiskeysockets/baileys');
const qrcode = require('qrcode-terminal');
const pino = require('pino');
const fs = require('fs');

const SETTINGS_FILE = 'settings.json';
let settings = {
  shabbatMsg: `שבת שלום לכל חברי הקבוצה 💐\n\nהקבוצה שלנו מכבדת, ושומרת שבת.\nהקבוצה תהיה חסומה לשליחת הודעות ,\nהחל מעכשיו, ועד למוצאי שבת.\n\nתקבלו את ההחלטה בהבנה בבקשה.\n\nשבת שלום לכולם ☺️🕯`,
  motzashMsg: `הסתיים זמן השקט של שבת או חג.`,
  imageUrl: "",
  autoClose: true, autoOpen: true, sendTimes: true, forwardPrivate: true,
  closeOffset: 0, openOffset: 0, timesOffset: 0,
  groups: [], pendingMsgs: [],
  lastAction: 'none', lastError: 'אין תקלה',
  lastCloseAttempt: 'עוד לא ניסה', lastOpenAttempt: 'עוד לא ניסה'
};
if (fs.existsSync(SETTINGS_FILE)) settings = { ...settings, ...JSON.parse(fs.readFileSync(SETTINGS_FILE,'utf8')) };
function save(){ fs.writeFileSync(SETTINGS_FILE, JSON.stringify(settings,null,2)); }
