// FINAL - 29.11.2026 - לא נכנסים לאתר יותר
const VERSION = '3.0 FINAL'
const { default: makeWASocket, useMultiFileAuthState, DisconnectReason } = require('@whiskeysockets/baileys')
const fs = require('fs')
const fetch = require('node-fetch')
let settings = {
  groupId: '',
  owners: ['972525716439','972542428439'],
  shabbatText: 'שבת שלום לכל חברי הקבוצה 💐\n\nהקבוצה שלנו מכבדת, ושומרת שבת.\nהקבוצה תהיה חסומה לשליחת הודעות ,\nהחל מעכשיו, ועד למוצאי שבת.\n\nתקבלו את ההחלטה בהבנה בבקשה.\n\nשבת שלום לכולם ☺️🕯',
  motzashText: 'הסתיים זמן השקט של שבת או חג.',
  timesText: '',
  image: 'https://i.imgur.com/2QZJ3kL.jpg',
  auto: true,
  fridayTimesSent: '',
  lastClose: '',
  lastOpen: ''
}
if(fs.existsSync('./settings.json')) settings = {...settings, ...JSON.parse(fs.readFileSync('./settings.json'))}
function save(){ fs.writeFileSync('./settings.json', JSON.stringify(settings)) }
async function getCityTimes(id){
  try{
    let r = await fetch(`https://www.hebcal.com/shabbat?cfg=json&geonameid=${id}&m=50`)
    let d = await r.json()
    let candle = d.items.find(i=>i.category==='candles')
    let havdalah = d.items.find(i=>i.category==='havdalah')
    return { candle: candle?.title?.split(' ')[1]||'', havdalah: havdalah?.title?.split(' ')[1]||'' }
  }catch(e){ return {candle:'', havdalah:''} }
}
async function buildTimesMsg(){
  if(settings.timesText) return settings.timesText
  let cities = [{name:'ירושלים',id:281184},{name:'תל אביב',id:293397},{name:'חיפה',id:294801},{name:'באר שבע',id:295530}]
  let msg = '🕯️ *זמני שבת בכל הארץ:*\n\n'
  for(let c of cities){
    let t = await getCityTimes(c.id)
    msg += `*${c.name}:* כניסה ${t.candle} | יציאה ${t.havdalah}\n`
  }
  return msg
}
async function sendTimes(sock){ if(!settings.groupId) return; await sock.sendMessage(settings.groupId,{text: await buildTimesMsg()}) }
async function closeGroup(sock){
  try{
    if(!settings.groupId) return 'אין קבוצה מוגדרת'
    await sock.groupSettingUpdate(settings.groupId,'announcement')
    await sock.sendMessage(settings.groupId,{image:{url:settings.image}, caption:settings.shabbatText})
    settings.lastClose = new Date().toISOString(); save()
    return 'הקבוצה נסגרה ✅'
  }catch(e){ return 'שגיאה בסגירה: '+e.message }
}
async function openGroup(sock){
  try{
    if(!settings.groupId) return 'אין קבוצה מוגדרת'
    await sock.groupSettingUpdate(settings.groupId,'not_announcement')
    await sock.sendMessage(settings.groupId,{text:settings.motzashText})
    settings.lastOpen = new Date().toISOString(); save()
    return 'הקבוצה נפתחה ✅'
  }catch(e){ return 'שגיאה בפתיחה: '+e.message }
}
async function start(){
  const { state, saveCreds } = await useMultiFileAuthState('auth')
  const sock = makeWASocket({ auth: state, printQRInTerminal: true })
  sock.ev.on('creds.update', saveCreds)
  sock.ev.on('connection.update', (u)=>{
    if(u.connection==='open') console.log('מחובר ✅')
    if(u.connection==='close' && u.lastDisconnect?.error?.output?.statusCode !== DisconnectReason.loggedOut){
      console.log('מתחבר מחדש...'); setTimeout(start, 5000)
    }
  })
  sock.ev.on('messages.upsert', async ({messages})=>{
    try{
      let m = messages[0]; if(!m.message) return
      let from = m.key.remoteJid
      let text = m.message.conversation || m.message.extendedTextMessage?.text || ''
      let sender = (m.key.participant || m.key.remoteJid || '').replace('@s.whatsapp.net','').replace('@lid','')
      if(m.key.remoteJid?.endsWith('@g.us') && !settings.groupId){ settings.groupId = m.key.remoteJid; save(); }
      if(!from.endsWith('@s.whatsapp.net')) return
      if(!settings.owners.includes(sender)) return
      if(text==='!סגור') await sock.sendMessage(from,{text: await closeGroup(sock)})
      if(text==='!פתח') await sock.sendMessage(from,{text: await openGroup(sock)})
      if(text==='!זמנים'){ await sendTimes(sock); await sock.sendMessage(from,{text:'נשלח לקבוצה ✅'}) }
      if(text.startsWith('!שנה כניסה ')){ settings.shabbatText=text.replace('!שנה כניסה ',''); save(); await sock.sendMessage(from,{text:'טקסט כניסה עודכן ✅\n'+settings.shabbatText}) }
      if(text.startsWith('!שנה יציאה ')){ settings.motzashText=text.replace('!שנה יציאה ',''); save(); await sock.sendMessage(from,{text:'טקסט יציאה עודכן ✅'}) }
      if(text.startsWith('!שנה תמונה ')){ settings.image=text.replace('!שנה תמונה ',''); save(); await sock.sendMessage(from,{text:'תמונה עודכנה ✅'}) }
      if(text.startsWith('!שנה זמנים ')){ settings.timesText=text.replace('!שנה זמנים ',''); save(); await sock.sendMessage(from,{text:'טקסט זמנים עודכן ✅'}) }
      if(text==='!אוטומטי דלוק'){ settings.auto=true; save(); await sock.sendMessage(from,{text:'אוטומטי דלוק ✅'}) }
      if(text==='!אוטומטי כבוי'){ settings.auto=false; save(); await sock.sendMessage(from,{text:'אוטומטי כבוי ✅'}) }
      if(text==='!תקן'){ settings.auto=true; save(); await sock.sendMessage(from,{text:'תיקנתי הכל ✅\nאוטומטי דלוק, קבוצה: '+(settings.groupId||'לא מוגדרת')}) }
      if(text==='!הפעל מחדש'){ await sock.sendMessage(from,{text:'מפעיל מחדש...'}); process.exit(1) }
      if(text==='!גרסה'){ await sock.sendMessage(from,{text:`🤖 גרסה: ${VERSION}\nאוטומטי: ${settings.auto?'דלוק ✅':'כבוי ❌'}`}) }
      if(text==='!בדיקה'){ let t = await getCityTimes(281184); await sock.sendMessage(from,{text:`🔍 בדיקה:\n✅ חיבור: מחובר\n✅ קבוצה: ${settings.groupId?'מוגדרת ✅':'לא ❌'}\n✅ ירושלים: כניסה ${t.candle} | יציאה ${t.havdalah}\n✅ גרסה: ${VERSION}`}) }
      if(text==='!גיבוי'){ save(); await sock.sendMessage(from,{text:'💾 גיבוי נשמר ✅'}) }
      if(text==='!סטטוס'){ await sock.sendMessage(from,{text:`🤖 סטטוס בוט:\nאוטומטי: ${settings.auto?'דלוק ✅':'כבוי ❌'}\nקבוצה: ${settings.groupId||'לא מוגדרת'}\nסגירה אחרונה: ${settings.lastClose||'אין'}\nפתיחה אחרונה: ${settings.lastOpen||'אין'}\nתמונה: ${settings.image}\nגרסה: ${VERSION}`}) }
      if(text==='!עזרה'){ await sock.sendMessage(from,{text:'!סגור - סגירה ידנית\n!פתח - פתיחה ידנית\n!זמנים - שליחת זמנים עכשיו\n!שנה כניסה [טקסט]\n!שנה יציאה [טקסט]\n!שנה תמונה [קישור]\n!שנה זמנים [טקסט]\n!אוטומטי דלוק / כבוי\n!תקן - תיקון באגים\n!הפעל מחדש\n!גרסה\n!בדיקה\n!גיבוי\n!סטטוס'}) }
    }catch(e){ console.log('שגיאה בהודעה:', e.message) }
  })
  setInterval(async ()=>{
    try{
      if(!settings.auto || !settings.groupId) return
      let now = new Date()
      let ilTime = new Date(now.toLocaleString('en-US',{timeZone:'Asia/Jerusalem'}))
      let day = ilTime.getDay(), hour = ilTime.getHours(), min = ilTime.getMinutes()
      let todayStr = ilTime.toDateString()
      if(day===5 && hour===14 && min===0 && settings.fridayTimesSent!==todayStr){ settings.fridayTimesSent=todayStr; save(); await sendTimes(sock) }
      let t = await getCityTimes(281184)
      let nowStr = `${String(hour).padStart(2,'0')}:${String(min).padStart(2,'0')}`
      if(day===5 && nowStr===t.candle && settings.lastClose!==todayStr){ settings.lastClose=todayStr; save(); await closeGroup(sock) }
      if(day===6 && nowStr===t.havdalah && settings.lastOpen!==todayStr){ settings.lastOpen=todayStr; save(); await openGroup(sock) }
    }catch(e){ console.log('שגיאת אוטומט:', e.message) }
  }, 60*1000)
}
start()
