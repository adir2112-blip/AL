export default {
  slug: "image-to-pdf",
  appName: "המרת תמונה ל-PDF",
  title: "המרת תמונה ל-PDF חינם - JPG ו-PNG לקובץ PDF | A.L Systems",
  desc: "המרת תמונות ל-PDF חינם ובלי הרשמה: בוחרים תמונה אחת או כמה (JPG, PNG, צילומים מהטלפון), מסדרים, ומקבלים קובץ PDF אחד. ההמרה נעשית בדפדפן והתמונות לא עולות לשרת.",
  eyebrow: "כלי חינמי · PDF",
  h1: "המרת תמונה ל-PDF",
  intro: "בוחרים תמונה אחת או כמה, למשל צילומים של מסמכים, קבלות או תעודות, מסדרים אותן ומקבלים קובץ PDF אחד שבו כל תמונה היא עמוד. ההמרה נעשית במכשיר שלכם, והתמונות לא נשלחות לשום מקום.",
  scripts: ["pdf-kit.js?v=1"],
  tool: `
      <div class="tl-panel reveal">
        <label class="pk-drop" id="iDrop">
          <input type="file" accept="image/*" multiple hidden>
          <b>בחירת תמונות להמרה</b>
          <span>JPG, PNG, WEBP וצילומים מהטלפון. אפשר לבחור כמה תמונות יחד או לגרור אותן לכאן.</span>
          <span class="btn btn-gold">בחירת תמונות</span>
        </label>
        <ul class="pk-list" id="iList" aria-label="התמונות, לפי הסדר"></ul>
        <div class="pk-hide" id="iBar">
          <div class="pk-opts">
            <div class="tl-field"><span class="tl-lbl">גודל העמוד</span>
              <div class="tl-seg" id="iMode"><button type="button" class="on" data-v="a4">A4 (להדפסה ולשליחה)</button><button type="button" data-v="fit">בגודל התמונה</button></div>
            </div>
            <div class="tl-field" id="iMarginBox"><span class="tl-lbl">שוליים</span>
              <div class="tl-seg" id="iMargin"><button type="button" class="on" data-v="28">רגילים</button><button type="button" data-v="0">בלי שוליים</button></div>
            </div>
          </div>
          <div class="pk-bar">
            <label class="tl-small-btn" style="cursor:pointer">+ הוספת תמונות<input type="file" id="iMore" accept="image/*" multiple hidden></label>
            <button type="button" class="tl-small-btn" id="iClear">ניקוי הכל</button>
            <span class="pk-sum" id="iSum"></span>
            <span class="sp"></span>
            <label class="tl-field" style="margin:0;max-width:230px"><span>שם הקובץ</span><input type="text" id="iName" value="תמונות" maxlength="80"></label>
            <button type="button" class="btn btn-gold" id="iGo">יצירת PDF והורדה</button>
          </div>
        </div>
        <p class="pk-msg" id="iMsg" role="status"></p>
      </div>`,
  script: `
(function(){
  function $(id){ return document.getElementById(id); }
  function msg(t, cls){ var m = $('iMsg'); m.textContent = t || ''; m.className = 'pk-msg' + (cls ? ' ' + cls : ''); }
  var mode = 'a4', margin = 28;
  function seg(id, set){ $(id).querySelectorAll('button').forEach(function(b){ b.addEventListener('click', function(){ $(id).querySelectorAll('button').forEach(function(x){ x.classList.toggle('on', x === b); }); set(b.dataset.v); }); }); }
  seg('iMode', function(v){ mode = v; $('iMarginBox').classList.toggle('pk-hide', v !== 'a4'); });
  seg('iMargin', function(v){ margin = +v; });
  var list = alPdf.fileList({
    listEl: $('iList'), accept: 'image',
    onError: function(t){ msg(t, 'err'); },
    onChange: function(items){
      $('iBar').classList.toggle('pk-hide', !items.length);
      $('iSum').textContent = items.length + (items.length === 1 ? ' תמונה' : ' תמונות') + ' · ' + items.length + (items.length === 1 ? ' עמוד' : ' עמודים');
      $('iDrop').querySelector('b').textContent = items.length ? 'רוצים להוסיף עוד תמונות?' : 'בחירת תמונות להמרה';
    }
  });
  function add(files){ msg('מכין את התמונות...'); list.add(files).then(function(){ if (!$('iMsg').classList.contains('err')) msg(''); alToolUsed('add'); }); }
  alPdf.dropZone($('iDrop'), add);
  $('iMore').addEventListener('change', function(){ if (this.files.length) add([].slice.call(this.files)); this.value = ''; });
  $('iClear').addEventListener('click', function(){ list.clear(); msg(''); });
  $('iGo').addEventListener('click', async function(){
    var items = list.items(); if (!items.length) return;
    var btn = this; btn.disabled = true; btn.textContent = 'יוצר PDF...'; msg('');
    try {
      var lib = await alPdf.pdfLib(), out = await lib.PDFDocument.create();
      for (var i = 0; i < items.length; i++) await alPdf.addImagePage(out, items[i].img, mode, margin);
      var bytes = await out.save();
      var name = ($('iName').value.trim() || 'תמונות').replace(/[\\\\/:*?"<>|]+/g, '-');
      alPdf.download(bytes, name + '.pdf');
      msg('קובץ ה-PDF ירד: ' + items.length + ' עמודים, ' + alPdf.kb(bytes.length) + '.', 'ok');
      alToolEvent('tool_download', { format: 'pdf', files: items.length, page_mode: mode, detail: mode });
    } catch (e) { console.error(e); msg('יצירת הקובץ נכשלה. נסו שוב עם פחות תמונות או תמונות קטנות יותר.', 'err'); }
    btn.disabled = false; btn.textContent = 'יצירת PDF והורדה';
  });
})();`,
  cta: {
    eyebrow: "כשהלקוחות שולחים מסמכים בוואטסאפ",
    title: "מקבלים צילומי מסמכים מלקוחות ומאבדים אותם בצ'אט?",
    text: "תעודות, קבלות וטפסים שמגיעים כתמונות בוואטסאפ נבלעים מהר. אנחנו בונים לעסקים מערכת שבה כל מסמך של לקוח נשמר במקום אחד, ליד הלקוח או הפנייה, ומוצאים אותו בשנייה כשצריך.",
    links: [
      { href: "../blog/document-management-alerts.html", label: "מערכת ניהול מסמכים לעסק" },
      { href: "merge-pdf.html", label: "איחוד קבצי PDF" },
    ],
    wa: "היי, השתמשתי בכלי המרת התמונות ל-PDF באתר ואשמח לשמוע על מערכת לניהול מסמכים",
  },
  waFloat: "היי, הגעתי מכלי ה-PDF באתר ואשמח לשמוע על מערכת לניהול מסמכים",
  article: `
        <h2>איך ממירים תמונה ל-PDF?</h2>
        <ol>
          <li>לוחצים "בחירת תמונות" ובוחרים תמונה אחת או כמה. בטלפון אפשר לבחור ישר מהגלריה.</li>
          <li>מסדרים את התמונות עם החצים. כל תמונה תהיה עמוד, לפי הסדר ברשימה.</li>
          <li>בוחרים גודל עמוד: <strong>A4</strong> מתאים להדפסה ולשליחה לרשויות, ו<strong>בגודל התמונה</strong> שומר על התמונה כמו שהיא, בלי שוליים לבנים.</li>
          <li>לוחצים "יצירת PDF והורדה", והקובץ יורד מיד.</li>
        </ol>

        <h2>למה להמיר צילומים ל-PDF?</h2>
        <p>טפסים מקוונים של בנקים, ביטוח לאומי, קופות חולים ורשות המסים מבקשים בדרך כלל קובץ PDF ולא תמונה. גם כשצריך לשלוח כמה מסמכים, קל יותר לשלוח קובץ אחד מסודר מאשר עשר תמונות נפרדות. ההמרה כאן גם מסובבת נכון צילומים מהטלפון שנראים "שוכבים" במחשב.</p>

        <h2>טיפים לצילום מסמך שייראה טוב ב-PDF</h2>
        <ul>
          <li>מצלמים באור יום, על משטח כהה, כשהמסמך ממלא את רוב התמונה.</li>
          <li>מחזיקים את הטלפון ישר מעל המסמך, לא בזווית, כדי שהטקסט לא ייראה עקום.</li>
          <li>אם הקובץ יוצא גדול מדי לשליחה, בחרו פחות תמונות לקובץ או צלמו ברזולוציה נמוכה יותר.</li>
        </ul>

        <h2>פרטיות</h2>
        <p>תמונות של תעודות זהות, תלושים ומסמכים רפואיים לא צריכות לעבור דרך שרתים של אתרים זרים. כאן התמונות לא נשלחות לשום מקום: ההמרה נעשית בדפדפן, והקובץ נשמר ישר במכשיר שלכם.</p>`,
  faqTitle: "שאלות על המרת תמונות ל-PDF",
  faq: [
    ["איך ממירים כמה תמונות לקובץ PDF אחד?", "בוחרים את כל התמונות יחד, מסדרים אותן ולוחצים \"יצירת PDF והורדה\". כל תמונה הופכת לעמוד בקובץ."],
    ["אילו סוגי תמונות אפשר להמיר?", "JPG, PNG, WEBP, GIF ו-BMP. צילומי HEIC מאייפון עובדים בדפדפן ספארי באייפון, ובמחשב כדאי לשמור אותם קודם כ-JPG."],
    ["התמונות שלי עולות לשרת?", "לא. ההמרה נעשית בדפדפן שלכם, והתמונות לא נשלחות לשום מקום."],
    ["מה ההבדל בין A4 לגודל התמונה?", "A4 מכניס כל תמונה לעמוד בגודל דף רגיל, מתאים להדפסה ולטפסים. בגודל התמונה העמוד בדיוק בגודל התמונה, בלי שוליים."],
    ["אפשר להוסיף את התמונות לקובץ PDF קיים?", "כן, בכלי איחוד קבצי PDF. מוסיפים שם את קובץ ה-PDF ואת התמונות, מסדרים ומאחדים."],
  ],
};
