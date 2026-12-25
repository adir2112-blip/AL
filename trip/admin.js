/* TEMPORARY (25.12.2026) dashboard tab "טיולים" (dashboard.html#trips) for the family
   trip page /trip/?k=<token>. Owner only (RLS on public.trips + bucket trip-docs).
   Create a trip, edit every field, upload documents per category, copy the public link,
   delete a trip with its files. Delete this file + the tab after the trip.
   Needs window.ALDash = {sb}. */
(function () {
  'use strict';
  var D = window.ALDash, app = document.getElementById('tripsApp');
  if (!D || !app) return;
  var sb = D.sb, BUCKET = 'trip-docs';
  var S = { rows: [], cur: null };
  var CATS = { flights: 'טיסות', insurance: 'ביטוח', hotel: 'מלון', other: 'אחר' };

  function $(id) { return document.getElementById(id); }
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function g(o, path) { return path.split('.').reduce(function (a, k) { return a == null ? undefined : a[k]; }, o); }
  function set(o, path, val) { var ks = path.split('.'), last = ks.pop(), t = o; ks.forEach(function (k) { if (t[k] == null || typeof t[k] !== 'object') t[k] = {}; t = t[k]; }); t[last] = val; }
  function link(r) { return location.origin + '/trip/?k=' + r.token; }
  function msg(t, bad) { var m = $('trMsg'); if (m) { m.textContent = t; m.style.color = bad ? '#b3261e' : '#2f7d4f'; } }
  function rid() { var a = new Uint8Array(6); crypto.getRandomValues(a); return Array.prototype.map.call(a, function (b) { return ('0' + b.toString(16)).slice(-2); }).join(''); }

  var FIELDS = [
    ['כללי', [['city', 'שם העיר'], ['city_local', 'שם מקומי (Praha)'], ['subtitle', 'שורת תיאור'], ['start', 'מתאריך (YYYY-MM-DD)'], ['end', 'עד תאריך (YYYY-MM-DD)'], ['from', 'קוד מוצא (TLV)'], ['to', 'קוד יעד (PRG)']]],
    ['מכתב מאדיר', [['welcome.title', 'כותרת'], ['welcome.text', 'טקסט', 'area'], ['welcome.from', 'חתימה'], ['contact.name', 'איש קשר (שם)'], ['contact.phone', 'טלפון איש קשר']]],
    ['טיסת הלוך', flightFields('flights.out')],
    ['טיסת חזור', flightFields('flights.back')],
    ['מלון', [['hotel.name', 'שם המלון'], ['hotel.address', 'כתובת מלאה (לווייז ולנהג)'], ['hotel.checkin', 'צ\'ק-אין (שעה)'], ['hotel.checkout', 'צ\'ק-אאוט (שעה)'], ['hotel.breakfast', 'ארוחת בוקר (כלולה / לא)'], ['hotel.phone', 'טלפון המלון'], ['hotel.booking', 'מספר הזמנה'], ['hotel.via', 'הוזמן דרך (Booking...)'], ['hotel.room', 'חדר'], ['hotel.guest', 'על שם'], ['hotel.dates', 'תאריכים']]],
    ['ביטוח', [['insurance.company', 'חברה'], ['insurance.policy', 'מספר פוליסה'], ['insurance.emergency_phone', 'טלפון חירום בחו"ל'], ['insurance.note', 'הערה', 'area']]]
  ];
  function flightFields(p) {
    return [[p + '.airline', 'חברה'], [p + '.flight_no', 'מספר טיסה'], [p + '.date', 'תאריך (YYYY-MM-DD)'], [p + '.from', 'מ (קוד)'], [p + '.from_name', 'מ (שם, טרמינל)'], [p + '.to', 'אל (קוד)'], [p + '.to_name', 'אל (שם, טרמינל)'],
      [p + '.dep_time', 'המראה (HH:MM, שעון מקומי)'], [p + '.dep_tz', 'אזור זמן המראה (+02:00 ישראל / +01:00 פראג)'], [p + '.arr_time', 'נחיתה (HH:MM)'], [p + '.arr_tz', 'אזור זמן נחיתה'], [p + '.duration', 'משך'],
      [p + '.dep_terminal', 'טרמינל המראה'], [p + '.arr_terminal', 'טרמינל נחיתה'], [p + '.airport_by', 'להיות בשדה עד'], [p + '.leave_home', 'יציאה מהבית'], [p + '.leave_hotel', 'יציאה מהמלון'], [p + '.boarding', 'עלייה למטוס'],
      [p + '.booking', 'קוד הזמנה'], [p + '.cabin', 'מחלקה'], [p + '.info', 'הסבר קצר', 'area'], [p + '.alert', 'התראה בכרטיס הבית', 'area'], [p + '.bag_note', 'כבודה', 'area'], [p + '.bag_warn', 'אזהרת כבודה', 'area']];
  }
  // lists edited as simple lines
  var LISTS = [
    ['tasks', 'משימות: בכל שורה  מפתח | משימה | הסבר | מתי  (מפתח באנגלית קטנה, לא לשנות קיים)', ['k', 'title', 'small', 'when']],
    ['phones', 'טלפונים: בכל שורה  שם | טלפון | הערה | כתובת לווייז', ['label', 'phone', 'note', 'address']],
    ['insurance.lines', 'ביטוח, שורות נוספות: כותרת | ערך | קישור (tel:... או https://...)', ['label', 'value', 'href']],
    ['useful', 'שימושי: בכל שורה  כותרת | ערך | הסבר', ['k', 'v', 'small']],
    ['flights.out.passengers', 'נוסעי הלוך: שם | מושב | כבודה | מזהה מסמך כרטיס', ['name', 'seat', 'bags', 'doc']],
    ['flights.out.way', 'הדרך בהלוך: שעה | מה | הסבר', ['time', 'title', 'desc']],
    ['flights.back.passengers', 'נוסעי חזור: שם | מושב | כבודה | מזהה מסמך כרטיס', ['name', 'seat', 'bags', 'doc']],
    ['flights.back.way', 'הדרך בחזור: שעה | מה | הסבר', ['time', 'title', 'desc']]
  ];
  function toLines(arr, keys) { return (arr || []).map(function (o) { return keys.map(function (k) { return o[k] == null ? '' : (k === 'bolt' ? (o[k] ? 'bolt' : '') : String(o[k])); }).join(' | ').replace(/( \| )+$/, ''); }).join('\n'); }
  function fromLines(txt, keys) {
    return String(txt || '').split('\n').map(function (l) { return l.trim(); }).filter(Boolean).map(function (l) {
      var p = l.split('|').map(function (x) { return x.trim(); }), o = {};
      keys.forEach(function (k, i) { if (p[i]) o[k] = k === 'bolt' ? true : p[i]; });
      if (o.short == null && o.name && keys.indexOf('doc') >= 0) o.short = o.name;
      return o;
    });
  }

  async function load() {
    app.innerHTML = '<p style="color:var(--mute)">טוען...</p>';
    var r = await sb.from('trips').select('id,token,title,data,expires_at,updated_at').order('created_at');
    if (r.error) { app.innerHTML = '<p style="color:#b3261e">שגיאה: ' + esc(r.error.message) + '</p>'; return; }
    S.rows = r.data || [];
    if (S.cur) S.cur = S.rows.filter(function (x) { return x.id === S.cur.id; })[0] || null;
    if (!S.cur && S.rows.length) S.cur = S.rows[0];
    render();
  }

  function render() {
    var h = '<div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-bottom:14px">' +
      S.rows.map(function (r) { return '<button type="button" class="btn ' + (S.cur && S.cur.id === r.id ? 'btn-gold' : 'btn-ghost') + '" data-tr-pick="' + r.id + '" style="padding:7px 16px;font-size:.9rem">' + esc(r.title || 'טיול') + '</button>'; }).join('') +
      '<button type="button" class="btn btn-ghost" id="trNew" style="padding:7px 16px;font-size:.9rem">+ טיול חדש</button></div>';
    if (!S.cur) { app.innerHTML = h + '<p>אין טיולים עדיין.</p>'; bind(); return; }
    var r = S.cur, d = r.data || {};
    h += '<div class="tr-box"><div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center"><b>הקישור הציבורי (בלי סיסמה):</b> <input readonly id="trLink" value="' + esc(link(r)) + '" style="flex:1;min-width:240px;direction:ltr" onfocus="this.select()">' +
      '<button type="button" class="btn btn-gold" id="trCopy" style="padding:7px 16px">העתקה</button><a class="btn btn-ghost" target="_blank" rel="noopener" href="' + esc(link(r)) + '" style="padding:7px 16px">פתיחה</a></div>' +
      '<p style="color:var(--mute);font-size:.85rem;margin:6px 0 0">פג תוקף: ' + esc(new Date(r.expires_at).toLocaleDateString('he-IL')) + '. אחרי התאריך הקישור לא מחזיר כלום.</p></div>';
    h += '<div class="tr-box"><h3>מסמכים</h3><div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center"><select id="trCat">' + Object.keys(CATS).map(function (c) { return '<option value="' + c + '">' + CATS[c] + '</option>'; }).join('') + '</select>' +
      '<input id="trDocName" placeholder="שם שיופיע (למשל: אישור המלון)" style="flex:1;min-width:200px"><input type="file" id="trFile" accept="application/pdf,image/*"><button type="button" class="btn btn-gold" id="trUp" style="padding:7px 16px">העלאה</button></div>' +
      '<p style="color:var(--mute);font-size:.85rem">תמונה נפתחת בתוך הממשק (הכי טוב לכרטיס עלייה). PDF נפתח בחלון חדש. מסמך מוחלף: מעלים חדש ומוחקים את הישן.</p>' +
      '<table class="tr-docs"><tr><th>מזהה</th><th>קטגוריה</th><th>שם</th><th>סוג</th><th></th></tr>' + (d.docs || []).map(function (x) {
        return '<tr><td style="direction:ltr">' + esc(x.id) + '</td><td>' + esc(CATS[x.cat] || x.cat) + '</td><td>' + esc(x.name) + (x.hidden ? ' <small>(מוסתר)</small>' : '') + '</td><td>' + (/^image/.test(x.mime || '') ? 'תמונה' : 'PDF') + '</td>' +
          '<td><button type="button" class="btn btn-ghost" data-tr-view="' + esc(x.id) + '" style="padding:4px 10px;font-size:.8rem">צפייה</button> <button type="button" class="btn btn-ghost" data-tr-deldoc="' + esc(x.id) + '" style="padding:4px 10px;font-size:.8rem">מחיקה</button></td></tr>';
      }).join('') + '</table></div>';
    h += '<form id="trForm">';
    FIELDS.forEach(function (sec) {
      h += '<div class="tr-box"><h3>' + esc(sec[0]) + '</h3><div class="tr-grid">' + sec[1].map(function (f) {
        var val = g(d, f[0]); val = val == null ? '' : val;
        return '<label class="' + (f[2] === 'area' ? 'tr-wide' : '') + '"><span>' + esc(f[1]) + '</span>' + (f[2] === 'area' ? '<textarea data-f="' + f[0] + '" rows="3">' + esc(val) + '</textarea>' : '<input data-f="' + f[0] + '" value="' + esc(val) + '">') + '</label>';
      }).join('') + '</div></div>';
    });
    h += '<div class="tr-box"><h3>לו"ז יומי</h3><p style="color:var(--mute);font-size:.85rem">בכל יום: שורה לכל פריט  שעה | מה | הסבר | מקום לניווט | bolt . מקום "@hotel" = כתובת המלון. שעון פראג.</p>' +
      (d.schedule || []).map(function (day, i) {
        return '<div style="margin-bottom:12px"><div class="tr-grid"><label><span>תאריך</span><input data-sd="' + i + '" data-k="date" value="' + esc(day.date) + '"></label><label><span>כותרת היום</span><input data-sd="' + i + '" data-k="title" value="' + esc(day.title) + '"></label><label class="tr-wide"><span>הערה ליום</span><input data-sd="' + i + '" data-k="note" value="' + esc(day.note || '') + '"></label></div>' +
          '<textarea data-sd="' + i + '" data-k="items" rows="' + Math.max(4, (day.items || []).length + 1) + '" style="width:100%">' + esc(toLines(day.items, ['time', 'title', 'desc', 'place', 'bolt'])) + '</textarea></div>';
      }).join('') + '<button type="button" class="btn btn-ghost" id="trAddDay" style="padding:6px 14px;font-size:.85rem">+ יום</button></div>';
    LISTS.forEach(function (L) { h += '<div class="tr-box"><h3>' + esc(L[1]) + '</h3><textarea data-list="' + L[0] + '" rows="' + Math.max(3, (g(d, L[0]) || []).length + 1) + '" style="width:100%">' + esc(toLines(g(d, L[0]), L[2])) + '</textarea></div>'; });
    h += '<div class="tr-box" style="position:sticky;bottom:0;z-index:5;display:flex;gap:10px;align-items:center;flex-wrap:wrap"><button type="submit" class="btn btn-gold">שמירה</button><span id="trMsg"></span>' +
      '<button type="button" class="btn btn-ghost" id="trDel" style="margin-inline-start:auto;color:#b3261e">מחיקת הטיול והקבצים</button></div></form>';
    app.innerHTML = h;
    bind();
  }

  function collect() {
    var d = JSON.parse(JSON.stringify(S.cur.data || {}));
    app.querySelectorAll('[data-f]').forEach(function (el) { set(d, el.dataset.f, el.value.trim()); });
    var days = [];
    app.querySelectorAll('[data-sd]').forEach(function (el) {
      var i = +el.dataset.sd; days[i] = days[i] || {};
      if (el.dataset.k === 'items') days[i].items = fromLines(el.value, ['time', 'title', 'desc', 'place', 'bolt']);
      else days[i][el.dataset.k] = el.value.trim();
    });
    d.schedule = days.filter(function (x) { return x && x.date; });
    LISTS.forEach(function (L) { var el = app.querySelector('[data-list="' + L[0] + '"]'); if (el) set(d, L[0], fromLines(el.value, L[2])); });
    return d;
  }
  async function save(d, note) {
    var r = await sb.from('trips').update({ data: d, title: d.city || S.cur.title, updated_at: new Date().toISOString() }).eq('id', S.cur.id).select('id,token,title,data,expires_at,updated_at').single();
    if (r.error) { msg('שגיאה: ' + r.error.message, true); return false; }
    S.cur = r.data; S.rows = S.rows.map(function (x) { return x.id === r.data.id ? r.data : x; });
    render(); msg(note || 'נשמר. הממשק מתעדכן אצלם תוך כחצי דקה.');
    return true;
  }

  function bind() {
    app.querySelectorAll('[data-tr-pick]').forEach(function (b) { b.onclick = function () { S.cur = S.rows.filter(function (x) { return x.id === b.dataset.trPick; })[0]; render(); }; });
    var nb = $('trNew'); if (nb) nb.onclick = async function () {
      var city = prompt('שם העיר?'); if (!city) return;
      var r = await sb.from('trips').insert({ title: city, data: { city: city, docs: [], schedule: [], tasks: [], phones: [{ label: 'חירום בכל אירופה', phone: '112' }], flights: { out: {}, back: {} }, hotel: {}, insurance: {} } }).select('id,token,title,data,expires_at,updated_at').single();
      if (r.error) return alert(r.error.message);
      S.rows.push(r.data); S.cur = r.data; render();
    };
    if (!S.cur) return;
    $('trCopy').onclick = function () { navigator.clipboard.writeText($('trLink').value).then(function () { $('trCopy').textContent = 'הועתק'; }); };
    $('trForm').onsubmit = function (e) { e.preventDefault(); save(collect()); };
    $('trAddDay').onclick = function () { var d = collect(); d.schedule.push({ date: '', title: '', items: [] }); S.cur.data = d; render(); };
    $('trUp').onclick = async function () {
      var f = $('trFile').files[0], cat = $('trCat').value, name = $('trDocName').value.trim();
      if (!f) return msg('לבחור קובץ', true);
      if (f.size > 20 * 1024 * 1024) return msg('הקובץ גדול מ-20MB', true);
      var ext = (f.name.split('.').pop() || '').toLowerCase().replace(/[^a-z0-9]/g, '') || 'bin', id = rid();
      var path = S.cur.id + '/' + cat + '/' + id + '.' + ext;
      msg('מעלה...');
      var up = await sb.storage.from(BUCKET).upload(path, f, { contentType: f.type || undefined, upsert: false });
      if (up.error) return msg('העלאה נכשלה: ' + up.error.message, true);
      var d = collect(); d.docs = d.docs || [];
      d.docs.push({ id: id, cat: cat, name: name || f.name.replace(/\.[^.]+$/, ''), path: path, mime: f.type || (ext === 'pdf' ? 'application/pdf' : 'image/' + ext) });
      save(d, 'המסמך הועלה ונשמר. המזהה שלו: ' + id);
    };
    app.querySelectorAll('[data-tr-view]').forEach(function (b) { b.onclick = async function () {
      var x = (S.cur.data.docs || []).filter(function (y) { return y.id === b.dataset.trView; })[0]; if (!x) return;
      var w = window.open('', '_blank');
      var s = await sb.storage.from(BUCKET).createSignedUrl(x.path, 600);
      if (s.error) { if (w) w.close(); return alert(s.error.message); }
      if (w) w.location.href = s.data.signedUrl;
    }; });
    app.querySelectorAll('[data-tr-deldoc]').forEach(function (b) { b.onclick = async function () {
      var id = b.dataset.trDeldoc, x = (S.cur.data.docs || []).filter(function (y) { return y.id === id; })[0]; if (!x) return;
      if (!confirm('למחוק את "' + x.name + '"?')) return;
      var rm = await sb.storage.from(BUCKET).remove([x.path]);
      if (rm.error) return msg('מחיקה נכשלה: ' + rm.error.message, true);
      var d = collect(); d.docs = (d.docs || []).filter(function (y) { return y.id !== id; });
      save(d, 'המסמך נמחק');
    }; });
    $('trDel').onclick = async function () {
      if (!confirm('למחוק את הטיול "' + (S.cur.title || '') + '", כולל כל המסמכים? אי אפשר לשחזר.')) return;
      if (prompt('לאישור כותבים: מחק') !== 'מחק') return;
      var paths = [];
      for (var c of Object.keys(CATS)) {
        var l = await sb.storage.from(BUCKET).list(S.cur.id + '/' + c, { limit: 1000 });
        (l.data || []).forEach(function (o) { if (o.name) paths.push(S.cur.id + '/' + c + '/' + o.name); });
      }
      (S.cur.data.docs || []).forEach(function (x) { if (paths.indexOf(x.path) < 0) paths.push(x.path); });
      if (paths.length) { var rm = await sb.storage.from(BUCKET).remove(paths); if (rm.error) return msg('מחיקת הקבצים נכשלה: ' + rm.error.message, true); }
      var del = await sb.from('trips').delete().eq('id', S.cur.id);
      if (del.error) return msg('מחיקה נכשלה: ' + del.error.message, true);
      S.cur = null; load();
    };
  }

  var css = document.createElement('style');
  css.textContent = '#tripsApp .tr-box{background:var(--paper,#fff);border:1px solid var(--line,#e5e0d5);border-radius:14px;padding:14px 16px;margin-bottom:12px}#tripsApp h3{margin:0 0 10px;font-size:1.05rem}' +
    '#tripsApp .tr-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:10px}#tripsApp label span{display:block;font-size:.8rem;color:var(--mute,#666);margin-bottom:3px}' +
    '#tripsApp input,#tripsApp textarea,#tripsApp select{width:100%;box-sizing:border-box;padding:8px 10px;border:1px solid var(--line,#ddd);border-radius:10px;font:inherit;background:#fff}#tripsApp .tr-wide{grid-column:1/-1}' +
    '#tripsApp input[type=file]{width:auto}#tripsApp select{width:auto}#tripsApp .tr-docs{width:100%;border-collapse:collapse;font-size:.9rem}#tripsApp .tr-docs td,#tripsApp .tr-docs th{border-bottom:1px solid var(--line,#eee);padding:6px;text-align:right}';
  document.head.appendChild(css);
  window.ALTrips = { load: load };
})();
