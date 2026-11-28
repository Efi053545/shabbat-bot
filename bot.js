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

const CITIES = [
  { name: 'ירושלים', geonameid: 281184 },
  { name: 'תל אביב', geonameid: 293397 },
  { name: 'חיפה', geonameid: 294801 },
  { name: 'באר שבע', geonameid: 295530 },
];
async function getTimes(id){
  try{
    const r = await fetch(`https://www.hebcal.com/shabbat?cfg=json&geonameid=${id}&m=50`);
    const j = await r.json();
    let candle=null, havdalah=null;
    for(const it of j.items||[]){
      if(it.category==='candles') candle = new Date(it.date);
      if(it.category==='havdalah') havdalah = new Date(it.date);
    }
    return { candle, havdalah };
  }catch(e){ return { candle:null, havdalah:null }; }
}
async function timesText(){
  let s = `🕯 זמני שבת:\n`;
  for(const c of CITIES){
    const t = await getTimes(c.geonameid);
    const f = (d)=> d ? d.toLocaleTimeString('he-IL',{hour:'2-digit',minute:'2-digit'}) : '--:--';
    s += `${c.name}: כניסה ${f(t.candle)} | יציאה ${f(t.havdalah)}\n`;
  }
  return s;
}
let sock, ownerJid=null;
async function closeGroup(jid){
  try{
    settings.lastCloseAttempt = new Date().toLocaleString('he-IL');
    if(settings.imageUrl) await sock.sendMessage(jid, { image: { url: settings.imageUrl }, caption: settings.shabbatMsg });
    else await sock.sendMessage(jid, { text: settings.shabbatMsg });
    if(settings.sendTimes) await sock.sendMessage(jid, { text: await timesText() });
    await sock.groupSettingUpdate(jid, 'announcement');
    settings.lastAction='closed'; settings.lastError='אין תקלה'; save();
  }catch(e){ settings.lastError = 'סגירה נכשלה: ' + e.message; save(); }
}
async function openGroup(jid){
  try{
    settings.lastOpenAttempt = new Date().toLocaleString('he-IL');
    await sock.groupSettingUpdate(jid, 'not_announcement');
    await sock.sendMessage(jid, { text: settings.motzashMsg });
    if(settings.forwardPrivate && settings.pendingMsgs.length){
      for(const m of settings.pendingMsgs) await sock.sendMessage(jid, { text: `💬 הודעה שנשלחה לפני שבת:\n${m}` });
      settings.pendingMsgs=[]; save();
    }
    settings.lastAction='opened'; settings.lastError='אין תקלה'; save();
  }catch(e){ settings.lastError = 'פתיחה נכשלה: ' + e.message; save(); }
}
