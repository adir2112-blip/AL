export default {
  slug: "split-pdf",
  appName: "פיצול PDF",
  title: "פיצול PDF חינם - חיתוך PDF, הוצאה ומחיקה של עמודים | A.L Systems",
  desc: "פיצול PDF חינמי בלי הרשמה: בוחרים עמודים ומורידים אותם כקובץ חדש, מוחקים עמודים מיותרים או מפצלים כל עמוד לקובץ נפרד. הקובץ לא עולה לשום שרת.",
  eyebrow: "כלי חינמי · PDF",
  h1: "פיצול PDF והוצאת עמודים",
  intro: "פותחים קובץ PDF ורואים את כל העמודים. מסמנים את העמודים שצריך ומורידים אותם כקובץ חדש, מוחקים עמודים מיותרים, או מפצלים את כל הקובץ כך שכל עמוד יהיה קובץ נפרד. הכל נעשה בדפדפן שלכם.",
  scripts: ["pdf-kit.js?v=1"],
  style: `
.sp-grid{ display:grid; grid-template-columns:repeat(auto-fill,minmax(120px,1fr)); gap:14px; margin-top:16px; }
.sp-pg{ position:relative; border:2px solid var(--line); border-radius:10px; background:#fff; padding:6px 6px 4px; cursor:pointer; text-align:center; transition:border-color .12s, box-shadow .12s; font:inherit; color:var(--ink-soft); }
.sp-pg img{ width:100%; display:block; border-radius:4px; background:#f4f1ea; min-height:120px; object-fit:contain; }
.sp-pg span{ display:block; font-size:.8rem; margin-top:4px; }
.sp-pg.on{ border-color:var(--gold); box-shadow:0 0 0 3px rgba(198,154,78,.25); color:var(--ink); }
.sp-pg.on::after{ content:"✓"; position:absolute; top:-8px; left:-8px; width:24px; height:24px; border-radius:50%; background:var(--gold-deep); color:#fff; font-size:.8rem; line-height:24px; }
.sp-tools{ display:flex; flex-wrap:wrap; gap:8px 12px; align-items:center; margin-top:16px; padding:12px 14px; background:#faf7f1; border-radius:14px; position:sticky; top:78px; z-index:3; }
.sp-tools .sp{ flex:1; }
.sp-tools input{ width:170px !important; padding:7px 9px !important; font-size:.9rem !important; }
.sp-name{ font-weight:700; color:var(--ink); max-width:260px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
@media (max-width:560px){ .sp-grid{ grid-template-columns:repeat(3,1fr); gap:10px; } .sp-tools{ position:static; } }`,
  tool: `
      <div class="tl-panel reveal">
        <label class="pk-drop" id="sDrop">
          <input type="file" accept="application/pdf,.pdf" hidden>
          <b>בחירת קובץ PDF לפיצול</b>
          <span>או גוררים את הקובץ לכאן. הקובץ נשאר במכשיר ולא נשלח לשום מקום.</span>
          <span class="btn btn-gold">בחירת קובץ</span>
        </label>
        <div class="pk-hide" id="sWork">
          <div class="sp-tools">
            <span class="sp-name" id="sName"></span>
            <label class="tl-lbl" style="display:flex;gap:6px;align-items:center">בחירה לפי מספרים: <input type="text" id="sRange" placeholder="למשל 1-3, 7" dir="ltr"></label>
            <button type="button" class="tl-small-btn" id="sAll">בחירת הכל</button>
            <button type="button" class="tl-small-btn" id="sNone">ניקוי בחירה</button>
            <span class="sp"></span>
            <button type="button" class="tl-small-btn" id="sOther">קובץ אחר</button>
          </div>
          <div class="pk-bar">
            <span class="pk-sum" id="sSum"></span>
            <span class="sp"></span>
            <button type="button" class="btn btn-gold" id="sExtract">הורדת העמודים שנבחרו</button>
            <button type="button" class="btn btn-ghost" id="sDelete">מחיקת העמודים שנבחרו</button>
            <button type="button" class="btn btn-ghost" id="sEach">כל עמוד כקובץ נפרד (ZIP)</button>
          </div>
          <p class="pk-msg" id="sMsg" role="status"></p>
          <div class="sp-grid" id="sGrid"></div>
        </div>
        <p class="pk-msg" id="sMsg0" role="status"></p>
      </div>`,
  script: `
(function(){
  function $(id){ return document.getElementById(id); }
  var st = { bytes: null, n: 0, name: '', sel: new Set(), last: null };
  function msg(t, cls, id){ var m = $(id || (st.bytes ? 'sMsg' : 'sMsg0')); m.textContent = t || ''; m.className = 'pk-msg' + (cls ? ' ' + cls : ''); }
  function paint(){
    $('sGrid').querySelectorAll('.sp-pg').forEach(function(b){ b.classList.toggle('on', st.sel.has(+b.dataset.i)); b.setAttribute('aria-pressed', st.sel.has(+b.dataset.i)); });
    var k = st.sel.size;
    $('sSum').textContent = k ? 'נבחרו ' + k + ' מתוך ' + st.n + ' עמודים' : 'לחצו על עמודים כדי לבחור אותם (' + st.n + ' עמודים בקובץ)';
    $('sExtract').disabled = !k; $('sDelete').disabled = !k || k === st.n;
  }
  async function open(files){
    var f = files[0]; if (!f) return;
    if (!alPdf.isPdf(f)) { msg('אפשר לפתוח כאן רק קובץ PDF.', 'err', 'sMsg0'); return; }
    msg('פותח את הקובץ...', '', 'sMsg0');
    try {
      var buf = await f.arrayBuffer();
      var lib = await alPdf.pdfLib();
      var d = await lib.PDFDocument.load(buf.slice(0), { ignoreEncryption: true });
      st.bytes = buf; st.n = d.getPageCount(); st.name = alPdf.baseName(f.name); st.sel = new Set(); st.last = null;
      $('sName').textContent = f.name; $('sRange').value = '';
      $('sDrop').classList.add('pk-hide'); $('sWork').classList.remove('pk-hide'); msg('', '', 'sMsg0'); msg('');
      var html = '';
      for (var i = 0; i < st.n; i++) html += '<button type="button" class="sp-pg" data-i="' + i + '" aria-pressed="false"><img alt="עמוד ' + (i + 1) + '"><span>עמוד ' + (i + 1) + '</span></button>';
      $('sGrid').innerHTML = html; paint(); alToolUsed('open');
      thumbs(buf);
    } catch (e) { console.error(e); msg('לא הצלחתי לפתוח את הקובץ. ייתכן שהוא מוגן בסיסמה או פגום.', 'err', 'sMsg0'); }
  }
  async function thumbs(buf){
    try {
      var js = await alPdf.pdfJs(), doc = await js.getDocument({ data: buf.slice(0), isEvalSupported: false }).promise, imgs = $('sGrid').querySelectorAll('img');
      for (var i = 1; i <= doc.numPages; i++) {
        if (st.bytes !== buf) return; // another file was opened
        var p = await doc.getPage(i), v1 = p.getViewport({ scale: 1 }), vp = p.getViewport({ scale: 240 / v1.width });
        var c = document.createElement('canvas'); c.width = vp.width; c.height = vp.height;
        await p.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
        if (imgs[i - 1]) imgs[i - 1].src = c.toDataURL('image/jpeg', 0.7);
      }
    } catch (e) { console.warn('thumbs', e); }
  }
  alPdf.dropZone($('sDrop'), open);
  $('sGrid').addEventListener('click', function(e){
    var b = e.target.closest('.sp-pg'); if (!b) return;
    var i = +b.dataset.i;
    if (e.shiftKey && st.last != null) { var a = Math.min(st.last, i), z = Math.max(st.last, i); for (var k = a; k <= z; k++) st.sel.add(k); }
    else if (st.sel.has(i)) st.sel.delete(i); else st.sel.add(i);
    st.last = i; $('sRange').value = ''; paint();
  });
  $('sRange').addEventListener('input', function(){
    var r = this.value.trim() ? alPdf.parseRanges(this.value, st.n) : [];
    if (!r) { msg('לא הבנתי את המספרים. דוגמה: 1-3, 7', 'err'); return; }
    msg(''); st.sel = new Set(r); paint();
  });
  $('sAll').addEventListener('click', function(){ for (var i = 0; i < st.n; i++) st.sel.add(i); paint(); });
  $('sNone').addEventListener('click', function(){ st.sel.clear(); $('sRange').value = ''; paint(); });
  $('sOther').addEventListener('click', function(){ st.bytes = null; $('sGrid').innerHTML = ''; $('sWork').classList.add('pk-hide'); $('sDrop').classList.remove('pk-hide'); });
  async function build(indices){
    var lib = await alPdf.pdfLib(), src = await lib.PDFDocument.load(st.bytes.slice(0), { ignoreEncryption: true }), out = await lib.PDFDocument.create();
    (await out.copyPages(src, indices)).forEach(function(p){ out.addPage(p); });
    return out.save();
  }
  function label(idx){ var s = [], a = idx[0], b = a; for (var i = 1; i <= idx.length; i++) { if (idx[i] === b + 1) { b = idx[i]; continue; } s.push(a === b ? (a + 1) : (a + 1) + '-' + (b + 1)); a = b = idx[i]; } return s.join(','); }
  async function run(btn, fn){
    var t = btn.textContent; btn.disabled = true; btn.textContent = 'מכין...'; msg('');
    try { await fn(); } catch (e) { console.error(e); msg('הפעולה נכשלה. אם הקובץ מוגן בסיסמה, צריך קודם להסיר ממנו את ההגנה.', 'err'); }
    btn.textContent = t; paint(); btn.disabled = false; paint();
  }
  $('sExtract').addEventListener('click', function(){ var b = this; run(b, async function(){
    var idx = Array.from(st.sel).sort(function(a, b){ return a - b; });
    var bytes = await build(idx); alPdf.download(bytes, st.name + ' - עמודים ' + label(idx) + '.pdf');
    msg('ירד קובץ עם ' + idx.length + ' עמודים.', 'ok'); alToolEvent('tool_download', { format: 'pdf', action: 'extract', pages: idx.length });
  }); });
  $('sDelete').addEventListener('click', function(){ var b = this; run(b, async function(){
    var keep = []; for (var i = 0; i < st.n; i++) if (!st.sel.has(i)) keep.push(i);
    var bytes = await build(keep); alPdf.download(bytes, st.name + ' - אחרי מחיקה.pdf');
    msg('ירד קובץ בלי ' + st.sel.size + ' העמודים שנבחרו (' + keep.length + ' עמודים נשארו).', 'ok'); alToolEvent('tool_download', { format: 'pdf', action: 'delete', pages: keep.length });
  }); });
  $('sEach').addEventListener('click', function(){ var b = this; run(b, async function(){
    var JSZip = await alPdf.zip(), z = new JSZip(), pad = String(st.n).length;
    for (var i = 0; i < st.n; i++) { b.textContent = 'עמוד ' + (i + 1) + ' מתוך ' + st.n + '...'; z.file(st.name + ' - עמוד ' + String(i + 1).padStart(pad, '0') + '.pdf', await build([i])); }
    var blob = await z.generateAsync({ type: 'uint8array' });
    alPdf.download(blob, st.name + ' - עמודים נפרדים.zip', 'application/zip');
    msg('ירד קובץ ZIP עם ' + st.n + ' קבצים, קובץ לכל עמוד.', 'ok'); alToolEvent('tool_download', { format: 'zip', action: 'each', pages: st.n });
  }); });
})();`,
  cta: {
    eyebrow: "לעסקים עם הרבה ניירת",
    title: "מפצלים ומסדרים מסמכים ידנית כל שבוע?",
    text: "כשכל שבוע מגיעים סריקות, חוזים וטפסים שצריך לפרק ולתייק, אפשר לחסוך את העבודה הזו. אנחנו בונים לעסקים מערכות שבהן כל מסמך נשמר במקום הנכון, ליד הלקוח או הפנייה, בלי לחפש בתיקיות.",
    links: [
      { href: "../blog/document-management-alerts.html", label: "מערכת ניהול מסמכים לעסק" },
      { href: "merge-pdf.html", label: "איחוד קבצי PDF" },
    ],
    wa: "היי, השתמשתי בכלי פיצול ה-PDF באתר ואשמח לשמוע על מערכת לניהול מסמכים",
  },
  waFloat: "היי, הגעתי מכלי ה-PDF באתר ואשמח לשמוע על מערכת לניהול מסמכים",
  article: `
        <h2>איך מפצלים קובץ PDF?</h2>
        <ol>
          <li>בוחרים את קובץ ה-PDF. כל העמודים שלו יופיעו כתמונות קטנות.</li>
          <li>לוחצים על העמודים שרוצים. במחשב אפשר להחזיק Shift כדי לבחור רצף עמודים, ואפשר גם לכתוב מספרים, למשל <bdi dir="ltr">1-3, 7</bdi>.</li>
          <li>בוחרים מה לעשות:
            <ul>
              <li><strong>הורדת העמודים שנבחרו</strong> יוצרת קובץ חדש רק עם העמודים האלה.</li>
              <li><strong>מחיקת העמודים שנבחרו</strong> יוצרת עותק של הקובץ בלעדיהם. הקובץ המקורי לא משתנה.</li>
              <li><strong>כל עמוד כקובץ נפרד</strong> מוריד קובץ ZIP שבו כל עמוד הוא PDF נפרד.</li>
            </ul>
          </li>
        </ol>

        <h2>מתי צריך לפצל PDF?</h2>
        <ul>
          <li><strong>סריקה של כמה מסמכים יחד:</strong> סרקתם ערימת דפים לקובץ אחד, ועכשיו צריך לשלוח כל מסמך למקום אחר.</li>
          <li><strong>שליחת חלק מחוזה או מדוח:</strong> רק העמודים הרלוונטיים, בלי לחשוף את כל השאר.</li>
          <li><strong>קובץ גדול מדי למייל או לטופס:</strong> מורידים עמודים מיותרים כמו שערים, עמודים ריקים או נספחים.</li>
          <li><strong>תלושי שכר או חשבוניות בקובץ אחד:</strong> מפצלים לקובץ לכל חודש או לכל לקוח.</li>
        </ul>

        <h2>הקובץ לא יוצא מהמכשיר</h2>
        <p>הפיצול נעשה בדפדפן שלכם. הקובץ לא נשלח לשרת, ולכן אפשר לפצל גם מסמכים רגישים כמו חוזים, תלושים ומסמכים רפואיים. הקובץ המקורי לא משתנה. כל פעולה יוצרת קובץ חדש שיורד למכשיר.</p>`,
  faqTitle: "שאלות על פיצול PDF",
  faq: [
    ["איך מוציאים עמודים מקובץ PDF?", "פותחים את הקובץ, לוחצים על העמודים הרצויים ובוחרים \"הורדת העמודים שנבחרו\". מקבלים קובץ חדש רק עם העמודים האלה."],
    ["איך מוחקים עמוד מ-PDF?", "מסמנים את העמודים שרוצים למחוק ולוחצים \"מחיקת העמודים שנבחרו\". יורד עותק של הקובץ בלי העמודים האלה, והמקור לא משתנה."],
    ["אפשר לפצל כל עמוד לקובץ נפרד?", "כן. הכפתור \"כל עמוד כקובץ נפרד\" מוריד קובץ ZIP שבו כל עמוד הוא קובץ PDF משלו."],
    ["הקובץ שלי עולה לשרת?", "לא. הפיצול נעשה בדפדפן שלכם, והקובץ לא נשלח לשום מקום."],
    ["למה הקובץ לא נפתח?", "בדרך כלל כי הוא מוגן בסיסמה או פגום. פותחים אותו בתוכנה רגילה, שומרים עותק בלי סיסמה ומנסים שוב."],
  ],
};
