export default {
  slug: "quote-generator",
  appName: "מחולל הצעת מחיר",
  title: "מחולל הצעת מחיר חינם - הצעת מחיר ב-PDF עם לוגו | A.L Systems",
  desc: "מחולל הצעת מחיר חינמי: ממלאים פרטי עסק, לקוח ופריטים, והמחולל מחשב מע\"מ ומוציא הצעת מחיר מעוצבת ב-PDF עם הלוגו שלכם. בלי הרשמה, הכל נשמר רק אצלכם.",
  eyebrow: "כלי חינמי · הצעת מחיר",
  h1: "מחולל הצעת מחיר ב-PDF",
  intro: "ממלאים את פרטי העסק, הלקוח והפריטים, ורואים מיד איך ההצעה נראית. המחולל מחשב סכומים ומע\"מ, מוסיף את הלוגו שלכם ומוציא קובץ PDF מוכן לשליחה. פרטי העסק נשמרים בדפדפן שלכם לפעם הבאה.",
  style: `
.q-wrap{ display:grid; grid-template-columns: minmax(0,1fr) minmax(0,1.05fr); gap:26px; align-items:start; }
.q-form fieldset{ border:0; padding:0; margin:0 0 20px; min-width:0; }
.q-form input, .q-form select, .q-form textarea{ min-width:0; max-width:100%; }
.q-form legend{ font-family:'Heebo',sans-serif; font-weight:800; font-size:1.05rem; color:var(--ink); margin-bottom:10px; padding:0; }
.q-form .tl-field{ margin-bottom:10px; }
.q-items{ display:grid; gap:8px; }
.q-item{ display:grid; grid-template-columns: minmax(0,1fr) 64px 96px 30px; gap:6px; align-items:center; }
.q-item input{ padding:9px 8px !important; font-size:.95rem !important; }
.q-logo{ display:flex; gap:10px; align-items:center; flex-wrap:wrap; }
.q-logo img{ max-height:42px; max-width:120px; border:1px solid var(--line); border-radius:8px; padding:3px; background:#fff; }
.q-chk{ display:flex; gap:8px; align-items:center; font-size:.9rem; color:var(--ink-soft); cursor:pointer; margin:6px 0; }
.q-side{ position:sticky; top:90px; }
.q-actions{ display:flex; gap:10px; flex-wrap:wrap; margin-bottom:12px; }
.q-hint{ font-size:.8rem; color:var(--ink-faint); margin:0 0 10px; }

/* the document */
.q-doc{ background:#fff; color:#1d1d1f; border:1px solid var(--line); border-radius:6px; box-shadow:0 18px 40px -24px rgba(0,0,0,.35); padding:34px 34px 26px; font-family:'Assistant','Heebo',Arial,sans-serif; font-size:13px; line-height:1.5; aspect-ratio: 210 / 297; overflow:hidden; display:flex; flex-direction:column; }
.q-doc .hd{ display:flex; justify-content:space-between; gap:16px; align-items:flex-start; border-bottom:3px solid #1f2a44; padding-bottom:14px; }
.q-doc .biz b{ display:block; font-size:18px; color:#1f2a44; }
.q-doc .biz span{ display:block; color:#555; font-size:12px; }
.q-doc .hd img{ max-height:64px; max-width:150px; object-fit:contain; }
.q-doc h2{ font-size:22px; margin:18px 0 2px; color:#1f2a44; font-family:'Heebo',Arial,sans-serif; }
.q-doc .meta{ display:flex; gap:18px; flex-wrap:wrap; color:#555; font-size:12px; }
.q-doc .to{ background:#f6f4ef; border-radius:6px; padding:10px 12px; margin:14px 0; }
.q-doc .to b{ color:#1f2a44; }
.q-doc .subj{ font-weight:700; margin:0 0 8px; }
.q-doc table{ width:100%; border-collapse:collapse; font-size:12.5px; }
.q-doc th{ background:#1f2a44; color:#fff; font-weight:700; padding:7px 8px; text-align:right; }
.q-doc td{ padding:7px 8px; border-bottom:1px solid #e6e2d8; vertical-align:top; }
.q-doc td.n, .q-doc th.n{ text-align:left; white-space:nowrap; font-variant-numeric:tabular-nums; }
.q-doc .tot{ margin-top:12px; margin-inline-start:auto; width:min(260px,100%); }
.q-doc .tot div{ display:flex; justify-content:space-between; padding:4px 0; font-variant-numeric:tabular-nums; }
.q-doc .tot .grand{ border-top:2px solid #1f2a44; margin-top:4px; padding-top:7px; font-size:16px; font-weight:800; color:#1f2a44; }
.q-doc .notes{ margin-top:16px; white-space:pre-wrap; color:#333; font-size:12px; }
.q-doc .sign{ margin-top:auto; display:flex; justify-content:space-between; gap:20px; padding-top:22px; font-size:12px; color:#555; }
.q-doc .sign span{ border-top:1px solid #999; padding-top:4px; min-width:150px; text-align:center; }
.q-doc .made{ text-align:center; font-size:9.5px; color:#999; margin-top:12px; }
.q-doc .empty td{ color:#aaa; text-align:center; }
@media (max-width: 960px){ .q-wrap{ grid-template-columns:minmax(0,1fr); } .q-side{ position:static; } }
@media (max-width: 480px){ .q-doc{ padding:18px; font-size:11px; aspect-ratio:auto; min-height:120vw; } .q-item{ grid-template-columns: minmax(0,1fr) 52px 80px 28px; } }

@media print{
  @page{ size:A4; margin:0; }
  html, body{ background:#fff !important; margin:0 !important; padding:0 !important; }
  body > *:not(#qPrint){ display:none !important; }
  #qPrint{ display:flex !important; width:210mm; height:296mm; border:0; border-radius:0; box-shadow:none; padding:16mm 15mm 12mm; aspect-ratio:auto; font-size:12.5px; overflow:hidden; -webkit-print-color-adjust:exact; print-color-adjust:exact; }
}
#qPrint{ display:none; }`,
  tool: `
      <div class="tl-panel q-wrap">
        <form class="q-form" id="qForm" onsubmit="return false" autocomplete="on">
          <fieldset>
            <legend>1. פרטי העסק שלכם</legend>
            <div class="tl-row2">
              <label class="tl-field"><span>שם העסק</span><input type="text" data-k="bName" placeholder="לדוגמה: שיפוצים כהן" autocomplete="organization"></label>
              <label class="tl-field"><span>ע.מ / ח.פ</span><input type="text" data-k="bId" inputmode="numeric" dir="ltr" style="text-align:right"></label>
            </div>
            <div class="tl-row2">
              <label class="tl-field"><span>טלפון</span><input type="tel" data-k="bPhone" dir="ltr" style="text-align:right" autocomplete="tel"></label>
              <label class="tl-field"><span>אימייל</span><input type="email" data-k="bEmail" dir="ltr" style="text-align:right" autocomplete="email"></label>
            </div>
            <label class="tl-field"><span>כתובת (לא חובה)</span><input type="text" data-k="bAddr" autocomplete="street-address"></label>
            <div class="tl-row2">
              <label class="tl-field"><span>סוג העסק</span>
                <select data-k="bType">
                  <option value="morshe">עוסק מורשה</option>
                  <option value="company">חברה בע"מ</option>
                  <option value="patur">עוסק פטור</option>
                </select>
              </label>
              <div class="tl-field"><span>לוגו (לא חובה)</span>
                <div class="q-logo"><input type="file" id="qLogoIn" accept="image/png,image/jpeg,image/webp,image/svg+xml" style="max-width:100%"><img id="qLogoPrev" alt="" hidden><button type="button" class="tl-x" id="qLogoDel" hidden aria-label="הסרת הלוגו">×</button></div>
              </div>
            </div>
          </fieldset>
          <fieldset>
            <legend>2. ללקוח</legend>
            <div class="tl-row2">
              <label class="tl-field"><span>שם הלקוח</span><input type="text" data-k="cName"></label>
              <label class="tl-field"><span>חברה / ח.פ (לא חובה)</span><input type="text" data-k="cCo"></label>
            </div>
            <div class="tl-row2">
              <label class="tl-field"><span>טלפון או אימייל של הלקוח</span><input type="text" data-k="cContact" dir="ltr" style="text-align:right"></label>
              <label class="tl-field"><span>נושא ההצעה</span><input type="text" data-k="subj" placeholder="לדוגמה: שיפוץ מטבח"></label>
            </div>
            <div class="tl-row3">
              <label class="tl-field"><span>מספר הצעה</span><input type="number" data-k="num" min="1" dir="ltr"></label>
              <label class="tl-field"><span>תאריך</span><input type="date" data-k="date"></label>
              <label class="tl-field"><span>בתוקף (ימים)</span><input type="number" data-k="valid" min="1" dir="ltr"></label>
            </div>
          </fieldset>
          <fieldset>
            <legend>3. פריטים</legend>
            <div class="q-item" aria-hidden="true" style="font-size:.78rem;color:var(--ink-faint)"><span>תיאור</span><span>כמות</span><span>מחיר ליחידה</span><span></span></div>
            <div class="q-items" id="qItems"></div>
            <div class="tl-btns" style="margin-top:8px"><button type="button" class="tl-small-btn" id="qAdd">+ הוספת שורה</button></div>
            <div class="tl-field" id="qVatBox" style="margin-top:12px">
              <span class="tl-lbl">המחירים שהקלדתם</span>
              <div class="tl-seg" id="qVatMode">
                <button type="button" class="on" data-v="excl">לפני מע"מ</button>
                <button type="button" data-v="incl">כוללים מע"מ</button>
              </div>
            </div>
          </fieldset>
          <fieldset>
            <legend>4. הערות ותנאים</legend>
            <label class="tl-field"><textarea data-k="notes" aria-label="הערות ותנאי תשלום"></textarea></label>
            <label class="q-chk"><input type="checkbox" data-k="sign"> שורת חתימה לאישור הלקוח</label>
            <label class="q-chk"><input type="checkbox" data-k="made"> שורה קטנה "נוצר בחינם ב-A.L Systems" בתחתית</label>
          </fieldset>
        </form>
        <div class="q-side">
          <div class="q-actions">
            <button type="button" class="btn btn-gold" id="qPdf">הורדה כ-PDF</button>
            <button type="button" class="btn btn-ghost" id="qNew">הצעה חדשה</button>
          </div>
          <p class="q-hint">בחלון שנפתח בחרו "שמירה כ-PDF" (Save as PDF) כיעד. בטלפון: שיתוף ← הדפסה ← שמירה כ-PDF.</p>
          <div class="q-doc" id="qDoc" aria-label="תצוגה מקדימה של הצעת המחיר"></div>
        </div>
      </div>`,
  script: `
(function(){
  var KEY = 'al_tools_quote_v1', VAT = 0.18;
  var form = document.getElementById('qForm'), itemsEl = document.getElementById('qItems'), doc = document.getElementById('qDoc');
  var vatMode = 'excl', logo = '';
  function $(id){ return document.getElementById(id); }
  function esc(s){ return String(s == null ? '' : s).replace(/[&<>"]/g, function(c){ return { '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;' }[c]; }); }
  function today(){ var d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10); }
  function heDate(iso){ if (!iso) return ''; var p = iso.split('-'); return p[2] + '/' + p[1] + '/' + p[0]; }
  function addDays(iso, n){ var d = new Date(iso + 'T12:00:00'); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); }
  function field(k){ return form.querySelector('[data-k="' + k + '"]'); }
  function val(k){ var f = field(k); return f.type === 'checkbox' ? f.checked : f.value.trim(); }

  function addItem(d, q, p){
    var row = document.createElement('div'); row.className = 'q-item';
    row.innerHTML = '<input type="text" class="d" placeholder="תיאור העבודה או המוצר" aria-label="תיאור">' +
      '<input type="number" class="q" min="0" step="any" dir="ltr" aria-label="כמות">' +
      '<input type="number" class="p" min="0" step="any" dir="ltr" aria-label="מחיר ליחידה">' +
      '<button type="button" class="tl-x" aria-label="מחיקת שורה">×</button>';
    row.querySelector('.d').value = d || ''; row.querySelector('.q').value = q == null ? 1 : q; row.querySelector('.p').value = p == null ? '' : p;
    row.querySelector('.tl-x').addEventListener('click', function(){ row.remove(); render(); save(); });
    itemsEl.appendChild(row);
  }
  function items(){
    return Array.prototype.map.call(itemsEl.querySelectorAll('.q-item'), function(r){
      return { d: r.querySelector('.d').value.trim(), q: parseFloat(r.querySelector('.q').value) || 0, p: parseFloat(r.querySelector('.p').value) || 0 };
    });
  }

  function save(){
    var data = { vatMode: vatMode, logo: logo, items: items() };
    form.querySelectorAll('[data-k]').forEach(function(f){ data[f.getAttribute('data-k')] = f.type === 'checkbox' ? f.checked : f.value; });
    try { localStorage.setItem(KEY, JSON.stringify(data)); } catch (e) { try { data.logo = ''; localStorage.setItem(KEY, JSON.stringify(data)); } catch (x) {} }
  }
  function load(){
    var data = {};
    try { data = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) {}
    var defs = { num: 1001, date: today(), valid: 30, sign: true, made: true, bType: 'morshe',
      notes: 'תנאי תשלום: שוטף + 30.\\nההצעה בתוקף למשך הזמן שמצוין למעלה.' };
    form.querySelectorAll('[data-k]').forEach(function(f){
      var k = f.getAttribute('data-k'), v = data[k] != null ? data[k] : defs[k];
      if (k === 'date') v = today();
      if (f.type === 'checkbox') f.checked = v == null ? false : !!v; else if (v != null) f.value = v;
    });
    vatMode = data.vatMode || 'excl'; logo = data.logo || '';
    var its = data.items && data.items.length ? data.items : [{ d: '', q: 1, p: '' }, { d: '', q: 1, p: '' }];
    its.forEach(function(i){ addItem(i.d, i.q, i.p === 0 ? '' : i.p); });
  }

  function render(){
    var type = val('bType'), patur = type === 'patur', its = items().filter(function(i){ return i.d || i.p; });
    $('qVatBox').hidden = patur;
    $('qVatMode').querySelectorAll('button').forEach(function(b){ b.classList.toggle('on', b.getAttribute('data-v') === vatMode); });
    var sum = its.reduce(function(s, i){ return s + i.q * i.p; }, 0), net, vat, total;
    if (patur) { net = sum; vat = 0; total = sum; }
    else if (vatMode === 'incl') { total = sum; net = sum / (1 + VAT); vat = total - net; }
    else { net = sum; vat = sum * VAT; total = net + vat; }
    var typeLbl = type === 'company' ? 'ח.פ' : (patur ? 'עוסק פטור' : 'עוסק מורשה');
    var bizLines = [val('bId') ? typeLbl + ' ' + val('bId') : '', val('bPhone') ? 'טל\\' ' + val('bPhone') : '', val('bEmail'), val('bAddr')].filter(Boolean);
    var date = val('date') || today(), valid = parseInt(val('valid'), 10) || 0;
    var rows = its.length ? its.map(function(i, n){
      return '<tr><td>' + (n + 1) + '</td><td>' + esc(i.d) + '</td><td class="n">' + i.q + '</td><td class="n">' + alMoney(i.p) + '</td><td class="n">' + alMoney(i.q * i.p) + '</td></tr>';
    }).join('') : '<tr class="empty"><td colspan="5">הפריטים שתוסיפו יופיעו כאן</td></tr>';
    var colLbl = patur ? '' : (vatMode === 'incl' ? ' (כולל מע"מ)' : '');
    var tot = patur
      ? '<div class="grand"><span>סה"כ לתשלום</span><span>₪ ' + alMoney(total) + '</span></div>'
      : '<div><span>סה"כ לפני מע"מ</span><span>₪ ' + alMoney(net) + '</span></div><div><span>מע"מ 18%</span><span>₪ ' + alMoney(vat) + '</span></div><div class="grand"><span>סה"כ לתשלום</span><span>₪ ' + alMoney(total) + '</span></div>';
    doc.innerHTML =
      '<div class="hd"><div class="biz"><b>' + (esc(val('bName')) || 'שם העסק שלכם') + '</b>' + bizLines.map(function(l){ return '<span>' + esc(l) + '</span>'; }).join('') + '</div>' + (logo ? '<img src="' + logo + '" alt="">' : '') + '</div>' +
      '<h2>הצעת מחיר מס\\' ' + esc(val('num') || '') + '</h2>' +
      '<div class="meta"><span>תאריך: ' + heDate(date) + '</span>' + (valid ? '<span>בתוקף עד: ' + heDate(addDays(date, valid)) + '</span>' : '') + '</div>' +
      '<div class="to">לכבוד: <b>' + (esc(val('cName')) || 'שם הלקוח') + '</b>' + (val('cCo') ? ' · ' + esc(val('cCo')) : '') + (val('cContact') ? ' · <bdi>' + esc(val('cContact')) + '</bdi>' : '') + '</div>' +
      (val('subj') ? '<p class="subj">הנדון: ' + esc(val('subj')) + '</p>' : '') +
      '<table><thead><tr><th style="width:28px">#</th><th>תיאור</th><th class="n">כמות</th><th class="n">מחיר ליחידה' + colLbl + '</th><th class="n">סה"כ</th></tr></thead><tbody>' + rows + '</tbody></table>' +
      '<div class="tot">' + tot + '</div>' +
      (patur ? '<p class="notes">העסק פטור ממע"מ (עוסק פטור).</p>' : '') +
      (val('notes') ? '<div class="notes">' + esc(val('notes')) + '</div>' : '') +
      (val('sign') ? '<div class="sign"><span>חתימת העסק</span><span>אישור הלקוח: שם, חתימה ותאריך</span></div>' : '<div class="sign"></div>') +
      (val('made') ? '<div class="made">נוצר בחינם במחולל הצעות המחיר של A.L Systems · al-systems.co.il/tools</div>' : '');
  }

  form.addEventListener('input', function(){ render(); save(); alToolUsed('edit'); });
  form.addEventListener('change', function(){ render(); save(); });
  $('qAdd').addEventListener('click', function(){ addItem('', 1, ''); itemsEl.lastChild.querySelector('.d').focus(); render(); });
  $('qVatMode').querySelectorAll('button').forEach(function(b){ b.addEventListener('click', function(){ vatMode = b.getAttribute('data-v'); render(); save(); }); });
  $('qLogoIn').addEventListener('change', function(){
    var f = this.files && this.files[0]; if (!f) return;
    if (f.size > 1500000) { this.value = ''; var h = document.querySelector('.q-hint'); h.textContent = 'הלוגו גדול מדי. בחרו קובץ עד 1.5MB.'; h.style.color = '#b3261e'; return; }
    var rd = new FileReader();
    rd.onload = function(){ logo = rd.result; showLogo(); render(); save(); alToolEvent('tool_logo'); };
    rd.readAsDataURL(f);
  });
  function showLogo(){ $('qLogoPrev').hidden = !logo; $('qLogoDel').hidden = !logo; if (logo) $('qLogoPrev').src = logo; }
  $('qLogoDel').addEventListener('click', function(){ logo = ''; $('qLogoIn').value = ''; showLogo(); render(); save(); });
  $('qPdf').addEventListener('click', function(){
    alToolUsed('pdf');
    alToolEvent('tool_download', { format: 'pdf', items: items().filter(function(i){ return i.d || i.p; }).length });
    var t = document.title; document.title = 'הצעת מחיר ' + (val('num') || '') + (val('cName') ? ' - ' + val('cName') : '');
    var old = document.getElementById('qPrint'); if (old) old.remove();
    var cp = doc.cloneNode(true); cp.id = 'qPrint'; cp.removeAttribute('aria-label'); document.body.appendChild(cp);
    window.print();
    setTimeout(function(){ document.title = t; var c = document.getElementById('qPrint'); if (c) c.remove(); }, 1000);
  });
  $('qNew').addEventListener('click', function(){
    var n = field('num'); n.value = (parseInt(n.value, 10) || 1000) + 1;
    ['cName','cCo','cContact','subj'].forEach(function(k){ field(k).value = ''; });
    field('date').value = today();
    itemsEl.innerHTML = ''; addItem('', 1, ''); addItem('', 1, '');
    render(); save(); window.scrollTo({ top: $('qForm').getBoundingClientRect().top + scrollY - 100, behavior: 'smooth' });
  });
  load(); showLogo(); render();
})();`,
  cta: {
    eyebrow: "כשיש הרבה הצעות מחיר",
    title: "שולחים הצעות מחיר ושוכחים לחזור ללקוחות?",
    text: "הצעה שנשלחה ולא קיבלה מעקב היא עסקה שהלכה למתחרה. אנחנו בונים לעסקים מערכת CRM שבה כל הצעה נשמרת ליד הלקוח, עם תזכורת מתי לחזור אליו ותמונה של כמה הצעות נסגרו בכל חודש.",
    links: [
      { href: "../demo/crm/", label: "להדגמה: מערכת CRM" },
      { href: "../blog/crm-recommended-small-business-comparison.html", label: "איך בוחרים CRM לעסק קטן" },
    ],
    wa: "היי, השתמשתי במחולל הצעות המחיר באתר ואשמח לשמוע על מערכת CRM",
  },
  waFloat: "היי, הגעתי ממחולל הצעות המחיר באתר ואשמח לשמוע על מערכת לעסק",
  article: `
        <h2>מה צריך להופיע בהצעת מחיר?</h2>
        <p>הצעת מחיר טובה עונה ללקוח על כל השאלות לפני שהוא שואל אותן. היא צריכה לכלול:</p>
        <ul>
          <li><strong>פרטי העסק:</strong> שם, מספר עוסק או ח.פ, טלפון ואימייל. לוגו נותן תחושה של עסק מסודר.</li>
          <li><strong>פרטי הלקוח ונושא ההצעה:</strong> כדי שגם אחרי שבוע יהיה ברור על מה מדובר.</li>
          <li><strong>מספר הצעה ותאריך:</strong> כך קל למצוא אותה כשהלקוח חוזר ואומר "לגבי ההצעה ששלחת".</li>
          <li><strong>פירוט פריטים:</strong> מה כלול, כמה יחידות ומה המחיר. פירוט ברור מקטין ויכוחים בהמשך.</li>
          <li><strong>מע"מ:</strong> לכתוב במפורש אם המחיר כולל מע"מ או לא.</li>
          <li><strong>תוקף ותנאי תשלום:</strong> עד מתי המחיר תקף, מתי משלמים ובאיזה אופן.</li>
          <li><strong>מקום לאישור:</strong> חתימה של הלקוח הופכת את ההצעה להסכמה ברורה.</li>
        </ul>

        <h2>הצעת מחיר לפני מע"מ או כולל מע"מ?</h2>
        <p>מול עסקים מקובל לכתוב מחירים לפני מע"מ, כי העסק מקזז את המע"מ. מול לקוחות פרטיים עדיף להציג את המחיר הסופי, כדי שהלקוח לא יגלה בסוף שהמחיר גבוה ב-18% ממה שחשב. במחולל בוחרים אם המחירים שהקלדתם כוללים מע"מ או לא, והוא מחשב את השאר. עוסק פטור לא מוסיף מע"מ בכלל, ובהצעה יופיע שהעסק פטור ממע"מ.</p>

        <h2>הצעת מחיר היא לא חשבונית</h2>
        <p>הצעת מחיר היא הצעה, ולא מסמך מס. אחרי שהלקוח מאשר ומשלם צריך להוציא קבלה או חשבונית מס דרך תוכנה מוכרת או דרך מנהל החשבונות. המחולל הזה מיועד לשלב שלפני הסגירה.</p>

        <h2>הטעות הכי יקרה: לא לחזור ללקוח</h2>
        <p>רוב ההצעות לא נסגרות ביום שהן נשלחות. לקוח מבקש כמה הצעות, משווה ודוחה את ההחלטה. העסקים שסוגרים יותר הם בדרך כלל אלה שמתקשרים יומיים-שלושה אחרי השליחה ושואלים אם יש שאלות. כדאי לרשום ליד כל הצעה מתי לחזור ללקוח, וכשיש הרבה הצעות לעבור לניהול מסודר במערכת.</p>
        <p class="tl-disclaimer">פרטי העסק, הלוגו וההצעות נשמרים רק בדפדפן שלכם (localStorage) ולא נשלחים אלינו. אם תנקו את נתוני הדפדפן, הם יימחקו.</p>`,
  faqTitle: "שאלות על הצעת מחיר",
  faq: [
    ["איך מורידים את הצעת המחיר כ-PDF?", "לוחצים על \"הורדה כ-PDF\", ובחלון ההדפסה בוחרים \"שמירה כ-PDF\" כיעד. בטלפון בוחרים שיתוף, אחר כך הדפסה ואז שמירה כ-PDF."],
    ["המחולל באמת חינמי?", "כן. אין הרשמה, אין הגבלה על מספר ההצעות ואין סימן מים. אפשר גם להסיר את השורה הקטנה בתחתית שמציינת איפה ההצעה נוצרה."],
    ["הפרטים שלי נשמרים?", "פרטי העסק והלוגו נשמרים בדפדפן שלכם בלבד, כדי שלא תצטרכו להקליד אותם שוב. שום פרט לא נשלח לשרת שלנו."],
    ["איך מחושב המע\"מ בהצעה?", "אם המחירים לפני מע\"מ, המחולל מוסיף 18%. אם המחירים כוללים מע\"מ, הוא מפרק את הסכום לסכום לפני מע\"מ ולמע\"מ. בעוסק פטור לא מתווסף מע\"מ."],
    ["הצעת מחיר חתומה מחייבת?", "הצעה שהלקוח חתם עליה היא ראיה טובה להסכמה על המחיר והתנאים. בעסקאות גדולות או מורכבות כדאי להיעזר בעורך דין לניסוח החוזה."],
  ],
};
