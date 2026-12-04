export default {
  slug: "merge-pdf",
  appName: "איחוד קבצי PDF",
  title: "איחוד קבצי PDF חינם - מיזוג PDF לקובץ אחד | A.L Systems",
  desc: "איחוד קבצי PDF חינמי ובלי הרשמה: מוסיפים כמה קבצי PDF ותמונות, מסדרים את הסדר, בוחרים עמודים ומורידים קובץ PDF אחד. הקבצים לא עולים לשום שרת.",
  eyebrow: "כלי חינמי · PDF",
  h1: "איחוד קבצי PDF לקובץ אחד",
  intro: "מוסיפים כמה קבצי PDF (וגם תמונות, אם צריך), מסדרים אותם בסדר הנכון, ואם רוצים בוחרים רק חלק מהעמודים. בלחיצה אחת מקבלים קובץ PDF אחד מאוחד. האיחוד נעשה במחשב או בטלפון שלכם, והקבצים לא נשלחים לשום מקום.",
  scripts: ["pdf-kit.js?v=1"],
  tool: `
      <div class="tl-panel reveal">
        <label class="pk-drop" id="mDrop">
          <input type="file" accept="application/pdf,.pdf,image/*" multiple hidden>
          <b>בחירת קבצי PDF לאיחוד</b>
          <span>או גוררים את הקבצים לכאן. אפשר לבחור כמה קבצים יחד, וגם להוסיף תמונות.</span>
          <span class="btn btn-gold">בחירת קבצים</span>
        </label>
        <ul class="pk-list" id="mList" aria-label="הקבצים לאיחוד, לפי הסדר"></ul>
        <div class="pk-bar pk-hide" id="mBar">
          <label class="tl-small-btn" style="cursor:pointer">+ הוספת קבצים<input type="file" id="mMore" accept="application/pdf,.pdf,image/*" multiple hidden></label>
          <button type="button" class="tl-small-btn" id="mClear">ניקוי הכל</button>
          <span class="pk-sum" id="mSum"></span>
          <span class="sp"></span>
          <label class="tl-field" style="margin:0;max-width:230px"><span>שם הקובץ</span><input type="text" id="mName" value="מסמך מאוחד" maxlength="80"></label>
          <button type="button" class="btn btn-gold" id="mGo">איחוד והורדה</button>
        </div>
        <p class="pk-msg" id="mMsg" role="status"></p>
        <p class="tl-disclaimer">הסדר ברשימה הוא הסדר בקובץ המאוחד. אפשר להזיז קבצים עם החצים. בשדה "עמודים" אפשר לכתוב למשל 1-3, 5 כדי לקחת רק חלק מהקובץ.</p>
      </div>`,
  script: `
(function(){
  function $(id){ return document.getElementById(id); }
  function msg(t, cls){ var m = $('mMsg'); m.textContent = t || ''; m.className = 'pk-msg' + (cls ? ' ' + cls : ''); }
  var list = alPdf.fileList({
    listEl: $('mList'), accept: 'both', ranges: true,
    onError: function(t){ msg(t, 'err'); },
    onChange: function(items){
      $('mBar').classList.toggle('pk-hide', !items.length);
      var pages = 0, bad = false;
      items.forEach(function(it){ var r = it.kind === 'pdf' ? alPdf.parseRanges(it.range, it.pages) : [0]; if (!r) bad = true; else pages += r.length; });
      $('mSum').textContent = items.length + ' קבצים · ' + pages + ' עמודים בקובץ המאוחד';
      $('mGo').disabled = bad || items.length < 1;
      $('mDrop').querySelector('b').textContent = items.length ? 'רוצים להוסיף עוד קבצים?' : 'בחירת קבצי PDF לאיחוד';
    }
  });
  function add(files){ msg('טוען ' + files.length + (files.length === 1 ? ' קובץ...' : ' קבצים...')); list.add(files).then(function(){ if (!$('mMsg').classList.contains('err')) msg(''); alToolUsed('add'); }); }
  alPdf.dropZone($('mDrop'), add);
  $('mMore').addEventListener('change', function(){ if (this.files.length) add([].slice.call(this.files)); this.value = ''; });
  $('mClear').addEventListener('click', function(){ list.clear(); msg(''); });
  $('mGo').addEventListener('click', async function(){
    var items = list.items(); if (!items.length) return;
    var btn = this; btn.disabled = true; btn.textContent = 'מאחד...'; msg('');
    try {
      var lib = await alPdf.pdfLib(), out = await lib.PDFDocument.create(), pages = 0;
      for (var i = 0; i < items.length; i++) {
        var it = items[i];
        if (it.kind === 'image') { await alPdf.addImagePage(out, it.img, 'a4'); pages++; continue; }
        var src = await lib.PDFDocument.load(it.bytes.slice(0), { ignoreEncryption: true });
        var idx = alPdf.parseRanges(it.range, it.pages);
        var copied = await out.copyPages(src, idx);
        copied.forEach(function(p){ out.addPage(p); }); pages += copied.length;
      }
      var bytes = await out.save();
      var name = ($('mName').value.trim() || 'מסמך מאוחד').replace(/[\\\\/:*?"<>|]+/g, '-');
      alPdf.download(bytes, name + '.pdf');
      msg('הקובץ המאוחד ירד: ' + pages + ' עמודים, ' + alPdf.kb(bytes.length) + '.', 'ok');
      alToolEvent('tool_download', { format: 'pdf', files: items.length, pages: pages });
    } catch (e) {
      console.error(e); msg('האיחוד נכשל. אם אחד הקבצים מוגן בסיסמה, צריך קודם להסיר ממנו את ההגנה.', 'err');
    }
    btn.disabled = false; btn.textContent = 'איחוד והורדה';
  });
})();`,
  cta: {
    eyebrow: "כשהמסמכים כבר לא נגמרים",
    title: "מאחדים ומחפשים מסמכים של לקוחות כל יום?",
    text: "אם בעסק שלכם עוברים כל שבוע עשרות מסמכים, טפסים וחוזים, אפשר לנהל אותם במקום אחד: כל מסמך שמור ליד הלקוח או ליד הפנייה שהוא שייך אליה, ומוצאים אותו בשנייה. אנחנו בונים מערכות כאלה לעסקים.",
    links: [
      { href: "../blog/document-management-alerts.html", label: "מערכת ניהול מסמכים לעסק" },
      { href: "../demo/crm/", label: "להדגמה: מערכת CRM" },
    ],
    wa: "היי, השתמשתי בכלי איחוד ה-PDF באתר ואשמח לשמוע על מערכת לניהול מסמכים",
  },
  waFloat: "היי, הגעתי מכלי ה-PDF באתר ואשמח לשמוע על מערכת לניהול מסמכים",
  article: `
        <h2>איך מאחדים קבצי PDF?</h2>
        <ol>
          <li>לוחצים על "בחירת קבצים" ובוחרים את כל קבצי ה-PDF שרוצים לאחד. אפשר לבחור כמה קבצים בבת אחת, או לגרור אותם לחלון.</li>
          <li>מסדרים את הקבצים עם החצים. הקובץ הראשון ברשימה יהיה בתחילת המסמך המאוחד.</li>
          <li>אם צריך רק חלק מקובץ מסוים, כותבים בשדה "עמודים" את העמודים הרצויים, למשל <bdi dir="ltr">1-3, 5</bdi>.</li>
          <li>נותנים שם לקובץ ולוחצים "איחוד והורדה". הקובץ יורד מיד למחשב או לטלפון.</li>
        </ol>

        <h2>הקבצים שלכם לא עולים לאינטרנט</h2>
        <p>רוב האתרים לאיחוד PDF מעלים את הקבצים לשרת שלהם, מאחדים שם ומחזירים לכם קובץ. כשמדובר בתלושי שכר, חוזים, תעודות זהות או מסמכים רפואיים, זה לא נעים. כאן האיחוד נעשה כולו בדפדפן שלכם. הקבצים לא יוצאים מהמכשיר, ולכן אין גם הגבלה על מספר הקבצים או על הגודל שלהם, מלבד הזיכרון של המכשיר.</p>

        <h2>מתי צריך לאחד PDF?</h2>
        <ul>
          <li><strong>שליחת מסמכים לבנק, לביטוח או לרשויות:</strong> טפסים רבים מבקשים קובץ אחד שמכיל את כל המסמכים.</li>
          <li><strong>הגשת מסמכים למעסיק או לרואה חשבון:</strong> תלושים, אישורים וקבלות בקובץ מסודר אחד.</li>
          <li><strong>הצעת מחיר או חוזה עם נספחים:</strong> המסמך הראשי והנספחים בקובץ אחד שקל לחתום עליו.</li>
          <li><strong>צילומי מסמכים מהטלפון:</strong> מוסיפים את התמונות לרשימה, וכל תמונה הופכת לעמוד בקובץ.</li>
        </ul>

        <h2>טיפים</h2>
        <p>אם הקובץ המאוחד גדול מדי לשליחה במייל, בדרך כלל האשמים הם עמודים סרוקים או תמונות. כדאי לסרוק ברזולוציה נמוכה יותר או להשאיר רק את העמודים הנחוצים. קובץ שמוגן בסיסמה צריך לפתוח ולשמור מחדש בלי סיסמה לפני האיחוד.</p>`,
  faqTitle: "שאלות על איחוד PDF",
  faq: [
    ["איך מאחדים כמה קבצי PDF לקובץ אחד בחינם?", "בוחרים את הקבצים, מסדרים אותם ולוחצים \"איחוד והורדה\". הכלי חינמי, בלי הרשמה ובלי סימן מים."],
    ["הקבצים שלי נשלחים לשרת?", "לא. האיחוד נעשה בדפדפן שלכם, והקבצים לא עוזבים את המחשב או הטלפון."],
    ["אפשר לאחד רק חלק מהעמודים?", "כן. בשדה \"עמודים\" שליד כל קובץ כותבים את העמודים הרצויים, למשל 1-3, 5. אם משאירים ריק, כל הקובץ נכנס."],
    ["אפשר להוסיף תמונות לקובץ ה-PDF?", "כן. תמונות JPG, PNG וגם צילומים מהטלפון נכנסים לרשימה, וכל תמונה הופכת לעמוד בגודל A4."],
    ["זה עובד בטלפון?", "כן. בוחרים קבצים מהטלפון, מהקבצים או מהגלריה, והקובץ המאוחד יורד לתיקיית ההורדות."],
    ["למה האיחוד נכשל?", "בדרך כלל כי אחד הקבצים מוגן בסיסמה או פגום. פותחים אותו, שומרים עותק בלי סיסמה ומנסים שוב."],
  ],
};
