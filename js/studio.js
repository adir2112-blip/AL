/* Studio AL panel (dashboard.html#studio).
   The owner picks a task, writes what he needs and attaches files; the studio
   edge function has Claude write the content and this page turns it into the
   finished PowerPoint / Word / PDF with js/studio-render.js.
   Needs window.ALDash = {sb, SUPABASE_URL, authHeader} from dashboard.html. */
(function () {
  'use strict';
  var D = window.ALDash, R = window.ALStudioRender;
  var app = document.getElementById('studioApp');
  if (!D || !R || !app) return;

  var PPTX_LIB = 'https://cdn.jsdelivr.net/npm/pptxgenjs@3.12.0/dist/pptxgen.bundle.js';
  var JSZIP_LIB = 'https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js';
  var XLSX_LIB = 'https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js'; // 0.18.5 had CVE-2023-30533 / CVE-2024-22363
  var DOCX_LIB = 'https://cdn.jsdelivr.net/npm/docx@8.5.0/build/index.umd.js';
  var PDF_LIB = 'https://cdnjs.cloudflare.com/ajax/libs/html2pdf.js/0.10.1/html2pdf.bundle.min.js';
  var BANNER = new URL('assets/studio-mark.png', location.href).href;
  var MARK = 'assets/studio-mark.png';
  var MAX_BYTES = 18 * 1024 * 1024;

  var ICO = {
    deck_upgrade: '<path d="M12 3l2.4 4.9 5.4.8-3.9 3.8.9 5.4L12 15.4 7.2 17.9l.9-5.4L4.2 8.7l5.4-.8z"/>',
    deck_new: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4M7 12l3-3 2 2 4-4"/>',
    deck_editable: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>',
    doc: '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6M8 13h8M8 17h5"/>',
    analyze: '<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.3-4.3M8 11h6M11 8v6"/>',
    kb: '<path d="M4 5a2 2 0 0 1 2-2h12v16H6a2 2 0 0 0-2 2z"/><path d="M4 21a2 2 0 0 1 2-2h12M8 7h6M8 11h6"/>',
    research: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>',
    free: '<path d="M13 2L4 14h7l-1 8 9-12h-7z"/>',
    pdf_edit: '<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6"/><path d="M8 17c1.5-2 2.5-2 3 0s1.5 2 3-1"/>'
  };
  var TASKS = [
    { k: 'deck_upgrade', t: 'שדרוג מצגת', d: 'מצגת קיימת ← עיצוב מקצועי', accept: '.pptx,.pdf,.xlsx,.xls,.csv,image/*', ph: 'העלה את המצגת. מה לשפר? (למשל: להוסיף גרפים, לקצר את הטקסט, להוסיף שקף סיכום)', needFile: true },
    { k: 'deck_new', t: 'מצגת חדשה', d: 'מאפס, לפי נושא או טקסט', accept: '.xlsx,.xls,.csv,.pptx,.docx,.pdf,.txt,image/*', ph: 'על מה המצגת? למי היא מיועדת? אפשר להדביק כאן נתונים או לצרף קבצים.\nלמשל: מצגת סיכום חודשי למנהלי המוקד, עם הנתונים מהקובץ המצורף' },
    { k: 'deck_editable', t: 'הפיכה לעריכה', d: 'תמונות / PDF ← מצגת שאפשר לערוך', accept: 'image/*,.pdf', ph: 'העלה צילומי מסך או PDF של המצגת. הכל יועתק למצגת PowerPoint שאפשר לערוך.', needFile: true },
    { k: 'doc', t: 'מסמך Word / PDF', d: 'הצעת מחיר, דוח, מכתב', accept: '.xlsx,.xls,.csv,.pptx,.docx,.pdf,.txt,image/*', ph: 'איזה מסמך? למשל: הצעת מחיר לחברת מובמנט על חיבור תיבת גיבוי מיילים, 3 שעות עבודה, 300 ₪ לשעה' },
    { k: 'analyze', t: 'ניתוח קובץ', d: 'סיכום ותובנות מקובץ', accept: '.xlsx,.xls,.csv,.pptx,.docx,.pdf,.txt,image/*', ph: 'העלה קובץ. על מה לשים דגש? (לא חובה)', needFile: true },
    { k: 'kb', t: 'תוכן למאגר ידע', d: 'מצגת / PDF ← טקסט תמציתי ומסודר', accept: '.pptx,.pdf,.docx,.txt,image/*', ph: 'העלה מצגת או PDF. למי התוכן מיועד או על מה לשים דגש? (לא חובה)\nבסוף לוחצים "העתק טקסט" ומדביקים במערכת ניהול הידע.', needFile: true },
    { k: 'research', t: 'מחקר על נושא', d: 'איסוף מידע מהאינטרנט', accept: '.xlsx,.xls,.csv,.pptx,.docx,.pdf,.txt,image/*', ph: 'מה לחקור? למשל: מתחרים של Callio בישראל, מחירים ויכולות' },
    { k: 'pdf_edit', t: 'עריכת PDF', d: 'מילוי טקסט, תאריך וחתימה ביד', accept: '.pdf', ph: '' },
    { k: 'free', t: 'משימה חופשית', d: 'כל דבר אחר', accept: '.xlsx,.xls,.csv,.pptx,.docx,.pdf,.txt,image/*', ph: 'מה צריך?' }
  ];
  var KIND_LABEL = {}; TASKS.forEach(function (t) { KIND_LABEL[t.k] = t.t; });
  var MODELS = [
    { k: 'opus', t: 'Opus', d: 'מומלץ' },
    { k: 'fable', t: 'Fable', d: 'הכי חזק, יקר פי 2.5' },
    { k: 'sonnet', t: 'Sonnet', d: 'מהיר וזול' }
  ];

  var state = { design: (function () { try { return localStorage.getItem('st_design') === 'vivid' ? 'vivid' : 'classic'; } catch (e) { return 'classic'; } })(), kind: 'deck_new', model: 'opus', web: false, files: [], job: null, poll: null, jobs: [],
    template: '', templates: [], quote: true, client: '', clients: [], brand: '', editClient: null, cfBrand: null, settings: { hourly_rate: 300, vat_pct: 18 }, editing: false };

  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function $(id) { return document.getElementById(id); }
  function svg(p) { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + p + '</svg>'; }
  function task() { return TASKS.filter(function (t) { return t.k === state.kind; })[0]; }
  function loadScript(src) {
    return new Promise(function (ok, bad) {
      if (document.querySelector('script[src="' + src + '"]')) return ok();
      var s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = function () { bad(new Error('טעינת ספרייה נכשלה')); };
      document.head.appendChild(s);
    });
  }

  // ---------- layout ----------
  app.innerHTML =
    '<div class="st-layout">' +
      '<div class="st-main">' +
        '<p class="st-q">מה מכינים היום?</p>' +
        '<div class="st-tiles" id="stTiles">' + TASKS.map(function (t) {
          return '<button type="button" class="st-tile" data-k="' + t.k + '"><span class="st-ico">' + svg(ICO[t.k]) + '</span><b>' + t.t + '</b><small>' + t.d + '</small></button>';
        }).join('') + '</div>' +
        '<form id="stForm" class="st-form">' +
          '<textarea id="stPrompt" rows="5"></textarea>' +
          '<label class="st-drop" id="stDrop"><input type="file" id="stFile" multiple hidden>' +
            '<span>📎 גרור לכאן קבצים או לחץ לבחירה <small id="stAccept"></small></span></label>' +
          '<div class="st-files" id="stFiles"></div>' +
          '<div class="st-extra" id="stBrandBox"><span>מותג המצגת</span><select id="stBrand" aria-label="מותג"></select>' +
            '<button type="button" class="st-mini" data-cf="edit-brand">✎ מותג הלקוח</button>' +
            '<button type="button" class="st-mini" data-cf="new">+ לקוח חדש</button>' +
            '<small>לקוח עם צבע ולוגו: המצגת יוצאת במיתוג שלו</small></div>' +
          '<div class="st-extra" id="stDesignBox"><span>עיצוב המצגת</span><select id="stDesign" aria-label="עיצוב">' +
            '<option value="classic">קלאסי (נקי, עסקי)</option><option value="vivid">חי וצבעוני (גלים, כרטיסים ממוספרים)</option></select>' +
            '<small>העיצוב חל על קובץ ה-PowerPoint שיורד. התצוגה המקדימה כאן נשארת בעיצוב הקלאסי.</small></div>' +
          '<div class="st-extra" id="stTplBox"><span>תבנית קבועה</span><select id="stTpl" aria-label="תבנית"></select>' +
            '<button type="button" class="st-mini" id="stTplDel" title="מחק את התבנית">🗑</button>' +
            '<small id="stTplHint"></small></div>' +
          '<div class="st-extra" id="stQuoteBox">' +
            '<label class="st-check"><input type="checkbox" id="stQuote"> הצעת מחיר (מספור, לקוח ומע"מ)</label>' +
            '<div class="st-qopts" id="stQuoteOpts">' +
              '<label>לקוח <select id="stClient" aria-label="לקוח"></select></label>' +
              '<button type="button" class="st-mini" data-cf="edit">✎ ערוך</button>' +
              '<button type="button" class="st-mini" data-cf="new">+ לקוח חדש</button>' +
              '<label>תעריף לשעה <input id="stRate" type="number" min="0" step="10" inputmode="decimal"> ₪</label>' +
              '<label>מע"מ <input id="stVat" type="number" min="0" max="100" step="0.5" inputmode="decimal"> %</label>' +
              '<button type="button" class="st-mini" id="stSaveDefaults">שמור כברירת מחדל</button>' +
            '</div>' +
          '</div>' +
          '<div class="st-extra st-hide" id="stClientBox">' +
            '<div class="st-cform" id="stClientForm"><b id="cfTitle" style="grid-column:1/-1">לקוח חדש</b>' +
              '<input id="cfName" placeholder="שם הלקוח / החברה *" aria-label="שם הלקוח">' +
              '<input id="cfNo" placeholder="ח.פ / ע.מ" aria-label="ח.פ">' +
              '<input id="cfContact" placeholder="איש קשר" aria-label="איש קשר">' +
              '<input id="cfPhone" placeholder="טלפון" aria-label="טלפון" inputmode="tel">' +
              '<input id="cfEmail" placeholder="אימייל" aria-label="אימייל" type="email">' +
              '<input id="cfAddress" placeholder="כתובת" aria-label="כתובת">' +
              '<textarea id="cfNotes" rows="2" placeholder="הערות (למשל: מה כבר עשינו עבורם)" aria-label="הערות"></textarea>' +
              '<div class="st-brand"><b>מיתוג למצגות (לא חובה)</b>' +
                '<label>צבע המותג <input type="color" id="cfColor" value="#1c3d5e"></label>' +
                '<label>צבע כהה לשער <input type="color" id="cfDark" value="#1f2229"></label>' +
                '<label><input type="checkbox" id="cfUseBrand"> להשתמש במיתוג</label>' +
                '<input id="cfSite" placeholder="אתר הלקוח, למשל freefit.co.il" aria-label="אתר" dir="ltr">' +
                '<button type="button" class="st-mini" id="cfFetch">🔍 משוך מיתוג מהאתר</button>' +
                '<div class="st-pick st-hide" id="cfPick"></div>' +
                '<label>לוגו <input type="file" id="cfLogo" accept="image/*"></label>' +
                '<label>לוגו לרקע כהה <input type="file" id="cfLogoDark" accept="image/*"></label>' +
                '<label>תמונות למצגת (עד 6) <input type="file" id="cfImages" accept="image/*" multiple></label>' +
                '<div class="st-thumbs" id="cfThumbs"></div>' +
              '</div>' +
              '<div><button type="button" class="btn btn-gold" id="cfSave">שמור לקוח</button> <button type="button" class="btn btn-ghost" id="cfCancel">ביטול</button></div>' +
            '</div>' +
          '</div>' +
          '<div class="st-opts">' +
            '<div class="st-opt"><span>מקור מידע</span><div class="st-chips" id="stWeb">' +
              '<button type="button" data-v="0">הידע של Claude</button><button type="button" data-v="1">+ חיפוש באינטרנט</button></div></div>' +
            '<div class="st-opt"><span>מודל</span><div class="st-chips" id="stModel">' + MODELS.map(function (m) {
              return '<button type="button" data-v="' + m.k + '" title="' + m.d + '">' + m.t + ' <small>' + m.d + '</small></button>';
            }).join('') + '</div></div>' +
          '</div>' +
          '<div class="st-go"><button type="submit" class="btn btn-gold" id="stGo">צא לדרך 🚀</button>' +
            '<button type="button" class="btn btn-ghost st-hide" id="stStop">■ עצור</button>' +
            '<span class="st-err" id="stErr"></span></div>' +
        '</form>' +
        '<div id="stPdf" class="st-hide"></div>' +
        '<div id="stRun" class="st-run st-hide"></div>' +
        '<div id="stResult" class="st-result st-hide"></div>' +
      '</div>' +
      '<aside class="st-hist"><div class="st-hist-head"><b>היסטוריה</b><button type="button" id="stHistRefresh" title="רענון">↻</button></div><div id="stHist"><p class="dash-empty">טוען...</p></div></aside>' +
    '</div>';

  function paint() {
    var t = task();
    app.querySelectorAll('.st-tile').forEach(function (b) { b.classList.toggle('on', b.dataset.k === state.kind); });
    app.querySelectorAll('#stModel button').forEach(function (b) { b.classList.toggle('on', b.dataset.v === state.model); });
    var forcedWeb = state.kind === 'research';
    app.querySelectorAll('#stWeb button').forEach(function (b) {
      b.classList.toggle('on', (b.dataset.v === '1') === (state.web || forcedWeb));
      b.disabled = forcedWeb;
    });
    $('stPrompt').placeholder = t.ph;
    $('stFile').accept = t.accept;
    $('stAccept').textContent = '(' + t.accept.replace(/image\/\*/, 'תמונות').replace(/\./g, '').toUpperCase().replace(/,/g, ' / ') + ')';
    var isDeck = /^deck_/.test(state.kind);
    $('stBrandBox').classList.toggle('st-hide', !isDeck);
    $('stDesignBox').classList.toggle('st-hide', !isDeck);
    $('stDesign').value = state.design;
    $('stBrand').innerHTML = '<option value="">A.L Systems</option>' + state.clients.map(function (c) {
      return '<option value="' + c.id + '"' + (String(c.id) === String(state.brand) ? ' selected' : '') + '>' + esc(c.name) + (c.brand && c.brand.color ? ' 🎨' : '') + '</option>';
    }).join('');
    app.querySelector('[data-cf="edit-brand"]').classList.toggle('st-hide', !state.brand);
    app.querySelector('[data-cf="edit"]').classList.toggle('st-hide', !state.client);
    var tplOn = state.kind === 'deck_new' || state.kind === 'deck_upgrade';
    $('stTplBox').classList.toggle('st-hide', !tplOn);
    $('stTpl').innerHTML = '<option value="">ללא, מצגת רגילה</option>' + state.templates.map(function (t) {
      return '<option value="' + t.id + '"' + (String(t.id) === String(state.template) ? ' selected' : '') + '>' + esc(t.name) + '</option>';
    }).join('');
    $('stTplDel').classList.toggle('st-hide', !state.template);
    var tp = state.templates.filter(function (t) { return String(t.id) === String(state.template); })[0];
    $('stTplHint').textContent = tp ? (tp.last_result ? 'המבנה הקבוע, עם השוואה לפעם הקודמת (' + new Date(tp.updated_at).toLocaleDateString('he-IL') + ')' : 'המבנה הקבוע') : (state.templates.length ? '' : 'אחרי שתכין מצגת, אפשר לשמור אותה כתבנית לדוח החודשי');
    $('stQuoteBox').classList.toggle('st-hide', state.kind !== 'doc');
    $('stQuote').checked = state.quote;
    $('stQuoteOpts').classList.toggle('st-hide', !state.quote);
    $('stClient').innerHTML = '<option value="">בלי לקוח שמור</option>' + state.clients.map(function (c) {
      return '<option value="' + c.id + '"' + (String(c.id) === String(state.client) ? ' selected' : '') + '>' + esc(c.name) + (c.company_no ? ' · ' + esc(c.company_no) : '') + '</option>';
    }).join('');
    if (!$('stRate').value) $('stRate').value = state.settings.hourly_rate;
    if (!$('stVat').value) $('stVat').value = state.settings.vat_pct;
    $('stFiles').innerHTML = state.files.map(function (f, i) {
      return '<span class="st-file">' + esc(f.name) + ' <small>' + Math.max(1, Math.round(f.size / 1024)) + 'KB</small><button type="button" data-i="' + i + '" aria-label="הסר">×</button></span>';
    }).join('');
  }

  $('stTiles').addEventListener('click', function (e) {
    var b = e.target.closest('.st-tile'); if (!b) return;
    state.kind = b.dataset.k; paint();
    // the PDF editor works on its own, in the browser: no prompt, no Claude job
    var pdf = state.kind === 'pdf_edit';
    $('stForm').classList.toggle('st-hide', pdf);
    $('stPdf').classList.toggle('st-hide', !pdf);
    if (pdf) {
      if (!$('stPdf').dataset.ready && window.ALStudioPdf) { window.ALStudioPdf.mount($('stPdf')); $('stPdf').dataset.ready = '1'; }
    } else $('stPrompt').focus();
  });
  $('stModel').addEventListener('click', function (e) { var b = e.target.closest('button'); if (b) { state.model = b.dataset.v; paint(); } });
  $('stWeb').addEventListener('click', function (e) { var b = e.target.closest('button'); if (b) { state.web = b.dataset.v === '1'; paint(); } });
  $('stFiles').addEventListener('click', function (e) { var b = e.target.closest('button'); if (b) { state.files.splice(Number(b.dataset.i), 1); paint(); } });
  $('stFile').addEventListener('change', function () { addFiles(this.files); this.value = ''; });
  var drop = $('stDrop');
  ['dragenter', 'dragover'].forEach(function (ev) { drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.add('over'); }); });
  ['dragleave', 'drop'].forEach(function (ev) { drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.remove('over'); }); });
  drop.addEventListener('drop', function (e) { addFiles(e.dataTransfer.files); });
  function addFiles(list) {
    Array.prototype.forEach.call(list || [], function (f) { if (state.files.length < 20) state.files.push(f); });
    paint();
  }
  function err(msg) { $('stErr').textContent = msg || ''; }

  // ---------- templates, clients, quote defaults ----------
  $('stTpl').addEventListener('change', function () {
    state.template = this.value;
    var t = state.templates.filter(function (x) { return String(x.id) === String(state.template); })[0];
    if (t && t.prompt && !$('stPrompt').value.trim()) $('stPrompt').value = t.prompt;
    paint();
  });
  $('stTplDel').addEventListener('click', async function () {
    var t = state.templates.filter(function (x) { return String(x.id) === String(state.template); })[0];
    if (!t) return;
    if (this.dataset.sure !== '1') { this.dataset.sure = '1'; this.textContent = 'בטוח? לחץ שוב'; var b = this; setTimeout(function () { b.dataset.sure = ''; b.textContent = '🗑'; }, 3000); return; }
    var q = await D.sb.from('studio_templates').delete().eq('id', t.id);
    if (q.error) return err(q.error.message);
    state.template = ''; this.dataset.sure = ''; this.textContent = '🗑'; await loadLists();
  });
  $('stQuote').addEventListener('change', function () { state.quote = this.checked; paint(); });
  $('stClient').addEventListener('change', function () { state.client = this.value; paint(); });
  $('stBrand').addEventListener('change', function () { state.brand = this.value; paint(); });
  $('stDesign').addEventListener('change', function () { state.design = this.value; try { localStorage.setItem('st_design', this.value); } catch (e) {} });
  var CF = { cfName: 'name', cfNo: 'company_no', cfContact: 'contact', cfPhone: 'phone', cfEmail: 'email', cfAddress: 'address', cfNotes: 'notes' };
  function cfThumbs() {
    var b = state.cfBrand || {};
    $('cfThumbs').innerHTML = [b.logo, b.logo_dark].concat(b.images || []).filter(Boolean).map(function (u) { return '<img src="' + u + '" alt="">'; }).join('');
  }
  function openClientForm(c) {
    state.editClient = c ? c.id : null;
    state.cfBrand = c && c.brand ? JSON.parse(JSON.stringify(c.brand)) : { images: [] };
    $('cfTitle').textContent = c ? 'עריכת ' + c.name : 'לקוח חדש';
    Object.keys(CF).forEach(function (id) { $(id).value = c ? (c[CF[id]] || '') : ''; });
    $('cfColor').value = '#' + (state.cfBrand.color || '1c3d5e').toLowerCase();
    $('cfDark').value = '#' + (state.cfBrand.dark || '1f2229').toLowerCase();
    $('cfUseBrand').checked = !!state.cfBrand.color;
    $('cfSite').value = state.cfBrand.site || '';
    ['cfLogo', 'cfLogoDark', 'cfImages'].forEach(function (id) { $(id).value = ''; });
    found = null; $('cfPick').classList.add('st-hide');
    cfThumbs();
    $('stClientBox').classList.remove('st-hide');
    $('cfName').focus();
  }
  app.addEventListener('click', function (e) {
    var b = e.target.closest('[data-cf]'); if (!b) return;
    var id = b.dataset.cf === 'edit-brand' ? state.brand : b.dataset.cf === 'edit' ? state.client : null;
    openClientForm(id ? state.clients.filter(function (c) { return String(c.id) === String(id); })[0] : null);
  });
  $('cfCancel').addEventListener('click', function () { $('stClientBox').classList.add('st-hide'); });
  // logos keep their transparency; photos become small JPEGs
  function imgData(file, max, png) {
    return new Promise(function (ok, bad) {
      var img = new Image(), url = URL.createObjectURL(file);
      img.onload = function () {
        var sc = Math.min(1, max / Math.max(img.width, img.height)), c = document.createElement('canvas');
        c.width = Math.round(img.width * sc); c.height = Math.round(img.height * sc);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
        ok(png ? c.toDataURL('image/png') : c.toDataURL('image/jpeg', 0.8));
      };
      img.onerror = function () { bad(new Error('לא הצלחתי לקרוא את התמונה ' + file.name)); };
      img.src = url;
    });
  }
  $('cfLogo').addEventListener('change', async function () { if (this.files[0]) { state.cfBrand.logo = await imgData(this.files[0], 700, true); $('cfUseBrand').checked = true; cfThumbs(); } });
  $('cfLogoDark').addEventListener('change', async function () { if (this.files[0]) { state.cfBrand.logo_dark = await imgData(this.files[0], 700, true); cfThumbs(); } });
  $('cfImages').addEventListener('change', async function () {
    var list = []; for (var i = 0; i < Math.min(6, this.files.length); i++) list.push(await imgData(this.files[i], 900, false));
    state.cfBrand.images = list; cfThumbs();
  });
  $('cfColor').addEventListener('input', function () { $('cfUseBrand').checked = true; });

  // ---- brand from the client's website: the function fetches the page and
  // its images; here the owner picks the logo, the logo for dark backgrounds,
  // cover photos and the colour (also read from the logos themselves)
  function brandColors(dataUrl) {
    return new Promise(function (ok) {
      var img = new Image();
      img.onload = function () {
        try {
          var c = document.createElement('canvas'), w = c.width = 64, h = c.height = Math.max(1, Math.round(64 * img.height / img.width));
          var g = c.getContext('2d'); g.drawImage(img, 0, 0, w, h);
          var d = g.getImageData(0, 0, w, h).data, bins = {};
          for (var i = 0; i < d.length; i += 4) {
            var r = d[i], gg = d[i + 1], b = d[i + 2], a = d[i + 3];
            if (a < 200) continue;
            var mx = Math.max(r, gg, b), mn = Math.min(r, gg, b);
            if (mx - mn < 60 || mx < 50) continue; // greys, white and black are not a brand colour
            var k = [r >> 4, gg >> 4, b >> 4].join(','); bins[k] = (bins[k] || 0) + 1;
          }
          ok(Object.keys(bins).sort(function (x, y) { return bins[y] - bins[x]; }).slice(0, 2).map(function (k) {
            return k.split(',').map(function (v) { return ('0' + ((+v << 4) + 8).toString(16)).slice(-2); }).join('').toUpperCase();
          }));
        } catch (x) { ok([]); }
      };
      img.onerror = function () { ok([]); };
      img.src = dataUrl;
    });
  }
  function toPng(dataUrl, max) {
    return new Promise(function (ok) {
      var img = new Image();
      img.onload = function () {
        var w = img.naturalWidth || 600, h = img.naturalHeight || 200, sc = Math.min(1, max / Math.max(w, h));
        if (/svg/.test(dataUrl) && w < 300) sc = 600 / w; // vector logos are drawn sharp
        var c = document.createElement('canvas'); c.width = Math.round(w * sc); c.height = Math.round(h * sc);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        ok(c.toDataURL('image/png'));
      };
      img.onerror = function () { ok(null); };
      img.src = dataUrl;
    });
  }
  function toJpeg(dataUrl) {
    return new Promise(function (ok) {
      var img = new Image();
      img.onload = function () {
        var sc = Math.min(1, 1200 / Math.max(img.width, img.height)), c = document.createElement('canvas');
        c.width = Math.round(img.width * sc); c.height = Math.round(img.height * sc);
        var g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
        g.drawImage(img, 0, 0, c.width, c.height); ok(c.toDataURL('image/jpeg', 0.82));
      };
      img.onerror = function () { ok(null); };
      img.src = dataUrl;
    });
  }
  // a photo worth showing: not one flat colour (lazy-load placeholders and
  // transparent logos turned black come back from some sites)
  var okCache = {};
  function photoOk(dataUrl) {
    var key = String(dataUrl).length + ':' + String(dataUrl).slice(-64);
    if (okCache[key] != null) return Promise.resolve(okCache[key]);
    return new Promise(function (ok) {
      var img = new Image();
      img.onload = function () {
        try {
          var c = document.createElement('canvas'); c.width = 24; c.height = 24;
          var g = c.getContext('2d'); g.drawImage(img, 0, 0, 24, 24);
          var d = g.getImageData(0, 0, 24, 24).data, n = 0, sum = 0, sq = 0;
          for (var i = 0; i < d.length; i += 4) { var y = 0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2]; sum += y; sq += y * y; n++; }
          var mean = sum / n; ok(okCache[key] = Math.sqrt(Math.max(0, sq / n - mean * mean)) > 10);
        } catch (x) { ok(okCache[key] = true); }
      };
      img.onerror = function () { ok(okCache[key] = false); };
      img.src = dataUrl;
    });
  }
  async function cleanPhotos(list) {
    var out = [];
    for (var i = 0; i < (list || []).length; i++) if (await photoOk(list[i])) out.push(list[i]);
    return out;
  }
  var found = null;
  $('cfFetch').addEventListener('click', async function () {
    var url = $('cfSite').value.trim(), b = this;
    if (!url) return err('כתוב את כתובת האתר של הלקוח');
    b.disabled = true; b.textContent = 'סורק את האתר...'; err('');
    try {
      found = await call({ action: 'site_brand', url: url });
      var cols = found.colors.slice();
      for (var i = 0; i < found.logos.length; i++) (await brandColors(found.logos[i])).forEach(function (c) { if (cols.indexOf(c) < 0) cols.push(c); });
      found.allColors = cols.slice(0, 8);
      $('cfSite').value = found.site;
      if (!$('cfName').value.trim()) $('cfName').value = found.site.split('.')[0].toUpperCase();
      paintPick();
      if (!found.logos.length && !found.photos.length) err('לא מצאתי לוגו או תמונות באתר. אפשר להעלות אותם ידנית.');
    } catch (x) { err(x.message); }
    b.disabled = false; b.textContent = '🔍 משוך מיתוג מהאתר';
  });
  function paintPick() {
    var el = $('cfPick'), br = state.cfBrand;
    if (!found) return el.classList.add('st-hide');
    el.innerHTML =
      (found.logos.length ? '<p>לוגו: לחץ "לוגו" לרקע בהיר, "כהה" לשער הכהה</p><div class="st-pick-row">' + found.logos.map(function (u, i) {
        return '<div class="st-pick-logo"><img src="' + u + '" alt=""><span><button type="button" class="st-mini" data-pl="' + i + '">לוגו</button><button type="button" class="st-mini" data-pd="' + i + '">כהה</button></span></div>';
      }).join('') + '</div>' : '') +
      (found.photos.length ? '<p>תמונות למצגת: לשער, למעברים ולצד הטקסט (לחץ לבחירה, עד 6. עדיף צילומים של אנשים ופעילות)</p><div class="st-pick-row">' + found.photos.map(function (u, i) {
        return '<img class="st-pick-photo' + (found.sel && found.sel.indexOf(i) >= 0 ? ' on' : '') + '" data-pp="' + i + '" src="' + u + '" alt="">';
      }).join('') + '</div>' : '') +
      (found.allColors.length ? '<p>צבע המותג</p><div class="st-pick-row">' + found.allColors.map(function (c) {
        return '<button type="button" class="st-swatch" data-pc="' + c + '" style="background:#' + c + '" title="#' + c + '"></button>';
      }).join('') + '</div>' : '');
    el.classList.remove('st-hide');
  }
  $('cfPick').addEventListener('click', async function (e) {
    var t = e.target, br = state.cfBrand;
    if (t.dataset.pl != null || t.dataset.pd != null) {
      var png = await toPng(found.logos[Number(t.dataset.pl != null ? t.dataset.pl : t.dataset.pd)], 700);
      if (!png) return err('לא הצלחתי לקרוא את הלוגו הזה');
      if (t.dataset.pl != null) br.logo = png; else br.logo_dark = png;
      $('cfUseBrand').checked = true; cfThumbs(); t.textContent = '✓';
    } else if (t.dataset.pp != null) {
      var i = Number(t.dataset.pp); found.sel = found.sel || [];
      var at = found.sel.indexOf(i);
      if (at >= 0) found.sel.splice(at, 1); else if (found.sel.length < 6) found.sel.push(i);
      t.classList.toggle('on', found.sel.indexOf(i) >= 0);
      var imgs = [];
      for (var k = 0; k < found.sel.length; k++) { var j = await toJpeg(found.photos[found.sel[k]]); if (j && await photoOk(j)) imgs.push(j); }
      if (imgs.length < found.sel.length) err('תמונה אחידה (ריקה או שחורה) לא תיכנס למצגת. בחר תמונה אחרת.');
      br.images = imgs; $('cfUseBrand').checked = true; cfThumbs();
    } else if (t.dataset.pc) {
      $('cfColor').value = '#' + t.dataset.pc.toLowerCase(); $('cfUseBrand').checked = true;
      Array.prototype.forEach.call($('cfPick').querySelectorAll('.st-swatch'), function (x) { x.classList.toggle('on', x === t); });
    }
  });
  $('cfSave').addEventListener('click', async function () {
    var v = function (id) { var x = $(id).value.trim(); return x || null; };
    if (!v('cfName')) return err('כתוב את שם הלקוח');
    var row = {}; Object.keys(CF).forEach(function (id) { row[CF[id]] = v(id); });
    var b = state.cfBrand || {};
    row.brand = $('cfUseBrand').checked ? {
      color: $('cfColor').value.replace('#', '').toUpperCase(), dark: $('cfDark').value.replace('#', '').toUpperCase(),
      logo: b.logo || null, logo_dark: b.logo_dark || null, images: b.images || [], site: $('cfSite').value.trim()
    } : null;
    var q = state.editClient
      ? await D.sb.from('studio_clients').update(row).eq('id', state.editClient).select().single()
      : await D.sb.from('studio_clients').insert(row).select().single();
    if (q.error) return err(q.error.message);
    $('stClientBox').classList.add('st-hide');
    var id = String((q.data && q.data.id) || state.editClient);
    if (/^deck_/.test(state.kind)) state.brand = id; else state.client = id;
    built = {}; err(''); await loadLists();
    if (current && current.result && current.result.type === 'deck') show(current, true);
  });
  $('stSaveDefaults').addEventListener('click', async function () {
    var rate = Number($('stRate').value), vat = Number($('stVat').value), b = this;
    if (!(rate >= 0) || !(vat >= 0)) return err('תעריף ומע"מ צריכים להיות מספרים');
    var q = await D.sb.from('studio_settings').update({ hourly_rate: rate, vat_pct: vat }).eq('id', 1);
    if (q.error) return err(q.error.message);
    state.settings.hourly_rate = rate; state.settings.vat_pct = vat;
    b.textContent = 'נשמר ✓'; setTimeout(function () { b.textContent = 'שמור כברירת מחדל'; }, 1500);
  });
  async function loadLists() {
    var r = await Promise.all([
      D.sb.from('studio_templates').select('id,name,prompt,updated_at,last_result').order('name'),
      D.sb.from('studio_clients').select('*').order('name'),
      D.sb.from('studio_settings').select('*').eq('id', 1).maybeSingle()
    ]);
    if (!r[0].error) state.templates = (r[0].data || []).map(function (t) { return { id: t.id, name: t.name, prompt: t.prompt, updated_at: t.updated_at, last_result: !!t.last_result }; });
    if (!r[1].error) state.clients = r[1].data || [];
    if (!r[2].error && r[2].data) state.settings = r[2].data;
    paint();
    // a white logo (made for dark backgrounds) gets a dark tile on the light slides
    for (var i = 0; i < state.clients.length; i++) {
      var c = state.clients[i];
      if (c.brand && c.brand.logo) c.logoLight = await lightLogo(c.brand.logo);
    }
  }
  function lightLogo(dataUrl) {
    return new Promise(function (ok) {
      var img = new Image();
      img.onload = function () {
        try {
          var c = document.createElement('canvas'), w = c.width = 80, h = c.height = Math.max(1, Math.round(80 * img.height / img.width));
          var g = c.getContext('2d'); g.drawImage(img, 0, 0, w, h);
          var d = g.getImageData(0, 0, w, h).data, n = 0, light = 0;
          if (d[3] > 128) return ok(false); // an opaque background: the logo carries its own
          for (var i = 0; i < d.length; i += 4) {
            if (d[i + 3] < 128) continue;
            n++; if (0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2] > 215) light++;
          }
          ok(n > 0 && light / n > 0.4); // mostly white ink on a transparent background
        } catch (x) { ok(false); }
      };
      img.onerror = function () { ok(false); };
      img.src = dataUrl;
    });
  }

  // ---------- files -> what the function accepts ----------
  function b64(buf) {
    var bytes = new Uint8Array(buf), out = '', CH = 0x8000;
    for (var i = 0; i < bytes.length; i += CH) out += String.fromCharCode.apply(null, bytes.subarray(i, i + CH));
    return btoa(out);
  }
  function xmlText(xml) { return new DOMParser().parseFromString(xml, 'application/xml'); }
  // PowerPoint: the text of every slide in order, tables as rows "a | b | c"
  async function pptxText(file) {
    await loadScript(JSZIP_LIB);
    var zip = await window.JSZip.loadAsync(file);
    var names = Object.keys(zip.files).filter(function (n) { return /^ppt\/slides\/slide\d+\.xml$/.test(n); })
      .sort(function (a, b) { return Number(a.match(/\d+/)[0]) - Number(b.match(/\d+/)[0]); });
    var out = [];
    for (var i = 0; i < names.length; i++) {
      var doc = xmlText(await zip.file(names[i]).async('string'));
      var lines = [];
      var walk = function (node) {
        for (var c = node.firstElementChild; c; c = c.nextElementSibling) {
          if (c.localName === 'tbl') {
            Array.prototype.forEach.call(c.getElementsByTagNameNS('*', 'tr'), function (tr) {
              var row = Array.prototype.map.call(tr.getElementsByTagNameNS('*', 'tc'), function (tc) {
                return Array.prototype.map.call(tc.getElementsByTagNameNS('*', 't'), function (t) { return t.textContent; }).join(' ').trim();
              });
              if (row.join('')) lines.push(row.join(' | '));
            });
          } else if (c.localName === 'p') {
            var t = Array.prototype.map.call(c.getElementsByTagNameNS('*', 't'), function (t) { return t.textContent; }).join('').trim();
            if (t) lines.push(t);
          } else walk(c);
        }
      };
      walk(doc.documentElement);
      out.push('--- שקף ' + (i + 1) + ' ---\n' + lines.join('\n'));
    }
    return out.join('\n\n');
  }
  // pictures placed on the slides (often a table or chart pasted as a
  // screenshot): the bigger ones, not the logo or background repeated on
  // every slide, at most 10, in slide order
  async function pptxImages(file) {
    await loadScript(JSZIP_LIB);
    var zip = await window.JSZip.loadAsync(file);
    var rels = Object.keys(zip.files).filter(function (n) { return /^ppt\/slides\/_rels\/slide\d+\.xml\.rels$/.test(n); })
      .sort(function (a, b) { return Number(a.match(/\d+/)[0]) - Number(b.match(/\d+/)[0]); });
    var uses = {}, perSlide = [];
    for (var i = 0; i < rels.length; i++) {
      var xml = await zip.file(rels[i]).async('string'), media = [];
      (xml.match(/Target="\.\.\/media\/[^"]+"/g) || []).forEach(function (t) {
        var m = 'ppt/media/' + t.slice(17, -1);
        if (/\.(png|jpe?g|gif|bmp|webp)$/i.test(m) && media.indexOf(m) < 0) { media.push(m); uses[m] = (uses[m] || 0) + 1; }
      });
      perSlide.push({ slide: Number(rels[i].match(/slide(\d+)\.xml/)[1]), media: media });
    }
    var out = [], taken = {};
    for (var j = 0; j < perSlide.length && out.length < 10; j++) {
      for (var k = 0; k < perSlide[j].media.length && out.length < 10; k++) {
        var name = perSlide[j].media[k];
        if (uses[name] > 2 || taken[name]) continue; // template art, or already sent
        var blob = await zip.file(name).async('blob');
        if (blob.size < 15000) continue; // icons and logos
        taken[name] = true;
        out.push({ slide: perSlide[j].slide, blob: blob });
      }
    }
    return out;
  }
  async function docxText(file) {
    await loadScript(JSZIP_LIB);
    var zip = await window.JSZip.loadAsync(file);
    var doc = xmlText(await zip.file('word/document.xml').async('string'));
    var lines = [];
    var walk = function (node) {
      for (var c = node.firstElementChild; c; c = c.nextElementSibling) {
        if (c.localName === 'tbl') {
          Array.prototype.forEach.call(c.getElementsByTagNameNS('*', 'tr'), function (tr) {
            var row = Array.prototype.map.call(tr.getElementsByTagNameNS('*', 'tc'), function (tc) {
              return Array.prototype.map.call(tc.getElementsByTagNameNS('*', 't'), function (t) { return t.textContent; }).join('').trim();
            });
            if (row.join('')) lines.push(row.join(' | '));
          });
        } else if (c.localName === 'p') {
          var t = Array.prototype.map.call(c.getElementsByTagNameNS('*', 't'), function (t) { return t.textContent; }).join('').trim();
          if (t) lines.push(t);
        } else walk(c);
      }
    };
    walk(doc.documentElement);
    return lines.join('\n');
  }
  // Excel: every sheet as CSV text (the first 2,000 rows of each)
  async function xlsxText(file) {
    await loadScript(XLSX_LIB);
    var wb = window.XLSX.read(await file.arrayBuffer(), { type: 'array', cellDates: true });
    return wb.SheetNames.map(function (name) {
      var csv = window.XLSX.utils.sheet_to_csv(wb.Sheets[name], { blankrows: false, dateNF: 'dd.mm.yyyy' });
      var rows = csv.split('\n').filter(function (l) { return l.replace(/,/g, '').trim(); });
      return '--- גיליון: ' + name + ' (' + rows.length + ' שורות) ---\n' + rows.slice(0, 2000).join('\n') + (rows.length > 2000 ? '\n... (עוד ' + (rows.length - 2000) + ' שורות לא נשלחו)' : '');
    }).join('\n\n');
  }
  // big photos are scaled down: enough for Claude to read, much smaller to send
  function shrinkImage(file) {
    return new Promise(function (ok, bad) {
      var img = new Image(), url = URL.createObjectURL(file);
      img.onload = function () {
        var max = 2000, sc = Math.min(1, max / Math.max(img.width, img.height));
        var c = document.createElement('canvas'); c.width = Math.round(img.width * sc); c.height = Math.round(img.height * sc);
        var g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); // transparent screenshots stay readable
        g.drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        ok(c.toDataURL('image/jpeg', 0.88).split(',')[1]);
      };
      img.onerror = function () { bad(new Error('לא הצלחתי לקרוא את התמונה ' + (file.name || ''))); };
      img.src = url;
    });
  }
  // a smaller copy of an attached picture, saved with a document so it can be shown inside it
  function showImage(file) {
    return new Promise(function (ok, bad) {
      var img = new Image(), url = URL.createObjectURL(file);
      img.onload = function () {
        var sc = Math.min(1, 1400 / Math.max(img.width, img.height));
        var c = document.createElement('canvas'); c.width = Math.round(img.width * sc); c.height = Math.round(img.height * sc);
        var g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        ok({ src: c.toDataURL('image/jpeg', 0.82), w: c.width, h: c.height });
      };
      img.onerror = function () { bad(new Error('לא הצלחתי לקרוא את התמונה ' + file.name)); };
      img.src = url;
    });
  }
  async function prepFiles() {
    var out = [], total = 0;
    for (var i = 0; i < state.files.length; i++) {
      var f = state.files[i], n = f.name.toLowerCase();
      if (/\.pptx$/.test(n)) {
        var pics = await pptxImages(f), txt = await pptxText(f);
        if (pics.length) txt += '\n\n(תמונות מהשקפים ' + pics.map(function (p) { return p.slide; }).join(', ') + ' מצורפות בנפרד, "תמונה משקף N")';
        out.push({ name: f.name, type: 'text', text: txt });
        for (var pi = 0; pi < pics.length; pi++) {
          out.push({ name: f.name + ' – תמונה משקף ' + pics[pi].slide, type: 'image/jpeg', data: await shrinkImage(pics[pi].blob) });
          total += out[out.length - 1].data.length;
        }
        total += txt.length;
        continue;
      }
      else if (/\.docx$/.test(n)) out.push({ name: f.name, type: 'text', text: await docxText(f) });
      else if (/\.(xlsx|xls|xlsm)$/.test(n)) out.push({ name: f.name, type: 'text', text: await xlsxText(f) });
      else if (/\.(txt|csv|md)$/.test(n)) out.push({ name: f.name, type: 'text', text: await f.text() });
      else if (/^image\//.test(f.type)) out.push({ name: f.name, type: 'image/jpeg', data: await shrinkImage(f), show: state.kind === 'deck_editable' ? undefined : await showImage(f) });
      else if (f.type === 'application/pdf' || /\.pdf$/.test(n)) out.push({ name: f.name, type: 'application/pdf', data: b64(await f.arrayBuffer()) });
      else throw new Error('סוג קובץ לא נתמך: ' + f.name);
      var o = out[out.length - 1]; total += (o.data || o.text || '').length + (o.show ? o.show.src.length : 0);
    }
    if (total > MAX_BYTES * 1.37) throw new Error('הקבצים גדולים מדי (עד 18MB ביחד)');
    return out;
  }

  // ---------- run ----------
  async function call(body) {
    var r = await fetch(D.SUPABASE_URL + '/functions/v1/studio', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: await D.authHeader() }, body: JSON.stringify(body) });
    var j = await r.json().catch(function () { return {}; });
    if (!r.ok || !j.ok) throw new Error(j.error || ('שגיאה ' + r.status));
    return j;
  }

  $('stForm').addEventListener('submit', async function (e) {
    e.preventDefault(); err('');
    var t = task(), prompt = $('stPrompt').value.trim();
    if (t.needFile && !state.files.length) return err('צרף קובץ למשימה הזו');
    if (!prompt && !state.files.length) return err('כתוב מה להכין');
    busy(true, 'מכין את הקבצים...');
    try {
      var files = await prepFiles();
      var body = { action: 'start', kind: state.kind, prompt: prompt, model: state.model, web: state.web, files: files };
      if ((state.kind === 'deck_new' || state.kind === 'deck_upgrade') && state.template) body.template_id = Number(state.template);
      if (/^deck_/.test(state.kind)) body.brand_id = state.brand ? Number(state.brand) : (state.template ? undefined : null);
      if (state.kind === 'doc' && state.quote) body.quote = { client_id: state.client ? Number(state.client) : null, rate: $('stRate').value, vat: $('stVat').value };
      var j = await call(body);
      watch(j.id);
    } catch (x) { busy(false); err(x.message); }
  });
  $('stStop').addEventListener('click', async function () {
    if (!state.job) return;
    try { await call({ action: 'cancel', id: state.job }); } catch (x) { /* the poll shows the state */ }
    stopPoll(); busy(false); loadHist();
  });

  function busy(on, msg) {
    $('stGo').disabled = on;
    $('stStop').classList.toggle('st-hide', !on);
    $('stRun').classList.toggle('st-hide', !on);
    if (on) $('stRun').innerHTML = '<span class="st-spin"></span><b id="stRunMsg">' + esc(msg || 'עובד על זה...') + '</b> <small id="stClock"></small>';
  }
  function stopPoll() { clearInterval(state.poll); state.poll = null; state.job = null; }

  async function fillMissing(row) {
    var n = row.result.missing.reduce(function (k, m) { return k + (m.values || []).length; }, 0);
    try {
      var j = await call({ action: 'start', parent_id: row.id, fill: true, model: row.model || state.model, files: [] });
      watch(j.id, 'משלים ' + n + ' נתונים מהמקור שחסרו במצגת...');
    } catch (x) { err(x.message); }
  }
  // msg: keep the result on screen while a follow-up runs
  function watch(id, msg) {
    stopPoll();
    state.job = id;
    remember(id);
    var t0 = Date.now();
    busy(true, msg || (state.web || state.kind === 'research' ? 'מחפש באינטרנט וכותב... (מחקר לוקח כמה דקות)' : 'Claude כותב... (משימה גדולה יכולה לקחת כמה דקות)'));
    if (!msg) $('stResult').classList.add('st-hide');
    loadHist();
    // a job on the owner's computer (his Claude subscription) waits for it; past its time the server moves it to the API
    var pcSeen = false, tLimit = 480, lastAsk = 0;
    state.poll = setInterval(async function () {
      var s = Math.round((Date.now() - t0) / 1000);
      var c = $('stClock'); if (c) c.textContent = Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
      if (s % 3) return;
      // light poll: the stored request of a computer job can be large
      var q = await D.sb.from('studio_jobs').select('id,status,pc_state:result->pc->>state').eq('id', id).maybeSingle();
      var row = q.data;
      if (!row || row.status === 'running') {
        var pcs = row && row.pc_state;
        if (pcs === 'queued' || pcs === 'claimed') {
          if (!pcSeen) { pcSeen = true; tLimit = s + 25 * 60; }
          var m = $('stRunMsg'); if (m) m.textContent = pcs === 'queued' ? 'רץ על המחשב (מנוי): ממתין שהמחשב ייקח את המשימה...' : 'רץ על המחשב (מנוי): Claude כותב...';
          if (s >= 180 && s - lastAsk >= 30) { lastAsk = s; call({ action: 'pc_fallback', id: id }).catch(function () { /* next poll asks again */ }); }
        } else if (pcSeen) {
          // moved to the API: a fresh clock for it
          pcSeen = false; tLimit = s + 480;
          var m2 = $('stRunMsg'); if (m2) m2.textContent = 'המחשב לא זמין, ממשיך ב-API: Claude כותב...';
        }
        if (s > tLimit) { stopPoll(); busy(false); err('המשימה לא הסתיימה בזמן. נסה שוב, או בקש תוצר קצר יותר.'); }
        return;
      }
      row = (await D.sb.from('studio_jobs').select('*').eq('id', id).maybeSingle()).data || row;
      stopPoll(); busy(false); loadHist();
      if (row.status === 'done') {
        show(row);
        // numbers from the source that the deck left out: a short follow-up job adds them
        if (row.result && row.result.type === 'deck' && (row.result.missing || []).length && !row.result.fill_done) fillMissing(row);
      }
      else if (row.status === 'error') err('המשימה נכשלה: ' + (row.error || ''));
    }, 1000);
  }

  // ---------- result ----------
  var current = null;
  function money(v) { return '$' + Number(v || 0).toFixed(2); }
  function show(row, keepEdit) {
    remember(row.id);
    current = row;
    if (!keepEdit) state.editing = false;
    var res = row.result || {}, el = $('stResult'), ed = state.editing;
    var head = '<div class="st-res-head"><div><span class="st-kind">' + esc(KIND_LABEL[row.kind] || '') + '</span><h3>' + esc(res.title || row.title) + '</h3>' +
      (res.summary ? '<p>' + esc(res.summary) + '</p>' : '') +
      '<small>' + (row.duration_s ? Math.round(row.duration_s / 6) / 10 + ' דק\' · ' : '') + (res.ran_on === 'pc' ? 'רץ על המחשב (מנוי), בלי עלות API' : 'עלות ' + money(row.cost_usd) + ' (API)') + ' · ' + esc(row.model) + '</small></div></div>';
    var actions, body;
    if (res.type === 'deck') {
      var br = brandOf(res);
      actions = ed ? '' : '<button type="button" class="btn btn-gold" data-a="pptx">⬇ הורד PowerPoint</button>' +
        '<button type="button" class="btn btn-ghost" data-a="tpl">💾 שמור כתבנית</button>' +
        (br && (br.images || []).length ? '<button type="button" class="btn btn-ghost" data-a="photos">' + (res.photos === false ? '🖼 הוסף תמונות מהמותג' : '🖼 בלי תמונות') + '</button>' : '') +
        ((res.missing || []).length && !state.job ? '<button type="button" class="btn btn-ghost" data-a="fill">➕ השלם נתונים חסרים</button>' : '');
      body = '<div class="st-deck" id="stDeck" style="' + R.deckVars(br) + '">' + R.deckPreview(res, MARK, ed, br) + '</div>';
    } else {
      actions = ed ? '' : '<button type="button" class="btn btn-gold" data-a="pdf">⬇ PDF</button><button type="button" class="btn btn-ghost" data-a="word">⬇ Word</button><button type="button" class="btn btn-ghost" data-a="copy">העתק טקסט</button>';
      body = '<iframe class="st-doc" id="stDocFrame" title="תצוגה מקדימה"></iframe>';
    }
    actions = ed
      ? '<button type="button" class="btn btn-gold" data-a="save">✓ שמור שינויים</button><button type="button" class="btn btn-ghost" data-a="cancel">ביטול</button><span class="st-edit-hint">לוחצים על טקסט ומתקנים. מספרים בתמחור מתעדכנים בסכומים אחרי השמירה.</span>'
      : actions + '<button type="button" class="btn btn-ghost" data-a="edit">✎ עריכה</button>';
    actions += '<div class="st-tplsave st-hide" id="stTplSave"><input id="stTplName" placeholder="שם התבנית, למשל: פריפיט מכירות חודשי" aria-label="שם התבנית"><button type="button" class="btn btn-gold" data-a="tplok">שמור</button></div>';
    el.innerHTML = head + '<div class="st-actions">' + actions + '</div>' + body +
      '<form class="st-improve" id="stImprove"><textarea id="stImpText" rows="2" placeholder="רוצה לשנות משהו? למשל: להוסיף שקף על יעדים, לקצר את התנאים, לשנות את המחיר ל-1,200 ₪"></textarea>' +
      '<label class="st-imp-pics" title="תמונות שייכנסו לתוצר. כתוב לאן כל תמונה שייכת">📎 <span id="stImpPicsN">צרף תמונות</span><input type="file" id="stImpPics" accept="image/*" multiple></label>' +
      (res.type === 'deck' ? '<button type="button" class="st-imp-pics" id="stSitePicsBtn" title="תמונות מהמיתוג השמור של הלקוח או מהאתר שלו">🌐 <span id="stSitePicsN">תמונות מהאתר של הלקוח</span></button>' : '') +
      '<button type="submit" class="btn btn-ghost">המשך שיפור ✨</button></form>' +
      '<div class="st-pick st-hide" id="stSitePick"></div>';
    sitePics = { list: [], sel: [], url: '' };
    el.classList.remove('st-hide');
    if (res.type !== 'deck') {
      var fr = $('stDocFrame');
      fr.srcdoc = R.docHtml(res, BANNER, false, ed);
      fr.onload = function () { try { fr.style.height = (fr.contentDocument.documentElement.scrollHeight + 10) + 'px'; } catch (x) { /* same origin, so this works */ } };
    }
    $('stImprove').classList.toggle('st-hide', ed);
    if (!keepEdit) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    if (!ed) prebuild(res);
  }
  // the files are built in the background as soon as a result is shown, so
  // the download button saves them at once
  function prebuild(res) {
    (res.type === 'deck' ? ['pptx'] : ['word', 'pdf']).reduce(function (p, a) {
      return p.then(function () {
        if (built[a] && built[a].res === res) return null;
        return buildFile(a, res).then(function (blob) { if (current && current.result === res) built[a] = { res: res, blob: blob }; });
      }).catch(function () { /* the click builds it again and shows the error */ });
    }, Promise.resolve());
  }

  function fileName(res, ext) { return String(res.title || 'סטודיו AL').replace(/[\\/:*?"<>|]+/g, ' ').trim().slice(0, 80) + '.' + ext; }
  function download(blob, name) {
    var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }
  var built = {};
  // the saved client brand of a deck (or null for A.L Systems)
  function brandOf(res) {
    var c = res && res.brand_id ? state.clients.filter(function (x) { return x.id === Number(res.brand_id); })[0] : null;
    return c && c.brand && c.brand.color ? Object.assign({ name: c.name, logo_on_dark: !!c.logoLight }, c.brand) : null;
  }
  async function buildFile(a, res) {
    if (a === 'pptx') {
      await loadScript(PPTX_LIB);
      var br = brandOf(res);
      if (br) br = Object.assign({}, br, { images: await cleanPhotos(br.images) });
      return R.buildDeck(window.PptxGenJS, res, { mark: await markData(), brand: br, design: state.design }).write({ outputType: 'blob' });
    }
    if (a === 'word') {
      await loadScript(DOCX_LIB);
      var mark = await (await fetch(MARK)).arrayBuffer();
      return window.docx.Packer.toBlob(R.buildDocx(window.docx, res, mark));
    }
    return makePdf(res);
  }
  async function markData() {
    var b = await (await fetch(MARK)).blob();
    return new Promise(function (ok) { var r = new FileReader(); r.onload = function () { ok(r.result); }; r.readAsDataURL(b); });
  }

  $('stResult').addEventListener('click', async function (e) {
    var b = e.target.closest('button[data-a]'); if (!b || !current) return;
    var res = current.result, a = b.dataset.a;
    try {
      if (a === 'pptx' || a === 'word' || a === 'pdf') {
        // Chrome blocks a download that starts long after the click (and a
        // second one in a row), so the file is built first and the click
        // that follows downloads it straight away.
        var ext = { pptx: 'pptx', word: 'docx', pdf: 'pdf' }[a];
        var label = { pptx: '⬇ הורד PowerPoint', word: '⬇ Word', pdf: '⬇ PDF' }[a];
        var ready = built[a] && built[a].res === res && built[a].blob;
        if (ready) { download(ready, fileName(res, ext)); b.textContent = label; return; }
        b.disabled = true; b.textContent = 'מכין את הקובץ...';
        var blob = await buildFile(a, res);
        built[a] = { res: res, blob: blob };
        b.disabled = false; b.textContent = '✓ מוכן, לחץ להורדה';
        b.classList.add('st-ready');
      } else if (a === 'photos') {
        var withPhotos = Object.assign({}, res, { photos: res.photos === false });
        var qp = await D.sb.from('studio_jobs').update({ result: withPhotos }).eq('id', current.id);
        if (qp.error) throw new Error('השמירה נכשלה: ' + qp.error.message);
        current.result = withPhotos; built = {}; show(current, true);
      } else if (a === 'fill') {
        fillMissing(current);
      } else if (a === 'edit') {
        state.editing = true; show(current, true);
      } else if (a === 'cancel') {
        state.editing = false; show(current, true);
      } else if (a === 'save') {
        var root = res.type === 'deck' ? $('stDeck') : $('stDocFrame').contentDocument;
        var edited = R.readEdits(root, JSON.parse(JSON.stringify(res)));
        var q = await D.sb.from('studio_jobs').update({ result: edited }).eq('id', current.id);
        if (q.error) throw new Error('השמירה נכשלה: ' + q.error.message);
        current.result = edited; state.editing = false; show(current, true);
      } else if (a === 'tpl') {
        $('stTplSave').classList.toggle('st-hide'); $('stTplName').focus();
      } else if (a === 'tplok') {
        var name = $('stTplName').value.trim();
        if (!name) return err('תן לתבנית שם');
        var structure = JSON.parse(JSON.stringify(res)); delete structure.summary;
        var q2 = await D.sb.from('studio_templates').insert({ name: name, prompt: current.prompt || '', structure: structure, last_result: structure }).select('id').single();
        if (q2.error) throw new Error(q2.error.message);
        $('stTplSave').classList.add('st-hide');
        err(''); b.textContent = 'נשמר ✓';
        await loadLists();
      } else if (a === 'copy') {
        await navigator.clipboard.writeText(R.docText(res));
        b.textContent = 'הועתק ✓'; setTimeout(function () { b.textContent = 'העתק טקסט'; }, 1500);
      }
    } catch (x) { err(x.message); b.disabled = false; }
  });

  // A real PDF file: the document page rendered in a hidden frame and saved
  // with html2pdf (text as an image, exactly like the preview).
  function makePdf(res) {
    return new Promise(function (ok, bad) {
      var fr = document.createElement('iframe');
      fr.style.cssText = 'position:fixed;left:-10000px;top:0;width:820px;height:1200px;border:0';
      document.body.appendChild(fr);
      var done = function (f, v) { setTimeout(function () { fr.remove(); }, 500); f(v); };
      fr.onload = function () {
        var w = fr.contentWindow, d = fr.contentDocument;
        var sc = d.createElement('script'); sc.src = PDF_LIB;
        sc.onerror = function () { done(bad, new Error('טעינת ספריית PDF נכשלה')); };
        sc.onload = function () {
          (d.fonts ? d.fonts.ready : Promise.resolve()).then(function () {
            var sheet = d.querySelector('.sheet');
            // html2canvas measures Hebrew words itself and loses the spaces
            // between bold words and flips end punctuation; one element per word
            // and per punctuation mark keeps the browser's own layout
            var walker = d.createTreeWalker(sheet, NodeFilter.SHOW_TEXT), nodes = [];
            while (walker.nextNode()) if (walker.currentNode.nodeValue.trim()) nodes.push(walker.currentNode);
            nodes.forEach(function (t) {
              var frag = d.createDocumentFragment();
              t.nodeValue.split(/(\s+|[.,:;!?()\-])/).forEach(function (part) {
                if (!part) return;
                if (/^\s+$/.test(part)) frag.appendChild(d.createTextNode(part));
                else { var sp = d.createElement('x-w'); sp.textContent = part; frag.appendChild(sp); }
              });
              t.parentNode.replaceChild(frag, t);
            });
            sheet.style.boxShadow = 'none'; sheet.style.border = 'none'; sheet.style.margin = '0';
            // options are built in the frame's own realm: html2pdf checks "instanceof Array"
            return w.html2pdf().set(w.JSON.parse(JSON.stringify({
              margin: [8, 6, 10, 6], image: { type: 'jpeg', quality: 0.95 },
              html2canvas: { scale: 2, useCORS: true, backgroundColor: '#ffffff' },
              jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' },
              pagebreak: { mode: ['css', 'legacy'], avoid: ['.section', 'tr', '.terms-box', '.callout'] }
            }))).from(sheet).outputPdf('blob');
          }).then(function (blob) { done(ok, blob); }, function (x) { done(bad, x); });
        };
        d.head.appendChild(sc);
      };
      fr.srcdoc = R.docHtml(res, BANNER).replace('body{margin:0;background:#eef1f4', 'body{margin:0;background:#fff');
    });
  }

  // ---------- pictures from the client's site, for an improvement ----------
  var sitePics = { list: [], sel: [], url: '' };
  function addSitePics(urls) { (urls || []).forEach(function (u) { if (u && sitePics.list.indexOf(u) < 0) sitePics.list.push(u); }); }
  function paintSitePics() {
    var el = $('stSitePick'); if (!el) return;
    el.innerHTML = '<p>בחר תמונות למצגת (עד 8), וכתוב בשיפור לאן כל אחת שייכת</p>' +
      '<div class="st-site-url"><input id="stSiteUrl" placeholder="כתובת האתר של הלקוח" value="' + esc(sitePics.url) + '" aria-label="כתובת האתר של הלקוח"><button type="button" class="st-mini" id="stSiteLoad">🔍 טען תמונות מהאתר</button></div>' +
      (sitePics.list.length ? '<div class="st-pick-row">' + sitePics.list.map(function (u, i) {
        var at = sitePics.sel.indexOf(i);
        return '<span class="st-site-pic' + (at >= 0 ? ' on' : '') + '" data-sp="' + i + '"><img src="' + esc(u) + '" alt="">' + (at >= 0 ? '<b>' + (at + 1) + '</b>' : '') + '</span>';
      }).join('') + '</div>' : '<p class="st-site-empty">אין עדיין תמונות. לחץ "טען תמונות מהאתר".</p>');
    $('stSitePicsN').textContent = sitePics.sel.length ? sitePics.sel.length + ' תמונות מהאתר' : 'תמונות מהאתר של הלקוח';
  }
  async function loadSitePics() {
    var url = ($('stSiteUrl') || {}).value; url = (url || '').trim();
    if (!url) return err('כתוב את כתובת האתר של הלקוח');
    var b = $('stSiteLoad'); b.disabled = true; b.textContent = 'סורק את האתר...'; err('');
    try {
      var f = await call({ action: 'site_brand', url: url });
      sitePics.url = f.site || url;
      var before = sitePics.list.length;
      addSitePics(await cleanPhotos(f.photos || []));
      addSitePics(f.logos || []); // logos are kept: a dark logo on a transparent background reads as one flat colour
      if (sitePics.list.length === before) err('לא מצאתי באתר תמונות חדשות.');
    } catch (x) { err(x.message); }
    paintSitePics();
  }
  // a picture (data URL) as an attached file: a copy for Claude and one to show in the slides
  function picFile(dataUrl, name) {
    return new Promise(function (ok) {
      var img = new Image();
      img.onload = function () {
        var w = img.naturalWidth || 600, h = img.naturalHeight || 400, sc = Math.min(1, 1400 / Math.max(w, h));
        var c = document.createElement('canvas'); c.width = Math.round(w * sc); c.height = Math.round(h * sc);
        var g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
        var src = c.toDataURL('image/jpeg', 0.85);
        ok({ name: name, type: 'image/jpeg', data: src.split(',')[1], show: { src: src, w: c.width, h: c.height } });
      };
      img.onerror = function () { ok(null); };
      img.src = dataUrl;
    });
  }
  $('stResult').addEventListener('click', async function (e) {
    var t = e.target.closest ? e.target.closest('#stSitePicsBtn, #stSiteLoad, [data-sp]') : null;
    if (!t) return;
    if (t.id === 'stSitePicsBtn') {
      var el = $('stSitePick'), open = el.classList.contains('st-hide');
      if (open && !sitePics.list.length) {
        var br = brandOf(current && current.result);
        if (br) { addSitePics(await cleanPhotos(br.images || [])); addSitePics([br.logo, br.logo_dark].filter(Boolean)); sitePics.url = br.site || ''; }
      }
      el.classList.toggle('st-hide', !open);
      if (open) paintSitePics();
    } else if (t.id === 'stSiteLoad') loadSitePics();
    else {
      var i = Number(t.dataset.sp), at = sitePics.sel.indexOf(i);
      if (at >= 0) sitePics.sel.splice(at, 1); else if (sitePics.sel.length < 8) sitePics.sel.push(i); else err('עד 8 תמונות בכל שיפור');
      paintSitePics();
    }
  });
  $('stResult').addEventListener('change', function (e) {
    if (e.target.id !== 'stImpPics') return;
    var n = e.target.files.length;
    $('stImpPicsN').textContent = n ? n + ' תמונות' : 'צרף תמונות';
  });
  $('stResult').addEventListener('submit', async function (e) {
    if (e.target.id !== 'stImprove') return;
    e.preventDefault(); err('');
    var text = $('stImpText').value.trim(), pics = Array.prototype.slice.call(($('stImpPics') || {}).files || [], 0, 8);
    var site = sitePics.sel.map(function (i) { return sitePics.list[i]; }).slice(0, 8 - pics.length);
    if (!text && !pics.length && !site.length) return;
    if (!text) text = 'הוסף את התמונות המצורפות במקומות המתאימים';
    busy(true, pics.length || site.length ? 'מכין את התמונות...' : 'משפר...');
    try {
      var files = [];
      for (var i = 0; i < pics.length; i++) files.push({ name: pics[i].name, type: 'image/jpeg', data: await shrinkImage(pics[i]), show: await showImage(pics[i]) });
      for (var k = 0; k < site.length; k++) { var pf = await picFile(site[k], 'תמונה מהאתר של הלקוח ' + (k + 1) + (sitePics.url ? ' (' + sitePics.url + ')' : '')); if (pf) files.push(pf); }
      var j = await call({ action: 'start', parent_id: current.id, prompt: text, model: state.model, web: false, files: files }); watch(j.id);
    }
    catch (x) { busy(false); err(x.message); }
  });

  // ---------- history ----------
  var ST = { running: 'בעבודה', done: 'הושלם', error: 'נכשל', cancelled: 'בוטל' };
  async function loadHist() {
    var q = await D.sb.from('studio_jobs').select('id,created_at,kind,title,status,cost_usd,model,parent_id,quote_no').order('created_at', { ascending: false }).limit(40);
    if (q.error) { $('stHist').innerHTML = '<p class="dash-error">' + esc(q.error.message) + '</p>'; return; }
    state.jobs = q.data || [];
    var spent = state.jobs.filter(function (j) { return Date.now() - new Date(j.created_at) < 864e5; }).reduce(function (n, j) { return n + Number(j.cost_usd || 0); }, 0);
    $('stHist').innerHTML = (state.jobs.length ? '<p class="st-spent">ב-24 השעות האחרונות: ' + money(spent) + '</p>' : '<p class="dash-empty">עוד אין משימות.</p>') +
      state.jobs.map(function (j) {
        var when = new Date(j.created_at).toLocaleString('he-IL', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' });
        return '<div class="st-h st-' + j.status + '" data-id="' + j.id + '"><b>' + (j.parent_id ? '↻ ' : '') + esc(j.title) + '</b>' +
          '<small>' + (j.quote_no ? 'הצעה ' + esc(j.quote_no) : esc(KIND_LABEL[j.kind] || '')) + ' · ' + when + '</small>' +
          '<span class="st-badge">' + ST[j.status] + '</span>' +
          (j.status !== 'running' ? '<button type="button" class="st-del" data-del="' + j.id + '" aria-label="מחק">🗑</button>' : '') + '</div>';
      }).join('');
  }
  $('stHistRefresh').addEventListener('click', loadHist);
  $('stHist').addEventListener('click', async function (e) {
    var del = e.target.closest('[data-del]');
    if (del) {
      e.stopPropagation();
      var q = await D.sb.from('studio_jobs').delete().eq('id', Number(del.dataset.del));
      if (q.error) err(q.error.message); else loadHist();
      return;
    }
    var h = e.target.closest('.st-h'); if (!h) return;
    var id = Number(h.dataset.id);
    var row = (await D.sb.from('studio_jobs').select('*').eq('id', id).maybeSingle()).data;
    if (!row) return;
    if (row.status === 'done') show(row);
    else if (row.status === 'running') watch(id);
    else err(row.status === 'error' ? 'המשימה נכשלה: ' + (row.error || '') : 'המשימה בוטלה');
  });

  // ---------- resume after the page was closed ----------
  // the job runs on the server; on reopen go back to the running job, else to the last one opened
  function remember(id) { try { localStorage.setItem('al_studio_last', String(id)); } catch (x) { /* private mode */ } }
  var resumed = false;
  async function resume() {
    if (resumed || state.job || current) return;
    resumed = true;
    var run = state.jobs.filter(function (j) { return j.status === 'running' && Date.now() - new Date(j.created_at) < 15 * 60e3; })[0];
    if (run) { watch(run.id); return; }
    var last = 0;
    try { last = Number(localStorage.getItem('al_studio_last') || 0); } catch (x) { /* private mode */ }
    if (!last) return;
    var row = (await D.sb.from('studio_jobs').select('*').eq('id', last).maybeSingle()).data;
    if (row && row.status === 'done' && !state.job && !current) show(row);
  }

  paint();
  function loadAll() { return Promise.all([loadHist(), loadLists()]).then(resume); }
  window.ALStudio = { load: loadAll };
  D.sb.auth.getSession().then(function (r) { if (r.data && r.data.session) loadAll(); });
})();
