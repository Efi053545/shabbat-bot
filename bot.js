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
async function checkShabbat(){
  const now = new Date();
  for(const gid of settings.groups){
    const t = await getTimes(281184);
    if(!t.candle || !t.havdalah) continue;
    const closeTime = new Date(t.candle.getTime() + settings.closeOffset*60000);
    const openTime = new Date(t.havdalah.getTime() + settings.openOffset*60000);
    if(now >= closeTime && now < openTime && settings.lastAction!=='closed' && settings.autoClose) await closeGroup(gid);
    if(now >= openTime && settings.lastAction!=='opened' && settings.autoOpen) await openGroup(gid);
  }
}
setInterval(checkShabbat, 60*1000);
async function start(){
  const { state, saveCreds } = await useMultiFileAuthState('auth');
  const { version } = await fetchLatestBaileysVersion();
  sock = makeWASocket({ version, logger: pino({level:'silent'}), auth: state, printQRInTerminal: false });
  sock.ev.on('creds.update', saveCreds);
  sock.ev.on('connection.update', async (u)=>{
    const { connection, lastDisconnect, qr } = u;
    if(qr) qrcode.generate(qr, { small: true });
    if(connection==='close'){
      const should = lastDisconnect?.error?.output?.statusCode !== DisconnectReason.loggedOut;
      if(should) start();
    }
    if(connection==='open'){
      ownerJid = sock.user.id;
      console.log('מחובר! הבוט פעיל ✅');
      checkShabbat();
    }
  });
  sock.ev.on('messages.upsert', async ({ messages })=>{
    const m = messages[0]; if(!m.message || m.key.fromMe) return;
    const from = m.key.remoteJid;
    const text = m.message.conversation || m.message.extendedTextMessage?.text || '';
    if(text.trim()==='/start' && from.endsWith('@g.us')){
      if(!settings.groups.includes(from)){ settings.groups.push(from); save(); }
      await sock.sendMessage(from, { text: 'הבוט מחובר לקבוצה זו ✅\nהקבוצה תיסגר אוטומטית בכניסת שבת ותיפתח במוצאי שבת.' });
      return;
    }
    if(from.endsWith('@s.whatsapp.net') && text.startsWith('/')){
      const parts = text.split(' '); const cmd = parts[0];
      if(cmd==='/add' && parts[1]){ if(!settings.groups.includes(parts[1])) settings.groups.push(parts[1]); save(); await sock.sendMessage(from,{text:'הקבוצה נוספה ✅'}); }
      if(cmd==='/status'){ await sock.sendMessage(from,{text:`סטטוס: ${settings.lastAction}\nקבוצות: ${settings.groups.length}\nתקלה אחרונה: ${settings.lastError}`}); }
      if(cmd==='/testclose' && settings.groups[0]) await closeGroup(settings.groups[0]);
      if(cmd==='/testopen' && settings.groups[0]) await openGroup(settings.groups[0]);
      if(cmd==='/msg'){ settings.shabbatMsg = text.replace('/msg ',''); save(); await sock.sendMessage(from,{text:'הודעת שבת עודכנה ✅'}); }
      if(cmd==='/image'){ settings.imageUrl = parts[1]||''; save(); await sock.sendMessage(from,{text:'תמונה עודכנה ✅'}); }
    }
  });
}
start();
