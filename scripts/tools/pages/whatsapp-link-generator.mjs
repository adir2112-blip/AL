export default {
  slug: "whatsapp-link-generator",
  appName: "מחולל קישור לוואטסאפ",
  title: "יצירת קישור לוואטסאפ עם הודעה מוכנה + קוד QR | A.L Systems",
  desc: "מחולל קישור לוואטסאפ חינמי: מקלידים מספר טלפון והודעה, ומקבלים קישור wa.me שפותח צ'אט עם העסק וקוד QR להורדה. מתאים לאתר, לאינסטגרם ולשילוט בעסק.",
  eyebrow: "כלי חינמי · וואטסאפ",
  h1: "יצירת קישור לוואטסאפ + קוד QR",
  intro: "מקלידים את מספר הוואטסאפ של העסק ואת ההודעה שהלקוח ישלח, ומקבלים קישור שפותח צ'אט ישר אליכם. יחד איתו מקבלים קוד QR להדפסה על כרטיס ביקור, תפריט או שלט בקופה.",
  head: `<script src="https://cdnjs.cloudflare.com/ajax/libs/qrcode-generator/1.4.4/qrcode.min.js" defer></script>\n`,
  style: `
.wa-qr{ background:#fff; border-radius:14px; padding:14px; display:flex; justify-content:center; align-items:center; min-height:220px; margin:14px 0 12px; }
.wa-qr svg{ width:100%; max-width:220px; height:auto; display:block; }
.wa-qr .ph{ color:var(--ink-faint); font-size:.9rem; text-align:center; }
.wa-link{ direction:ltr; text-align:left; background:rgba(251,248,242,.08); border:1px solid rgba(251,248,242,.18); border-radius:12px; padding:10px 12px; font-family:ui-monospace,Consolas,monospace; font-size:.85rem; word-break:break-all; color:#fff; min-height:42px; }
.wa-err{ color:#b3261e; font-size:.86rem; min-height:1.2em; margin:-6px 0 8px; }
.wa-presets{ display:flex; flex-wrap:wrap; gap:6px; margin-top:8px; }`,
  tool: `
      <div class="tl-panel tl-split reveal">
        <div>
          <p class="tl-h">פרטי הקישור</p>
          <label class="tl-field">
            <span>מספר הוואטסאפ של העסק</span>
            <input type="tel" id="wPhone" inputmode="tel" placeholder="050-1234567" autocomplete="tel" dir="ltr" style="text-align:right">
            <small>מספר ישראלי (05X) או מספר בינלאומי עם קידומת. בלי רווחים זה גם בסדר.</small>
          </label>
          <p class="wa-err" id="wErr" role="alert"></p>
          <label class="tl-field">
            <span>הודעה מוכנה (לא חובה)</span>
            <textarea id="wMsg" maxlength="700" placeholder="היי, הגעתי דרך האתר ואשמח לקבל פרטים"></textarea>
            <small>הלקוח יראה את ההודעה כתובה בצ'אט, ויוכל לשנות אותה לפני השליחה.</small>
          </label>
          <span class="tl-lbl">רעיונות להודעה:</span>
          <div class="wa-presets">
            <button type="button" class="tl-small-btn" data-p="היי, אשמח לקבל הצעת מחיר">הצעת מחיר</button>
            <button type="button" class="tl-small-btn" data-p="היי, אשמח לקבוע תור">קביעת תור</button>
            <button type="button" class="tl-small-btn" data-p="היי, ראיתי אתכם באינסטגרם ואשמח לשמוע פרטים">מאינסטגרם</button>
            <button type="button" class="tl-small-btn" data-p="היי, אני רוצה להזמין">הזמנה</button>
          </div>
        </div>
        <div class="tl-res" aria-live="polite">
          <span class="lbl">הקישור שלכם</span>
          <div class="wa-link" id="wLink">https://wa.me/...</div>
          <div class="tl-btns" style="margin-top:10px">
            <button type="button" class="tl-small-btn" id="wCopy" disabled>העתקת הקישור</button>
            <a class="tl-small-btn" id="wTest" href="#" target="_blank" rel="noopener" aria-disabled="true" style="text-decoration:none">בדיקה: פתיחה בוואטסאפ</a>
          </div>
          <div class="wa-qr" id="wQr"><span class="ph">קוד ה-QR יופיע כאן אחרי שתקלידו מספר</span></div>
          <div class="tl-btns">
            <button type="button" class="tl-small-btn" id="wPng" disabled>הורדת QR כתמונה (PNG)</button>
            <button type="button" class="tl-small-btn" id="wSvg" disabled>הורדה להדפסה (SVG)</button>
          </div>
          <p class="note">הכל נוצר בדפדפן שלכם. המספר וההודעה לא נשלחים אלינו.</p>
        </div>
      </div>`,
  script: `
(function(){
  function $(id){ return document.getElementById(id); }
  var phone = $('wPhone'), msg = $('wMsg'), cur = '';
  function normalize(raw){
    var d = String(raw || '').replace(/[^0-9+]/g, '');
    if (!d) return { ok:false, empty:true };
    if (d.indexOf('+') === 0) d = d.slice(1);
    else if (d.indexOf('00') === 0) d = d.slice(2);
    else if (d.indexOf('0') === 0) d = '972' + d.slice(1);
    d = d.replace(/\\+/g, '');
    if (d.indexOf('9720') === 0) d = '972' + d.slice(4);
    if (d.length < 10 || d.length > 15) return { ok:false };
    if (d.indexOf('972') === 0 && d.length !== 12) return { ok:false, il:true };
    return { ok:true, num:d };
  }
  function qrSvg(text){
    var qr = qrcode(0, 'M'); qr.addData(text); qr.make();
    return qr.createSvgTag({ cellSize: 8, margin: 2, scalable: true });
  }
  function build(){
    var n = normalize(phone.value), err = $('wErr');
    if (!n.ok) {
      err.textContent = n.empty ? '' : (n.il ? 'מספר ישראלי צריך 10 ספרות, למשל 050-1234567' : 'המספר לא נראה תקין');
      cur = ''; $('wLink').textContent = 'https://wa.me/...';
      $('wQr').innerHTML = '<span class="ph">קוד ה-QR יופיע כאן אחרי שתקלידו מספר</span>';
      ['wCopy','wPng','wSvg'].forEach(function(id){ $(id).disabled = true; });
      $('wTest').setAttribute('aria-disabled', 'true'); $('wTest').href = '#';
      return;
    }
    err.textContent = '';
    var t = msg.value.trim();
    cur = 'https://wa.me/' + n.num + (t ? '?text=' + encodeURIComponent(t) : '');
    $('wLink').textContent = cur;
    $('wTest').href = cur; $('wTest').removeAttribute('aria-disabled');
    ['wCopy','wPng','wSvg'].forEach(function(id){ $(id).disabled = false; });
    if (window.qrcode) { try { $('wQr').innerHTML = qrSvg(cur); } catch (e) { $('wQr').innerHTML = '<span class="ph">ההודעה ארוכה מדי לקוד QR. נסו לקצר אותה.</span>'; } }
    alToolUsed('link');
  }
  var tmr; function later(){ clearTimeout(tmr); tmr = setTimeout(build, 180); }
  phone.addEventListener('input', later); msg.addEventListener('input', later);
  document.querySelectorAll('[data-p]').forEach(function(b){ b.addEventListener('click', function(){ msg.value = b.getAttribute('data-p'); build(); }); });
  $('wCopy').addEventListener('click', function(){ if (cur) { alCopy(cur, this); alToolEvent('tool_copy'); } });
  $('wTest').addEventListener('click', function(e){ if (!cur) e.preventDefault(); });
  function download(name, href){ var a = document.createElement('a'); a.href = href; a.download = name; document.body.appendChild(a); a.click(); a.remove(); }
  $('wSvg').addEventListener('click', function(){
    if (!cur) return;
    var svg = qrSvg(cur).replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ');
    var url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
    download('whatsapp-qr.svg', url); setTimeout(function(){ URL.revokeObjectURL(url); }, 2000);
    alToolEvent('tool_download', { format: 'svg', detail: 'qr-svg' });
  });
  $('wPng').addEventListener('click', function(){
    if (!cur) return;
    var qr = qrcode(0, 'M'); qr.addData(cur); qr.make();
    var n = qr.getModuleCount(), m = 4, cell = Math.max(8, Math.floor(1024 / (n + m * 2)));
    var size = (n + m * 2) * cell, c = document.createElement('canvas'); c.width = c.height = size;
    var x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, size, size); x.fillStyle = '#000';
    for (var r = 0; r < n; r++) for (var k = 0; k < n; k++) if (qr.isDark(r, k)) x.fillRect((k + m) * cell, (r + m) * cell, cell, cell);
    download('whatsapp-qr.png', c.toDataURL('image/png'));
    alToolEvent('tool_download', { format: 'png', detail: 'qr-png' });
  });
  window.addEventListener('load', build);
})();`,
  cta: {
    eyebrow: "אחרי שהלקוח כותב לכם",
    title: "הקישור מביא פניות. מה קורה איתן אחר כך?",
    text: "כשהפניות מתחילות להגיע, הן נבלעות בין הצ'אטים. אנחנו בונים לעסקים מערכת שאוספת כל פנייה למקום אחד, מזכירה למי לחזור ומתי, ומראה כמה פניות נסגרו לעסקה.",
    links: [
      { href: "../demo/crm/", label: "להדגמה: ניהול פניות ולקוחות" },
      { href: "../ai-agent-for-business.html", label: "סוכן AI שעונה ללקוחות" },
    ],
    wa: "היי, יצרתי קישור וואטסאפ באתר ואשמח לשמוע על מערכת לניהול פניות",
  },
  article: `
        <h2>מה זה קישור לוואטסאפ (wa.me)?</h2>
        <p>קישור wa.me הוא קישור רשמי של וואטסאפ שפותח צ'אט עם מספר מסוים, בלי שהלקוח צריך לשמור אתכם באנשי הקשר. אם מוסיפים לו הודעה מוכנה, הלקוח רואה אותה כתובה בתיבת ההודעה ורק צריך ללחוץ "שליחה". זו הדרך הכי קצרה להפוך מבקר באתר או עוקב באינסטגרם לשיחה.</p>
        <p>מבנה הקישור פשוט: <bdi dir="ltr">https://wa.me/972501234567?text=...</bdi>. המספר נכתב בפורמט בינלאומי, בלי האפס שבהתחלה ובלי מקפים, וההודעה מקודדת כך שגם עברית ורווחים יעברו נכון. המחולל עושה את שני הדברים לבד.</p>

        <h2>איפה כדאי לשים את הקישור?</h2>
        <ul>
          <li><strong>באתר:</strong> כפתור צף או כפתור "דברו איתנו בוואטסאפ" ליד טופס יצירת הקשר.</li>
          <li><strong>באינסטגרם, בפייסבוק ובטיקטוק:</strong> בקישור שבביו ובתגובות לפוסטים.</li>
          <li><strong>בגוגל העסקי שלי:</strong> כקישור לפגישות או להזמנות.</li>
          <li><strong>בדפוס:</strong> קוד ה-QR על כרטיס ביקור, תפריט, מדבקה על הרכב או שלט ליד הקופה.</li>
        </ul>

        <h2>טיפים להודעה מוכנה טובה</h2>
        <p>כדאי שההודעה תגיד לכם מאיפה הלקוח הגיע ומה הוא רוצה. למשל, "היי, ראיתי את המודעה בפייסבוק ואשמח לקבל הצעת מחיר". אם תיצרו קישור אחר לכל ערוץ, עם הודעה קצת שונה, תדעו בדיוק איזה ערוץ מביא לכם פניות.</p>
        <p>שמרו את ההודעה קצרה. הודעה ארוכה הופכת את קוד ה-QR לצפוף, וקשה יותר לסרוק אותו מרחוק או כשהוא מודפס קטן.</p>`,
  faqTitle: "שאלות על קישור לוואטסאפ",
  faq: [
    ["איך יוצרים קישור לוואטסאפ עם הודעה?", "מקלידים את המספר ואת ההודעה במחולל, והוא בונה קישור בפורמט wa.me/972XXXXXXXXX?text=ההודעה. הלקוח שלוחץ עליו מגיע לצ'אט איתכם, וההודעה כבר כתובה."],
    ["הקישור עובד גם עם וואטסאפ עסקי?", "כן. הקישור עובד עם WhatsApp רגיל ועם WhatsApp Business, בטלפון ובמחשב."],
    ["איך כותבים מספר ישראלי בקישור?", "מורידים את האפס שבהתחלה ומוסיפים 972. למשל, 050-1234567 הופך ל-972501234567. המחולל עושה את זה לבד."],
    ["הקישור או קוד ה-QR פגים אחרי זמן מה?", "לא. הקישור ישיר לוואטסאפ ולא עובר דרך שירות שלנו, ולכן הוא יעבוד כל עוד המספר פעיל בוואטסאפ."],
    ["המספר שלי נשמר אצלכם?", "לא. הקישור וקוד ה-QR נוצרים בדפדפן שלכם, ושום פרט לא נשלח אלינו."],
  ],
};
