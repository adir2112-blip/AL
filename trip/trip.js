/* TEMPORARY family trip page (25.12.2026) — delete /trip/ after the trip.
   UI and copy rules come from the trip-app kit (Tbilisi/Warsaw examples): six tabs,
   a home card that answers "what now?", show-the-driver screens, works offline.
   Our architecture: no password, the link carries a token. /trip/?k=<token> loads the
   trip from Supabase (rpc get_trip, nothing after expires_at); documents open as short
   signed URLs from edge fn trip-doc; shared ticks/notes go through rpc trip_task/trip_note.
   No personal data lives in this repo. */
(function () {
  'use strict';
  var SB_URL = 'https://iwixjlfbifsbxtyppvqb.supabase.co';
  var SB_KEY = 'sb_publishable_iY-jr6JMmtFmyrS8QVQ5lA_qOKK9UrF';
  var app = document.getElementById('app');
  var D = {}, SH = { tasks: {}, notes: [] }, K = '', TITLE = '';
  var q0 = new URLSearchParams(location.search), FIX = q0.get('now');
  function NOW() { var t = FIX ? Date.parse(FIX) : NaN; return isNaN(t) ? Date.now() : t; }
  var EXT = ' target="_blank" rel="noopener noreferrer"';

  /* ---------- helpers ---------- */
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function v(x) { return x == null ? '' : String(x).trim(); }
  function $(id) { return document.getElementById(id); }
  function num(x) { return '<bdi class="num">' + esc(x) + '</bdi>'; }
  function soon(x, ph) { return v(x) ? esc(x) : '<span style="color:var(--gray2);font-weight:500">' + esc(ph || 'בקרוב') + '</span>'; }
  function waze(qq) { return 'https://waze.com/ul?q=' + encodeURIComponent(qq) + '&navigate=yes'; }
  function gmaps(qq) { return 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(qq); }
  function tel(p) { return 'tel:' + String(p).replace(/[^\d+]/g, ''); }
  var HE_DAYS = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'];
  function pd(s) { var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v(s)); return m ? new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])) : null; }
  function dm(s) { var d = pd(s); return d ? d.getUTCDate() + '.' + (d.getUTCMonth() + 1) : ''; }
  function wd(s) { var d = pd(s); return d ? HE_DAYS[d.getUTCDay()] : ''; }
  function dayDiff(a, b) { var x = pd(a), y = pd(b); return x && y ? Math.round((y - x) / 864e5) : 0; }
  function zoneDate(t, tz) { try { return new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(t)); } catch (e) { return new Date(t).toISOString().slice(0, 10); } }
  function zoneHM(t, tz) { try { return new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date(t)); } catch (e) { return ''; } }
  function at(date, hm, tz) { if (!pd(date) || !/^\d{1,2}:\d{2}$/.test(v(hm))) return NaN; var p = v(hm).split(':'); return Date.parse(date + 'T' + ('0' + p[0]).slice(-2) + ':' + p[1] + ':00' + (tz || '+01:00')); }
  function standalone() { return window.navigator.standalone === true || (window.matchMedia && matchMedia('(display-mode: standalone)').matches); }
  if (/iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)) document.documentElement.classList.add('ios');

  var IC = {
    plane: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="M21 15.5v-1.8l-8-5V4a1.5 1.5 0 0 0-3 0v4.7l-8 5v1.8l8-2.4V18l-2 1.4V21l3.5-1 3.5 1v-1.6L13 18v-4.9z"/></svg>',
    hotel: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M3 20V7l9-4 9 4v13M3 20h18M9 20v-5h6v5"/></svg>',
    doc: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h4"/></svg>',
    shield: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="M12 21s8-3.6 8-9.5V5.5L12 3 4 5.5v6C4 17.4 12 21 12 21z"/><path d="m9 12 2 2 4-4"/></svg>',
    chev: '<svg class="chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="m14 6-6 6 6 6"/></svg>',
    pin: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/></svg>',
    phone: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"/></svg>',
    cal: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="17" rx="3"/><path d="M3 10h18M8 2v4M16 2v4M8 14h3M8 17h6"/></svg>',
    car: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="M5 17h14M3 17v-5l2-5h14l2 5v5M3 12h18"/><circle cx="7" cy="17" r="2"/><circle cx="17" cy="17" r="2"/></svg>',
    arrow: '<svg viewBox="0 0 28 12" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M26 6H3M8 1.5 3 6l5 4.5"/></svg>',
    legs: '<svg viewBox="0 0 56 12" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M10 6h44" stroke-dasharray="3 3"/><path d="M2 6l8-4.5v9z" fill="currentColor" stroke="none"/></svg>',
    lock: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>',
    bag: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M6 9a6 6 0 0 1 12 0v10a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2z"/><path d="M9 9V7a3 3 0 0 1 6 0v2M9 14h6"/></svg>',
    x: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>'
  };

  /* original night-skyline illustration of Prague (castle and St. Vitus, Charles Bridge, Tyn towers) */
  var SKY = '<svg class="sky" viewBox="0 0 400 230" preserveAspectRatio="xMidYMax slice" aria-hidden="true">' +
    '<defs><linearGradient id="sg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffd98a"/><stop offset="1" stop-color="#d9973a"/></linearGradient>' +
    '<linearGradient id="riv" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2a2048"/><stop offset="1" stop-color="#1e2347"/></linearGradient></defs>' +
    '<g fill="#fff3d6" opacity=".75"><circle cx="30" cy="20" r="1.2"/><circle cx="120" cy="12" r="1"/><circle cx="210" cy="28" r="1.3"/><circle cx="300" cy="10" r="1"/><circle cx="370" cy="34" r="1.2"/><circle cx="250" cy="6" r=".9"/><circle cx="70" cy="44" r=".9"/><circle cx="160" cy="40" r=".8"/></g>' +
    '<path d="M0 120 Q60 92 130 104 T260 112 T400 100 V160 H0Z" fill="#241a3c" opacity=".9"/>' +
    '<path d="M0 128 Q40 96 110 100 Q150 104 175 132 V160 H0Z" fill="#2b1a3a"/>' +
    '<g fill="url(#sg)"><rect x="18" y="92" width="120" height="16" rx="1"/><path d="M78 92 V60 L84 30 L90 60 V92Z"/><path d="M64 92 V68 L69 50 L74 68 V92Z"/><path d="M94 92 V68 L99 52 L104 68 V92Z"/><path d="M108 92 h18 v-8 l-9 -8 l-9 8z"/><rect x="30" y="86" width="40" height="6"/></g>' +
    '<g fill="#3a1d34">' + (function () { var s = ''; for (var x = 24; x < 136; x += 8) s += '<rect x="' + x + '" y="96" width="3" height="5" rx="1"/>'; return s; })() + '</g>' +
    '<g fill="url(#sg)"><rect x="312" y="96" width="12" height="40"/><path d="M310 96 L318 62 L326 96Z"/><rect x="334" y="96" width="12" height="40"/><path d="M332 96 L340 62 L348 96Z"/><rect x="322" y="108" width="14" height="28"/><path d="M308 98 l2-9 2 9z M324 98 l2-9 2 9z M330 98 l2-9 2 9z M346 98 l2-9 2 9z"/></g>' +
    '<g fill="#3b2140"><path d="M180 140 v-18 l8-7 8 7 v18z"/><path d="M200 140 v-24 l10-8 10 8 v24z"/><path d="M224 140 v-16 l7-6 7 6 v16z"/><path d="M262 140 v-20 l9-8 9 8 v20z"/><path d="M284 140 v-14 l7-6 7 6 v14z"/><path d="M356 140 v-20 l9-7 9 7 v20z"/><path d="M378 140 v-14 l11-7 11 7 v14z"/></g>' +
    '<g fill="#ffcf73"><rect x="186" y="126" width="3" height="4"/><rect x="206" y="122" width="3" height="4"/><rect x="213" y="130" width="3" height="4"/><rect x="229" y="128" width="3" height="4"/><rect x="268" y="128" width="3" height="4"/><rect x="290" y="130" width="3" height="4"/><rect x="362" y="126" width="3" height="4"/><rect x="386" y="130" width="3" height="4"/></g>' +
    '<rect x="0" y="150" width="400" height="80" fill="url(#riv)"/>' +
    '<g stroke="#f0b54a" stroke-linecap="round" opacity=".5"><path d="M70 166h26M240 172h40M150 184h22M320 162h30M30 190h18M200 196h34"/></g>' +
    '<g fill="#22183a"><rect x="96" y="142" width="214" height="7"/>' + (function () { var s = ''; for (var x = 104; x < 300; x += 28) s += '<rect x="' + (x + 20) + '" y="149" width="8" height="14"/>'; return s; })() +
    '<path d="M86 149 V118 L96 104 L106 118 V149Z"/><path d="M300 149 V122 L310 110 L320 122 V149Z"/></g>' +
    '<g fill="#ffcf73"><rect x="94" y="126" width="4" height="6" rx="2"/><rect x="308" y="128" width="4" height="6" rx="2"/></g>' +
    '<g fill="#ffd98a">' + (function () { var s = ''; for (var x = 112; x < 300; x += 22) s += '<circle cx="' + x + '" cy="140" r="1.4"/>'; return s; })() + '</g></svg>';

  /* ---------- token + loading ---------- */
  function getToken() {
    var t = (q0.get('k') || '').trim().toLowerCase();
    try {
      if (/^[a-f0-9]{24,64}$/.test(t)) localStorage.setItem('trip_k', t);
      else t = localStorage.getItem('trip_k') || '';
    } catch (e) {}
    return /^[a-f0-9]{24,64}$/.test(t) ? t : '';
  }
  function fail(msg) { app.innerHTML = '<div class="splash"><img src="icon-192.png" alt="" width="96" height="96"><p>' + esc(msg) + '</p></div>'; }
  function rpc(fn, body) {
    return fetch(SB_URL + '/rest/v1/rpc/' + fn, {
      method: 'POST', headers: { apikey: SB_KEY, Authorization: 'Bearer ' + SB_KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(body)
    }).then(function (r) { if (!r.ok) throw new Error('http ' + r.status); return r.json(); });
  }
  var CACHE = function () { return 'trip_cache_' + K.slice(0, 8); };
  function accept(t) {
    D = t.data || {}; SH = t.shared || { tasks: {}, notes: [] }; SH.tasks = SH.tasks || {}; SH.notes = SH.notes || []; TITLE = t.title || '';
    try { localStorage.setItem(CACHE(), JSON.stringify(t)); } catch (e) {}
  }
  function load() {
    K = getToken();
    if (!K) return fail('הקישור לא שלם. פותחים שוב את הקישור שקיבלתם.');
    var cached = null;
    try { cached = JSON.parse(localStorage.getItem(CACHE()) || 'null'); } catch (e) {}
    if (cached && cached.data) { accept(cached); build(); }
    rpc('get_trip', { p_token: K }).then(function (t) {
      if (!t || !t.data) { try { localStorage.removeItem(CACHE()); } catch (e) {} return fail('הטיול הזה כבר לא זמין.'); }
      var changed = JSON.stringify(t) !== JSON.stringify(cached);
      accept(t);
      if (!cached || changed) build();
      warmDocs();
    }).catch(function () { if (!cached) fail('אין אינטרנט כרגע. מנסים שוב בעוד רגע.'); else offline(true); });
  }

  /* ---------- documents (signed URLs, images kept for offline by sw.js) ---------- */
  var CATS = { flights: 'כרטיסי טיסה', hotel: 'מלון', insurance: 'ביטוח', other: 'עוד מסמכים' };
  function docs(cat) { return (D.docs || []).filter(function (d) { return d && d.id && !d.hidden && (!cat || d.cat === cat); }); }
  function docById(id) { return (D.docs || []).filter(function (d) { return d && d.id === id; })[0]; }
  function isImg(d) { return /^image\//.test(v(d && d.mime)); }
  var signed = {};
  function sign(id) {
    var c = signed[id]; if (c && c.exp > Date.now()) return Promise.resolve(c.url);
    return fetch(SB_URL + '/functions/v1/trip-doc', { method: 'POST', headers: { apikey: SB_KEY, 'Content-Type': 'application/json' }, body: JSON.stringify({ k: K, id: id }) })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) { if (!j || !j.url) throw new Error('sign'); signed[id] = { url: j.url, exp: Date.now() + 25 * 60e3 }; return j.url; });
  }
  function docKey(id) { var d = docById(id); return d ? SB_URL + '/storage/v1/object/sign/trip-docs/' + d.path.split('/').map(encodeURIComponent).join('/') : ''; }
  function warmDocs() {
    if (!navigator.onLine || !('serviceWorker' in navigator)) return;
    docs().filter(isImg).forEach(function (d) { sign(d.id).then(function (u) { return fetch(u, { mode: 'no-cors' }); }).catch(function () {}); });
  }
  function openPdf(id) {
    var w = null; try { w = window.open('', '_blank'); } catch (e) {}
    if (w) { try { w.document.write('<p dir="rtl" style="font:20px sans-serif;text-align:center;margin-top:40vh">פותח את המסמך...</p>'); } catch (e) {} }
    sign(id).then(function (u) { if (w && !w.closed) w.location.href = u; else location.href = u; })
      .catch(function () { if (w && !w.closed) w.close(); toast('לא הצלחנו לפתוח את המסמך · צריך אינטרנט'); });
  }
  function docLink(d, title, sub) {
    var ic = d.cat === 'hotel' ? IC.hotel : d.cat === 'insurance' ? IC.shield : d.cat === 'flights' ? IC.plane : IC.doc;
    return '<a class="doc" href="#/view/' + esc(d.id) + '"><span class="ic">' + ic + '</span><span><b>' + esc(title || d.name || 'מסמך') + '</b>' +
      (v(sub || d.sub) ? '<span class="s">' + esc(sub || d.sub) + '</span>' : '') + '</span>' + IC.chev + '</a>';
  }
  function docBtn(id, label, cls) { return docById(id) ? '<a class="btn ' + (cls || 'line') + '" href="#/view/' + esc(id) + '">' + esc(label) + '</a>' : ''; }

  /* ---------- Bolt: open the app, fall back to the website ---------- */
  function openBolt() {
    var ua = navigator.userAgent || '', web = 'https://bolt.eu/';
    if (/Android/i.test(ua)) {
      location.href = 'intent://#Intent;action=android.intent.action.MAIN;category=android.intent.category.LAUNCHER;package=ee.mtakso.client;S.browser_fallback_url=' + encodeURIComponent(web) + ';end';
    } else if (document.documentElement.classList.contains('ios')) {
      var t = setTimeout(function () { if (!document.hidden) location.href = web; }, 1800);
      document.addEventListener('visibilitychange', function h() { if (document.hidden) clearTimeout(t); document.removeEventListener('visibilitychange', h); });
      location.href = 'bolt://';
    } else window.open(web, '_blank', 'noopener');
  }
  function boltHotel() {
    var h = D.hotel || {}, a = v(h.address);
    if (!a) return openBolt();
    var txt = (v(h.name) ? h.name + ', ' : '') + a, done = function () { toast('הכתובת של המלון הועתקה. ב-Bolt לוחצים על "לאן?" ומדביקים'); setTimeout(openBolt, 900); };
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(txt).then(done, function () { copyOld(txt) ? done() : openBolt(); });
    } catch (e) {}
    copyOld(txt) ? done() : openBolt();
  }
  function copyOld(txt) {
    var ta = document.createElement('textarea'); ta.value = txt; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;top:-100px;opacity:0';
    document.body.appendChild(ta); ta.select(); var ok = false; try { ok = document.execCommand('copy'); } catch (e) {} ta.remove(); return ok;
  }

  /* ---------- times ---------- */
  var IL = 'Asia/Jerusalem', PR = 'Europe/Prague';
  function T() {
    var o = (D.flights || {}).out || {}, b = (D.flights || {}).back || {};
    return {
      dep: at(o.date, o.dep_time, o.dep_tz || '+02:00'), arr: at(o.date, o.arr_time, o.arr_tz || '+01:00'),
      rdep: at(b.date, b.dep_time, b.dep_tz || '+01:00'), rarr: at(b.date, b.arr_time, b.arr_tz || '+02:00')
    };
  }
  function nTrip() { return dayDiff(D.start, D.end) + 1; }
  function todayPlan() { var t = zoneDate(NOW(), PR); return (D.schedule || []).filter(function (d) { return d.date === t; })[0]; }
  function tasksLeft() { return (D.tasks || []).filter(function (t) { return !(SH.tasks[t.k] && SH.tasks[t.k].done); }).length; }

  /* ---------- the "what now?" card ---------- */
  function renderNow() {
    var el = $('now'); if (!el) return;
    var now = NOW(), t = T(), o = (D.flights || {}).out || {}, b = (D.flights || {}).back || {}, h = (D.hotel || {}), l = tasksLeft();
    var prDate = zoneDate(now, PR), prHM = zoneHM(now, PR), x;
    var tasksBtn = '<a class="btn lime full" href="#/todo">' + (l ? 'משימות לפני הטיסה: ' + l + ' פתוחות' : 'כל המשימות בוצעו') + '</a>';
    if (!isNaN(t.dep) && now < t.dep - 30 * 36e5) {
      var days = dayDiff(zoneDate(now, IL), o.date);
      x = '<p class="phase">לפני הטיול</p><div class="row"><span class="big num">' + days + '</span><span>' + (days === 1 ? 'יום להמראה' : 'ימים להמראה') + '</span></div>' +
        '<p>המראה ב-' + num(dm(o.date)) + ' בשעה ' + num(o.dep_time) + ' משדה התעופה בן גוריון.</p><div class="btns">' + tasksBtn + '</div>';
    } else if (!isNaN(t.dep) && now < t.dep) {
      var hrs = (t.dep - now) / 36e5;
      var left = !isNaN(Date.parse(v(o.leave_at))) && now >= Date.parse(o.leave_at);
      x = '<p class="phase">' + (now >= at(o.date, o.airport_by, o.dep_tz || '+02:00') ? 'בנתב"ג' + (v(o.boarding) ? ' · עלייה למטוס ב-' + esc(o.boarding) : '') : left ? 'בדרך לנתב"ג' : hrs < 20 ? 'הלילה טסים' : 'מחר טסים') + '</p><h2>להיות בנתב"ג עד ' + num(o.airport_by || '') + '</h2>' +
        (!left && v(o.leave_note) ? '<p>' + esc(o.leave_note) + '</p>' : !left && v(o.leave_home) ? '<p>יוצאים מהבית בערך ב-<b class="num">' + esc(o.leave_home) + '</b>.</p>' : '') +
        '<div class="facts"><div class="f"><p class="k">המראה</p><p class="v">' + esc(o.dep_time) + '</p></div><div class="f"><p class="k">טרמינל</p><p class="v">' + esc(o.dep_terminal || '') + '</p></div><div class="f"><p class="k">טיסה</p><p class="v" style="font-size:17px">' + esc(o.flight_no || '') + '</p></div></div>' +
        (v(o.alert) ? '<div class="alert">' + esc(o.alert) + '</div>' : '') +
        '<div class="btns"><a class="btn lime" href="#/docs">כרטיסי הטיסה</a><a class="btn ghost" href="#/flights">הטיסה</a>' + (l ? '<a class="btn ghost full" href="#/todo">עוד ' + l + ' משימות פתוחות</a>' : '') + '</div>';
    } else if (!isNaN(t.arr) && now < t.arr) {
      x = '<p class="phase">בדרך לפראג</p><h2>נחיתה ב-' + num(o.arr_time) + '</h2><p>שעון פראג, שעה אחת פחות מישראל. נוחתים בטרמינל ' + esc(o.arr_terminal || '1') + '.</p>' +
        '<div class="btns"><a class="btn ghost full" href="#/hotel">המלון</a></div>';
    } else if (!isNaN(t.arr) && now < t.arr + 4 * 36e5) {
      x = '<p class="phase">נחתתם בפראג</p><h2>מהשדה למלון</h2><p>השעון כאן <b>שעה אחת אחורה</b>. אוספים מזוודה, ואז Bolt למלון, בערך 30 דקות. לא לוקחים מונית מהמציעים באולם.</p>' +
        (v(h.address) ? '<p class="addr-s">' + esc(h.name || '') + ' · ' + esc(h.address) + '</p>' : '') +
        '<div class="btns"><button class="btn lime full" type="button" data-bolt="hotel"><span class="row">' + IC.car + 'Bolt למלון</span></button><a class="btn ghost" href="#/show/driver">להראות לנהג</a>' + (v(h.address) ? '<a class="btn ghost" href="#/hotel">המלון</a>' : '') + '</div>';
    } else if (prDate >= v(D.start) && prDate <= v(D.end) && !(prDate === v(D.end) || (dayDiff(prDate, D.end) === 1 && prHM >= '18:00'))) {
      var d = dayDiff(D.start, prDate) + 1, tp = todayPlan(), next = tp ? (tp.items || []).filter(function (it) { return v(it.time) >= prHM; }).slice(0, 2) : [];
      x = '<p class="phase">יום <span class="num">' + d + '</span> מתוך ' + nTrip() + ' בפראג</p><h2>' + esc(tp && tp.title || (v(h.name) || 'פראג')) + '</h2>' +
        (next.length ? '<p>' + next.map(function (it) { return '<b class="num">' + esc(it.time) + '</b> ' + esc(it.title); }).join('<br>') + '</p>' : '<p>ערב נעים. מחר עוד יום בפראג.</p>') +
        '<div class="btns"><a class="btn lime" href="#/page/plan">הלו"ז של היום</a><a class="btn ghost" href="#/show/driver">להראות לנהג</a></div>';
    } else if (prDate >= v(D.start) && prDate <= v(D.end) && (isNaN(t.rdep) || now < t.rdep)) {
      var today = prDate === v(D.end);
      x = '<p class="phase">' + (today ? 'היום טסים הביתה' : 'מחר טסים הביתה') + ' · שעון פראג</p>' +
        (isNaN(t.rdep) ? '<h2>פרטי טיסת החזור בקרוב</h2><p>אדיר יעדכן כאן את השעה, ואז יופיע מתי יוצאים מהמלון.</p>'
          : '<h2>' + (v(b.leave_hotel) ? 'יציאה מהמלון ב-' + num(b.leave_hotel) : 'בשדה עד ' + num(b.airport_by || '')) + '</h2>' +
            '<div class="facts"><div class="f"><p class="k">בשדה עד</p><p class="v">' + esc(b.airport_by || '') + '</p></div><div class="f"><p class="k">המראה</p><p class="v">' + esc(b.dep_time) + '</p></div><div class="f"><p class="k">טיסה</p><p class="v" style="font-size:17px">' + esc(b.flight_no || '') + '</p></div></div>') +
        '<div class="btns"><a class="btn lime" href="#/show/airport">להראות לנהג</a><a class="btn ghost" href="#/flights">פרטי הטיסה</a></div>';
    } else if (!isNaN(t.rarr) && now < t.rarr) {
      x = '<p class="phase">בדרך הביתה</p><h2>נחיתה בנתב"ג ב-' + num(b.arr_time) + '</h2><p>שעון ישראל.</p>';
    } else {
      x = '<p class="phase">חזרתם</p><h2>ברוכים השבים</h2><p>כל המסמכים נשארים כאן, בטאב מסמכים.</p>';
    }
    el.innerHTML = x;
  }

  /* ---------- tabs ---------- */
  function hero() {
    return '<div class="hero">' + SKY + '<div class="hero-top"><span class="rt"><span>' + esc(D.from || 'TLV') + '</span>' + IC.arrow + '<span>' + esc(D.to || 'PRG') + '</span></span><span class="num">' + esc(dm(D.start)) + '-' + esc(dm(D.end)) + '.' + esc(v(D.end).slice(0, 4)) + '</span></div>' +
      '<div class="hero-in"><p class="hero-local">' + esc(D.city_local || '') + '</p><h1>' + esc(D.city || TITLE) + '</h1>' + (v(D.subtitle) ? '<p class="hero-sub">' + esc(D.subtitle) + '</p>' : '') + '</div></div>';
  }
  function tHome() {
    var w = D.welcome || {}, c = D.contact || {};
    var h = hero() + '<div class="cols"><div><div class="now" id="now"></div>' +
      '<div class="inst" id="inst"><img src="icon-192.png" alt=""><div><b>להוסיף למסך הבית</b><span>נפתח כמו אפליקציה, בנגיעה אחת</span></div><a class="btn lime" href="#/page/install">הוספה</a><button class="x" type="button" id="instno" aria-label="לא עכשיו">×</button></div>' +
      '<div class="more"><a href="#/page/plan">' + IC.cal + '<span><b>הלו"ז היומי</b><span>' + esc(nTrip()) + ' ימים, בקצב רגוע</span></span></a>' +
      '<a href="#" data-bolt>' + IC.car + '<span><b>הזמנת Bolt</b><span>מונית בנגיעה</span></span></a></div>';
    if (v(w.text)) h += '<div class="letter"><p class="k">' + esc(w.eyebrow || 'מכתב קטן') + '</p><h2 style="font-size:24px;font-weight:800;margin-top:2px">' + esc(w.title || '') + '</h2><p class="tx">' + esc(w.text) + '</p>' + (v(w.from) ? '<p class="sig">' + esc(w.from) + '</p>' : '') + '</div>';
    h += '</div><div><h2 class="h">שימושי בצ\'כיה</h2><div class="g2">' + (D.useful || []).map(function (u) {
      return '<div class="card"><p class="k">' + esc(u.k) + '</p><p class="v' + (/^[\d+ ]+$/.test(v(u.v)) ? ' num' : '') + '">' + esc(u.v) + '</p>' + (v(u.small) ? '<small>' + esc(u.small) + '</small>' : '') + '</div>';
    }).join('') + '</div>';
    (D.tips || []).forEach(function (tp) { h += '<h2 class="h">' + esc(tp.title) + '</h2><div class="card"><ul class="tips">' + (tp.items || []).map(function (i) { return '<li>' + esc(i) + '</li>'; }).join('') + '</ul>' + (v(tp.by) ? '<p class="k" style="margin-top:6px">' + esc(tp.by) + '</p>' : '') + '</div>'; });
    if (v(c.phone)) h += '<div class="card" style="margin-top:10px"><p class="k">משהו לא ברור?</p><p class="v">' + esc(c.name || '') + ' כאן בשבילכם</p><div class="btns"><a class="btn full" href="' + esc(tel(c.phone)) + '"><span class="row">' + IC.phone + 'חיוג ל' + esc(c.name || '') + '</span></a></div></div>';
    return h + '</div></div>';
  }
  // Ben Gurion flight board: ?flightType= is the only URL parameter the site has (25.12 check:
  // the flight-number search is a POST, nothing in the URL), so we open the right board and
  // show the flight number, plus a Google status search.
  function board(f) { return 'https://www.iaa.gov.il/airports/ben-gurion/flight-board/?flightType=' + (v(f.to) === 'TLV' ? 'arrivals' : 'departures'); }
  function boardBtns(f) {
    if (!v(f.flight_no)) return '';
    return '<a class="btn" href="' + esc(board(f)) + '"' + EXT + '>לוח הטיסות של נתב"ג<small>' + (v(f.to) === 'TLV' ? 'נחיתות' : 'המראות') + ', לחפש ' + esc(f.flight_no) + '</small></a>' +
      '<a class="btn line" href="' + esc('https://www.google.com/search?q=' + encodeURIComponent(v(f.flight_no).replace(/\s+/g, ''))) + '"' + EXT + '>סטטוס בגוגל<small>' + esc(f.flight_no) + '</small></a>';
  }
  function pass(f, home) {
    var ap = home === 'out' ? 'להיות בנתב"ג עד' : 'להיות בשדה עד';
    return '<article class="pass"><div class="top"><span>' + (v(f.airport_by) ? ap + ' <b class="num">' + esc(f.airport_by) + '</b>' : esc(f.airline || '')) + '</span>' + (v(f.flight_no) ? '<a class="tag" style="text-decoration:none" href="' + esc(board(f)) + '"' + EXT + '>' + esc(f.flight_no) + '</a>' : '') + '</div>' +
      '<div class="legs"><div class="p"><div class="cd">' + esc(f.from || '') + '</div><div class="tm">' + soon(f.dep_time, '--:--') + '</div><div class="ct">' + esc(f.from_name || '') + '</div></div>' +
      '<div class="mid">' + IC.legs + esc(f.duration || '') + '</div>' +
      '<div class="p"><div class="cd">' + esc(f.to || '') + '</div><div class="tm">' + soon(f.arr_time, '--:--') + '</div><div class="ct">' + esc(f.to_name || '') + '</div></div></div>' +
      ((f.passengers || []).length ? '<div class="tear"></div><div class="pax2">' + f.passengers.map(function (p) {
        return '<div class="seat"><div class="s">' + esc(p.seat || '') + '</div><div class="n">' + esc(p.name || '') + '</div>' + (v(p.bags) ? '<div class="bg">' + esc(p.bags) + '</div>' : '') + '</div>';
      }).join('') + '</div>' : '') + '</article>';
  }
  function leg(f, key, title) {
    f = f || {};
    var h = '<h2 class="h">' + title + (v(f.date) ? ' <small>· יום ' + esc(wd(f.date)) + ' ' + esc(dm(f.date)) + '</small>' : '') + '</h2>';
    if (!v(f.flight_no) && !v(f.dep_time)) return h + '<div class="soonc"><b>פרטי הטיסה בקרוב</b>אדיר יעדכן כאן את הטיסה, השעות והכרטיסים.</div>';
    h += pass(f, key);
    h += '<div class="card" style="margin-top:12px"><div class="code"><div><p class="k">קוד הזמנה' + (v(f.airline) ? ' ב-' + esc(f.airline) : '') + '</p><p class="c">' + soon(f.booking, '—') + '</p>' +
      (v(f.cabin) ? '<p class="k" style="margin-top:4px">' + esc(f.cabin) + '</p>' : '') + '</div></div>' +
      '<div class="btns">' + (v(f.booking) ? '<button class="btn line" type="button" data-copy="' + esc(f.booking) + '">העתקת הקוד</button>' : '') + (v(f.checkin_url) ? '<a class="btn" href="' + esc(f.checkin_url) + '"' + EXT + '>צ\'ק-אין<small>באתר החברה</small></a>' : '') + '</div>' +
      '<div class="btns">' + boardBtns(f) + '</div>' +
      (v(f.info) ? '<p class="k" style="margin-top:12px">' + esc(f.info) + '</p>' : '') + '</div>';
    if ((f.way || []).length) {
      h += '<div class="card way" style="margin-top:12px">' + f.way.map(function (s, i, a) {
        var last = i === a.length - 1;
        return '<div class="dot"><i' + (last ? ' class="o"' : '') + '></i>' + (last ? '' : '<u></u>') + '</div><div class="st">' + (v(s.time) ? '<span class="t">' + esc(s.time) + '</span> ' + esc(s.title) : '<b>' + esc(s.title) + '</b>') + (v(s.desc) ? '<span>' + esc(s.desc) + '</span>' : '') + '</div>';
      }).join('') + '</div>';
    }
    var bp = (f.passengers || []).map(function (p) { return docBtn(p.doc, 'כרטיס עלייה - ' + (p.short || p.name), 'lime'); }).join('');
    var all = (f.docs || []).map(function (id) { var d = docById(id); return d ? docBtn(id, d.name) : ''; }).join('');
    h += '<div class="btns">' + bp + all + '<a class="btn full" href="#/show/' + (key === 'out' ? 'driver' : 'airport') + '">' + (key === 'out' ? 'להראות לנהג: כתובת המלון' : 'להראות לנהג: לשדה התעופה') + '</a></div>';
    if (v(f.bag_note)) h += '<div class="card" style="margin-top:12px"><div class="bag">' + IC.bag + '<b>מה כל אחד לוקח</b><span>' + esc(f.bag_note) + '</span></div>' + (v(f.bag_warn) ? '<div class="warn">' + esc(f.bag_warn) + '</div>' : '') + '</div>';
    return h;
  }
  function tFlights() {
    var fl = D.flights || {}, o = fl.out || {};
    return '<div class="title"><h1>טיסות</h1><span>' + esc(o.airline || '') + '</span></div><div class="cols"><div>' + leg(fl.out, 'out', 'הלוך') + '</div><div>' + leg(fl.back, 'back', 'חזור') + '</div></div>';
  }
  function tHotel() {
    var o = D.hotel || {}, a = v(o.address);
    var h = '<div class="title"><h1>מלון</h1><span>' + esc(dm(D.start)) + '-' + esc(dm(D.end)) + ' · ' + esc(nTrip() - 1) + ' לילות</span></div><div class="cols"><div>';
    h += '<div class="hotel"><h2>' + (v(o.name) ? esc(o.name) : '<span style="direction:rtl;display:block">שם המלון בקרוב</span>') + '</h2><p class="addr">' + (a ? esc(a) : 'הכתובת תופיע כאן') + '</p>' +
      '<div class="facts"><div class="f"><p class="k">צ\'ק-אין</p><p class="v">' + soon(o.checkin) + '</p></div><div class="f"><p class="k">צ\'ק-אאוט</p><p class="v">' + soon(o.checkout) + '</p></div>' + (v(o.breakfast) ? '<div class="f"><p class="k">ארוחת בוקר</p><p class="v">' + esc(o.breakfast) + '</p></div>' : '') + '</div>' +
      '<div class="btns">' + (a ? '<a class="btn lime" href="' + esc(waze(a)) + '"' + EXT + '><span class="row">' + IC.pin + 'ניווט בווייז</span></a><a class="btn ghost" href="' + esc(gmaps(a)) + '"' + EXT + '><span class="row">' + IC.pin + 'גוגל מפות</span></a>' : '') +
      (v(o.phone) ? '<a class="btn ghost" href="' + esc(tel(o.phone)) + '"><span class="row">' + IC.phone + 'חיוג למלון</span></a>' : '') +
      '<button class="btn ghost" type="button" data-bolt="hotel"><span class="row">' + IC.car + 'Bolt למלון</span></button>' +
      '<a class="btn ghost full" href="#/show/driver">להראות לנהג את כתובת המלון</a></div></div>';
    h += '</div><div><h2 class="h">ההזמנה' + (v(o.via) ? ' <small>· ' + esc(o.via) + '</small>' : '') + '</h2><div class="card room">' +
      '<div class="ln"><span>מספר הזמנה</span><b class="num">' + soon(o.booking, '—') + '</b></div>' +
      (v(o.guest) ? '<div class="ln"><span>על שם</span><span>' + esc(o.guest) + '</span></div>' : '') + (v(o.dates) ? '<div class="ln"><span>תאריכים</span><span>' + esc(o.dates) + '</span></div>' : '') +
      (v(o.room) ? '<div class="ln"><span>חדר</span><span>' + esc(o.room) + '</span></div>' : '') +
      (v(o.phone) ? '<div class="ln"><span>טלפון</span><b class="num">' + esc(o.phone) + '</b></div>' : '') +
      '<div class="btns">' + docs('hotel').map(function (d) { return '<a class="btn line full" href="#/view/' + esc(d.id) + '">' + esc(d.name || 'אישור ההזמנה') + '</a>'; }).join('') + '</div></div>' +
      (o.notes || []).map(function (n) { return '<div class="warn" style="background:var(--soft)">' + esc(n) + '</div>'; }).join('');
    if (!v(o.name) && !a) h += '<div class="soonc" style="margin-top:12px"><b>פרטי המלון בקרוב</b>אדיר יעדכן כאן את הכתובת, השעות ואישור ההזמנה.</div>';
    return h + '</div></div>';
  }
  function tDocs() {
    var ins = D.insurance || {};
    var h = '<div class="title"><h1>מסמכים</h1><span>נגיעה פותחת בגדול</span></div><div class="cols"><div>';
    h += '<h2 class="h">ביטוח נסיעות</h2><div class="card room"><div class="ln"><span>חברה</span><b>' + soon(ins.company) + '</b></div><div class="ln"><span>מספר פוליסה</span><b class="num">' + soon(ins.policy) + '</b></div>' +
      '<div class="ln"><span>מוקד חירום בחו"ל</span><b class="num"><bdi dir="ltr">' + soon(ins.emergency_phone) + '</bdi></b></div>' +
      (ins.lines || []).map(function (r) { var hr = v(r.href), ok = /^(tel:|https:\/\/)/.test(hr); return '<div class="ln"><span>' + esc(r.label) + '</span>' + (ok ? '<a href="' + esc(hr) + '"' + (/^https/.test(hr) ? EXT : '') + '><b class="num"><bdi dir="ltr">' + esc(r.value) + '</bdi></b></a>' : '<b>' + esc(r.value) + '</b>') + '</div>'; }).join('') + (v(ins.note) ? '<p class="k" style="margin-top:8px">' + esc(ins.note) + '</p>' : '') +
      '<div class="btns">' + (v(ins.emergency_phone) ? '<a class="btn full" href="' + esc(tel(ins.emergency_phone)) + '"><span class="row">' + IC.phone + 'חיוג למוקד הביטוח</span></a>' : '') +
      docs('insurance').map(function (d) { return '<a class="btn line full" href="#/view/' + esc(d.id) + '">' + esc(d.name || 'הפוליסה') + '</a>'; }).join('') + '</div></div>';
    h += '<h2 class="h">כרטיסי טיסה</h2><div class="stack">' + (docs('flights').length ? docs('flights').map(function (d) { return docLink(d); }).join('') : '<div class="soonc">הכרטיסים יופיעו כאן</div>') + '</div>';
    h += '</div><div><h2 class="h">מלון</h2><div class="stack">' + (docs('hotel').length ? docs('hotel').map(function (d) { return docLink(d); }).join('') : '<div class="soonc">אישור המלון יופיע כאן</div>') + '</div>';
    if (docs('other').length) h += '<h2 class="h">עוד מסמכים</h2><div class="stack">' + docs('other').map(function (d) { return docLink(d); }).join('') + '</div>';
    h += '<p class="note">' + IC.lock + 'המסמכים נפתחים רק מהקישור האישי שלכם, וגוגל לא סורק את האתר.</p>';
    return h + '</div></div>';
  }
  function tTodo() {
    var ts = D.tasks || [];
    return '<div class="title"><h1>משימות</h1><span class="num" id="todocount"></span></div><div class="prog" aria-hidden="true"><i id="progbar"></i></div>' +
      '<div class="card" style="padding-block:4px"><ul class="todo" id="todolist">' + ts.map(function (t) {
        return '<li><label><input type="checkbox" data-k="' + esc(t.k) + '"><span><b>' + esc(t.title) + '</b>' + (v(t.small) ? '<small>' + esc(t.small) + '</small>' : '') + (v(t.when) ? '<span class="when">' + esc(t.when) + '</span>' : '') + '</span></label></li>';
      }).join('') + '</ul></div><p class="note">כל סימון נראה אצל כולם.</p>';
  }
  function tNotes() {
    var ph = (D.phones || []).map(function (p) {
      return '<div class="card" style="display:flex;align-items:center;justify-content:space-between;gap:10px"><div><b style="font-size:17.5px">' + esc(p.label) + '</b>' + (v(p.note) ? '<p class="k">' + esc(p.note) + '</p>' : '') + '</div><div style="display:flex;flex-direction:column;gap:6px;flex:none"><a class="btn" style="min-height:48px;padding:8px 14px" href="' + esc(tel(p.phone)) + '"><span class="row">' + IC.phone + '<bdi class="num">' + esc(p.phone) + '</bdi></span></a>' + (v(p.address) ? '<a class="btn line" style="min-height:44px;padding:6px 14px" href="' + esc(waze(p.address)) + '"' + EXT + '>Waze</a>' : '') + '</div></div>';
    }).join('');
    return '<div class="title"><h1>פתקים</h1><span>משותף לכולם</span></div>' +
      (ph ? '<h2 class="h">טלפונים חשובים</h2><div class="stack">' + ph + '</div><h2 class="h">הפתקים שלנו</h2>' : '') +
      '<div class="card compose"><label for="ntext" class="k" style="display:block;margin:0 2px 6px">פתק חדש</label><textarea id="ntext" maxlength="1000" dir="rtl" placeholder="מה לשמור? כתובת של מסעדה, רעיון, משהו לזכור"></textarea>' +
      '<div class="crow"><span class="cnt" id="ncnt"></span><button class="btn" type="button" id="nadd" disabled>הוספה</button></div></div>' +
      '<p class="empty" id="nempty">עוד אין כאן פתקים. אפשר לשמור כתובת של מסעדה, תמונה שאהבתם, או כל דבר ששווה לזכור.</p><ul class="nlist" id="nlist"></ul>';
  }

  /* ---------- overlay pages ---------- */
  var planDay = null;
  function pagePlan() {
    var s = D.schedule || [], t = zoneDate(NOW(), PR), hm = zoneHM(NOW(), PR);
    if (planDay == null) { planDay = 0; s.forEach(function (d, i) { if (d.date === t) planDay = i; }); if (t > v(D.end)) planDay = s.length - 1; }
    var day = s[planDay] || { items: [] }, its = day.items || [], nowI = -1;
    if (day.date === t) its.forEach(function (it, i) { if (v(it.time) && v(it.time) <= hm) nowI = i; });
    var h = '<div class="days">' + s.map(function (d, i) {
      return '<button type="button" class="day' + (i === planDay ? ' on' : '') + (d.date === t ? ' today' : '') + '" data-day="' + i + '"><small>' + esc(wd(d.date)) + '</small><b>' + esc(dm(d.date)) + '</b></button>';
    }).join('') + '</div>';
    if (v(D.plan_credit)) h += '<p class="credit">' + esc(D.plan_credit) + '</p>';
    h += '<p class="tip"><b>' + esc(day.title || '') + '</b>' + (v(day.note) ? '<br>' + esc(day.note) : '') + '</p>';
    h += '<div class="card way">' + its.map(function (it, i) {
      var last = i === its.length - 1, place = v(it.place) === '@hotel' ? v((D.hotel || {}).address) : v(it.place);
      var nb = (place ? '<a class="wz" href="' + esc(waze(place)) + '"' + EXT + '>Waze</a><a href="' + esc(gmaps(place)) + '"' + EXT + '>מפה</a>' : '') + (it.bolt ? '<button type="button" data-bolt' + (v(it.place) === '@hotel' ? '="hotel"' : '') + '>Bolt</button>' : '');
      return '<div class="dot"><i' + (last ? ' class="o"' : '') + '></i>' + (last ? '' : '<u></u>') + '</div><div class="st' + (i === nowI ? ' nowst' : '') + '">' +
        (v(it.time) ? '<span class="t">' + esc(it.time) + '</span> ' : '') + '<b style="display:inline">' + esc(it.title) + '</b>' + (v(it.desc) ? '<span>' + esc(it.desc) + '</span>' : '') + (nb ? '<div class="nb">' + nb + '</div>' : '') + '</div>';
    }).join('') + '</div><p class="note">השעות כלליות, בשעון פראג. אפשר לשנות לפי הכוח והמצב רוח.</p>';
    return h;
  }
  function pageInstall() {
    return '<div class="app-prev"><img src="icon-192.png" alt=""><div><b>' + esc(D.city || 'פראג') + '</b><p class="k">אייקון במסך הבית, נפתח כמו אפליקציה</p></div></div>' +
      '<div class="for-ios"><ol class="steps"><li><span>ללחוץ על כפתור השיתוף בספארי<small>באייפון חדש: קודם על שלוש הנקודות למטה, ואז "שיתוף"</small></span></li><li><span>לגלול למטה ולבחור "הוספה למסך הבית"</span></li><li><span>ללחוץ "הוסף" למעלה<small>האייקון מופיע במסך הבית</small></span></li></ol><p class="note">אם הקישור נפתח מתוך וואטסאפ ואין כפתור שיתוף: לפתוח אותו קודם בספארי.</p></div>' +
      '<div class="for-and"><ol class="steps"><li><span>ללחוץ על שלוש הנקודות למעלה בכרום</span></li><li><span>לבחור "הוספה למסך הבית" או "התקנת אפליקציה"</span></li><li><span>לאשר "התקנה"<small>האייקון מופיע במסך הבית</small></span></li></ol><p class="note">אם הקישור נפתח מתוך וואטסאפ: לבחור קודם "פתיחה בכרום".</p></div>';
  }
  function show(kind) {
    var h = D.hotel || {}, b = (D.flights || {}).back || {};
    if (kind === 'airport') return { t: 'להראות לנהג', html: '<div class="show"><p class="k">לשדה התעופה</p><p class="huge"><small>Dobrý den, prosím na letiště:</small>Letiště Václava Havla<br>Terminál ' + esc(b.dep_terminal || '1') + ', Odlety</p><p class="he">שדה התעופה של פראג, אולם היציאות.' + (v(b.dep_time) ? ' הטיסה ב-' + esc(b.dep_time) + '.' : '') + '</p></div>' };
    if (!v(h.address)) return { t: 'להראות לנהג', html: '<div class="soonc"><b>כתובת המלון בקרוב</b>ברגע שאדיר יעדכן את המלון, הכתובת תופיע כאן בגדול.</div>' };
    return { t: 'להראות לנהג', html: '<div class="show"><p class="k">אל המלון</p><p class="huge"><small>Dobrý den, prosím odvezte nás na tuto adresu:</small>' + esc(h.name || '') + '<br>' + esc(h.address) + '</p><p class="he">' + (v(h.phone) ? 'טלפון המלון: <bdi class="num" dir="ltr">' + esc(h.phone) + '</bdi>' : 'פראג') + '</p></div>' };
  }

  /* ---------- build + navigation (tabs stay out of history, the overlay goes in) ---------- */
  var TABS = [['home', 'בית'], ['flights', 'טיסות'], ['hotel', 'מלון'], ['docs', 'מסמכים'], ['todo', 'משימות'], ['notes', 'פתקים']];
  var TICON = {
    home: '<svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round" fill="none" aria-hidden="true"><path d="M4 10.5 12 4l8 6.5V20a1 1 0 0 1-1 1h-4.5v-6h-5v6H5a1 1 0 0 1-1-1z"/></svg>',
    flights: '<svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" fill="none" aria-hidden="true"><path d="M21 15.5v-1.8l-8-5V4a1.5 1.5 0 0 0-3 0v4.7l-8 5v1.8l8-2.4V18l-2 1.4V21l3.5-1 3.5 1v-1.6L13 18v-4.9z"/></svg>',
    hotel: '<svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" fill="none" aria-hidden="true"><path d="M3 19V6M3 15h18v4M21 15v-3a3 3 0 0 0-3-3h-7v6"/><circle cx="7" cy="11.5" r="2"/></svg>',
    docs: '<svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" fill="none" aria-hidden="true"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h4"/></svg>',
    todo: '<svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" fill="none" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="3"/><path d="m8.5 12 2.5 2.5 4.5-5"/></svg>',
    notes: '<svg viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" fill="none" aria-hidden="true"><path d="M5 4h14a1 1 0 0 1 1 1v10l-6 5H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1z"/><path d="M14 20v-5h6M8 9h8M8 13h4"/></svg>'
  };
  var cur = 'home', ovOpen = false, scrolls = {}, built = false;
  function build() {
    var ovWas = ovOpen;
    app.className = 'app';
    app.innerHTML = '<section class="tab" id="t-home">' + tHome() + '</section><section class="tab" id="t-flights">' + tFlights() + '</section><section class="tab" id="t-hotel">' + tHotel() + '</section>' +
      '<section class="tab" id="t-docs">' + tDocs() + '</section><section class="tab" id="t-todo">' + tTodo() + '</section><section class="tab" id="t-notes">' + tNotes() + '</section>';
    if (!built) {
      document.body.insertAdjacentHTML('beforeend',
        '<div class="offl" id="offl" role="status">אין אינטרנט כרגע · מה שנשמר בטלפון עדיין כאן</div>' +
        '<div class="toast" id="toast" role="status"><span id="toastt"></span><button type="button" id="toastx">סגירה</button></div>' +
        '<div class="ov" id="ov" role="dialog" aria-modal="true" aria-labelledby="ovtitle"><div class="bar"><h2 id="ovtitle"></h2><button class="close" type="button" data-close>' + IC.x + 'סגירה</button></div><div class="body" id="ovbody"></div></div>' +
        '<nav class="tabs" aria-label="ניווט"><div class="in">' + TABS.map(function (t) {
          return '<a href="#/' + (t[0] === 'home' ? '' : t[0]) + '" data-t="' + t[0] + '">' + TICON[t[0]] + t[1] + (t[0] === 'todo' ? '<span class="badge num" id="badge"></span>' : '') + '</a>';
        }).join('') + '</div></nav>');
      built = true;
    }
    document.title = (D.city || TITLE || 'טיול');
    syncShared();
    wireNotes();
    var inst = $('inst');
    try { if (inst && !standalone() && !localStorage.getItem('trip_inst_no')) inst.classList.add('on'); } catch (e) {}
    route(true);
    if (ovWas) route();
  }
  function parse() { var h = (location.hash || '').replace(/^#\/?/, '').split('/'); return { a: h[0] || 'home', b: h[1] }; }
  function showTab(t, keep) {
    if (!TABS.some(function (x) { return x[0] === t; })) t = 'home';
    if (t !== cur) scrolls[cur] = window.scrollY;
    cur = t;
    [].forEach.call(document.querySelectorAll('.tab'), function (s) { s.classList.toggle('on', s.id === 't-' + t); });
    [].forEach.call(document.querySelectorAll('.tabs a'), function (a) { var on = a.dataset.t === t; a.classList.toggle('on', on); if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    window.scrollTo(0, keep ? (scrolls[t] || 0) : 0);
    if (!ovOpen) document.body.classList.toggle('bar', t !== 'home');
    if (t === 'home') renderNow();
  }
  var ov = null;
  function openOv(kind, key) {
    ov = $('ov'); var title = '', html = '';
    if (kind === 'show') { var s = show(key); title = s.t; html = s.html; }
    else if (kind === 'page' && key === 'plan') { title = 'הלו"ז היומי'; html = pagePlan(); }
    else if (kind === 'page' && key === 'install') { title = 'הוספה למסך הבית'; html = pageInstall(); }
    else if (kind === 'view') {
      var d = docById(key); if (!d) return false;
      title = d.name || 'מסמך';
      if (isImg(d)) {
        html = '<img id="ovimg" alt="' + esc(title) + '" src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" style="min-height:200px;background:var(--soft)"><p class="hint">אפשר להגדיל עם שתי אצבעות' + (v(d.pdf) && docById(d.pdf) ? ' · <a href="#" data-pdf="' + esc(d.pdf) + '">הקובץ המקורי (PDF)</a>' : '') + '</p>';
        setTimeout(function () {
          var img = $('ovimg'); if (!img) return;
          sign(d.id).then(function (u) { img.src = u; }).catch(function () {
            // offline: sw.js keeps a copy under the path without the signature
            img.src = docKey(d.id); img.onerror = function () { img.replaceWith(Object.assign(document.createElement('p'), { className: 'empty', textContent: 'צריך אינטרנט כדי לפתוח את המסמך הזה בפעם הראשונה.' })); };
          });
        }, 0);
      } else {
        html = '<div class="soonc"><b>' + esc(title) + '</b>המסמך נפתח בחלון חדש.</div><div class="btns"><button class="btn full" type="button" data-pdf="' + esc(d.id) + '">פתיחת המסמך</button></div>';
      }
    } else return false;
    $('ovtitle').textContent = title;
    $('ovbody').innerHTML = html + '<button class="big-close" type="button" data-close>סגירה</button>';
    ov.classList.add('on'); ov.scrollTop = 0; ovOpen = true; document.body.style.overflow = 'hidden'; document.body.classList.add('bar');
    var dd = ov.querySelector('.day.on'); if (dd && dd.scrollIntoView) dd.scrollIntoView({ inline: 'center', block: 'nearest' });
    return true;
  }
  function closeOv() { if (!ov) return; ov.classList.remove('on'); ovOpen = false; document.body.style.overflow = ''; document.body.classList.toggle('bar', cur !== 'home'); }
  var lastTab = 'home';
  function route(first) {
    var p = parse();
    if (p.a === 'view' || p.a === 'show' || p.a === 'page') {
      if (first) showTab(lastTab);
      if (!openOv(p.a, p.b)) { closeOv(); history.replaceState(null, '', location.pathname + location.search + '#/' + (cur === 'home' ? '' : cur)); }
      return;
    }
    closeOv(); lastTab = p.a; showTab(p.a, !first);
  }
  addEventListener('hashchange', function () { route(false); });
  function closeAndBack() { if (history.length > 1 && /#\/(view|show|page)/.test(location.hash)) history.back(); else location.hash = '#/' + (cur === 'home' ? '' : cur); }

  /* ---------- shared tasks + notes ---------- */
  function syncShared() {
    [].forEach.call(document.querySelectorAll('#todolist input'), function (b) { b.checked = !!(SH.tasks[b.dataset.k] && SH.tasks[b.dataset.k].done); });
    var boxes = document.querySelectorAll('#todolist input'), n = 0; [].forEach.call(boxes, function (b) { if (b.checked) n++; });
    if ($('todocount')) $('todocount').textContent = n + ' מתוך ' + boxes.length + ' בוצעו';
    if ($('progbar')) $('progbar').style.width = (boxes.length ? n / boxes.length * 100 : 0) + '%';
    if ($('badge')) $('badge').textContent = boxes.length - n ? String(boxes.length - n) : '';
    renderNotes(); renderNow();
  }
  function renderNotes() {
    var ul = $('nlist'); if (!ul) return;
    var ns = (SH.notes || []).slice().reverse();
    $('nempty').style.display = ns.length ? 'none' : '';
    ul.innerHTML = ns.map(function (n) {
      var d = new Date(n.at), when = isNaN(d) ? '' : zoneDate(d, PR).slice(8, 10).replace(/^0/, '') + '.' + zoneDate(d, PR).slice(5, 7).replace(/^0/, '') + ' ' + zoneHM(d, PR);
      return '<li><p class="ntext">' + esc(n.text) + '</p><div class="nmeta"><span class="num">' + esc(when) + '</span><button class="ndel" type="button" data-ndel="' + esc(n.id) + '">מחיקה</button></div></li>';
    }).join('');
  }
  function wireNotes() {
    var ta = $('ntext'), add = $('nadd'); if (!ta) return;
    ta.addEventListener('input', function () { add.disabled = !ta.value.trim(); $('ncnt').textContent = ta.value.length > 800 ? ta.value.length + '/1000' : ''; });
    add.addEventListener('click', function () {
      var txt = ta.value.trim(); if (!txt) return; add.disabled = true;
      rpc('trip_note', { p_token: K, p_text: txt }).then(function (s) { if (s) { SH = s; ta.value = ''; renderNotes(); cacheShared(); } else toast('לא נשמר · נסו שוב'); })
        .catch(function () { add.disabled = false; toast('אין אינטרנט כרגע · הפתק לא נשמר, נסו שוב כשיחזור'); });
    });
    $('todolist') && $('todolist').addEventListener('change', function (e) {
      var b = e.target; if (!b || !b.dataset.k) return;
      SH.tasks[b.dataset.k] = { done: b.checked, at: new Date().toISOString() }; syncShared();
      rpc('trip_task', { p_token: K, p_key: b.dataset.k, p_done: b.checked }).then(function (s) { if (s) { SH = s; cacheShared(); syncShared(); } })
        .catch(function () { b.checked = !b.checked; SH.tasks[b.dataset.k] = { done: b.checked }; syncShared(); toast('אין אינטרנט כרגע · הסימון לא נשמר, נסו שוב כשיחזור'); });
    });
  }
  function cacheShared() { try { var c = JSON.parse(localStorage.getItem(CACHE()) || 'null'); if (c) { c.shared = SH; localStorage.setItem(CACHE(), JSON.stringify(c)); } } catch (e) {} }
  function poll() {
    if (document.hidden || !K || !built) return;
    rpc('get_trip', { p_token: K }).then(function (t) {
      if (!t || !t.data) return;
      var dataChanged = JSON.stringify(t.data) !== JSON.stringify(D);
      accept(t); offline(false);
      if (dataChanged) build(); else syncShared();
    }).catch(function () { offline(true); });
  }
  setInterval(poll, 20000);
  document.addEventListener('visibilitychange', function () { if (!document.hidden) poll(); });
  setInterval(function () { if (built && cur === 'home' && !ovOpen) renderNow(); }, 60000);

  /* ---------- misc ---------- */
  function offline(on) { var o = $('offl'); if (o) o.classList.toggle('on', !!on); }
  addEventListener('online', function () { offline(false); poll(); });
  addEventListener('offline', function () { offline(true); });
  var tt = null;
  function toast(msg) { var t = $('toast'); if (!t) return alert(msg); $('toastt').textContent = msg; t.classList.add('on'); clearTimeout(tt); tt = setTimeout(function () { t.classList.remove('on'); }, 4500); }

  document.addEventListener('click', function (e) {
    var el = e.target.closest && e.target.closest('[data-close],[data-bolt],[data-copy],[data-day],[data-pdf],[data-ndel],#instno,#toastx');
    if (!el) return;
    if (el.hasAttribute('data-close')) { e.preventDefault(); return closeAndBack(); }
    if (el.hasAttribute('data-bolt')) { e.preventDefault(); return el.getAttribute('data-bolt') === 'hotel' ? boltHotel() : openBolt(); }
    if (el.dataset.pdf) { e.preventDefault(); return openPdf(el.dataset.pdf); }
    if (el.dataset.day != null) { planDay = +el.dataset.day; var y = $('ov').scrollTop; openOv('page', 'plan'); $('ov').scrollTop = y; return; }
    if (el.dataset.ndel) {
      if (!confirm('למחוק את הפתק?')) return;
      rpc('trip_note', { p_token: K, p_del: el.dataset.ndel }).then(function (s) { if (s) { SH = s; renderNotes(); cacheShared(); } }).catch(function () { toast('אין אינטרנט כרגע · נסו שוב'); });
      return;
    }
    if (el.id === 'instno') { try { localStorage.setItem('trip_inst_no', '1'); } catch (x) {} $('inst').classList.remove('on'); return; }
    if (el.id === 'toastx') { $('toast').classList.remove('on'); return; }
    if (el.dataset.copy) {
      var txt = el.dataset.copy, done = function () { var o = el.textContent; el.textContent = 'הועתק'; setTimeout(function () { el.textContent = o; }, 1500); };
      if (navigator.clipboard) navigator.clipboard.writeText(txt).then(done, function () {}); else done();
    }
  });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && ovOpen) closeAndBack(); });

  if ('serviceWorker' in navigator) addEventListener('load', function () { navigator.serviceWorker.register('sw.js', { scope: './' }).catch(function () {}); });
  load();
})();
