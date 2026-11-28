from flask import Flask, request, jsonify
import requests, os
app = Flask(__name__)
ADMIN_NUMBER = "972525716439"
queued_messages = []
is_shabbat = False
def get_shabbat_times():
    try:
        url = "https://www.hebcal.com/shabbat?cfg=json&geonameid=281184&m=50"
        r = requests.get(url, timeout=10).json()
        return {item['title']: item['date'] for item in r.get('items', [])}
    except:
        return {}
def send_msg(text):
    print(f"[SEND] {text}")
    return True
def close_group():
    global is_shabbat
    is_shabbat = True
    times = get_shabbat_times()
    msg = "🕯️ שבת שלום לכל חברי הקבוצה 🕯️\n\nהקבוצה נסגרת לכבוד שבת.\n\nזמני שבת:\n"
    for k, v in times.items():
        msg += f"{k}: {v}\n"
    msg += "\nנתראה במוצ\"ש ❤️"
    send_msg(msg)
    return msg
def open_group():
    global is_shabbat
    is_shabbat = False
    send_msg("✨ הסתיים זמן השקט של שבת / חג ✨\nהקבוצה נפתחה מחדש, שבוע טוב!")
    if queued_messages:
        send_msg("📩 הודעות שנשלחו במהלך השבת:")
        for m in queued_messages:
            send_msg(m)
        queued_messages.clear()
    return "Opened"
@app.route('/')
def home():
    return f"<h1>Shabbat Bot Running</h1><p>Shabbat: {is_shabbat}</p><p>Times: {get_shabbat_times()}</p><p>Queued: {len(queued_messages)}</p>"
@app.route('/webhook', methods=['POST'])
def webhook():
    data = request.json or {}
    text = (data.get('text', '') or '').strip()
    sender = data.get('from', '')
    if sender != ADMIN_NUMBER:
        if is_shabbat:
            queued_messages.append(text)
        return jsonify({"ok": False}), 403
    if text in ['סגור', '/close', 'close']:
        close_group()
        return jsonify({"ok": True, "action": "closed"})
    if text in ['פתח', '/open', 'open']:
        open_group()
        return jsonify({"ok": True, "action": "opened"})
    if text in ['סטטוס', '/status', 'status']:
        return jsonify({"ok": True, "is_shabbat": is_shabbat, "queued": len(queued_messages)})
    if is_shabbat:
        queued_messages.append(text)
    return jsonify({"ok": True})
@app.route('/test-close')
def test_close():
    close_group()
    return "Closed"
@app.route('/test-open')
def test_open():
    open_group()
    return "Opened"
if __name__ == '__main__':
    port = int(os.environ.get('PORT', 10000))
    app.run(host='0.0.0.0', port=port)
    
