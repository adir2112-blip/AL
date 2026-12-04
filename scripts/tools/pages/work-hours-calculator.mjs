export default {
  slug: "work-hours-calculator",
  appName: "מחשבון שעות עבודה",
  title: "מחשבון שעות עבודה ושעות נוספות (125%, 150%) | A.L Systems",
  desc: "מחשבון שעות עבודה חינמי: רושמים שעת כניסה ויציאה לכל יום והפסקות, ומקבלים סיכום שבועי, שעות נוספות 125% ו-150% לפי שבוע של 5 או 6 ימים ושכר משוער.",
  eyebrow: "כלי חינמי · שעות ושכר",
  h1: "מחשבון שעות עבודה ושעות נוספות",
  intro: "רושמים מתי התחלתם ומתי סיימתם בכל יום, כמה דקות הפסקה היו, ואם רוצים גם שכר לשעה. המחשבון מסכם את השבוע, מפריד בין שעות רגילות לשעות נוספות של 125% ו-150%, ומחשב שכר משוער.",
  style: `
.wh-table{ width:100%; border-collapse:separate; border-spacing:0 8px; }
.wh-table th{ font-family:var(--font-label); font-size:.8rem; font-weight:600; color:var(--ink-faint); text-align:right; padding:0 4px; }
.wh-table td{ padding:0 4px; vertical-align:middle; }
.wh-table input{ padding:9px 8px !important; font-size:.95rem !important; }
.wh-table .day{ font-weight:700; color:var(--ink); white-space:nowrap; font-size:.95rem; }
.wh-table .hrs{ font-variant-numeric:tabular-nums; font-weight:700; color:var(--gold-deep); white-space:nowrap; text-align:center; }
.wh-table .brk{ width:76px; }
.wh-set{ display:flex; flex-wrap:wrap; gap:14px 22px; align-items:flex-end; margin-bottom:12px; }
.wh-set .tl-field{ margin:0; }
@media (max-width:560px){
  .wh-table thead{ display:none; }
  .wh-table, .wh-table tbody{ display:block; width:100%; }
  .wh-table input[type=time]{ padding:9px 4px !important; font-size:.9rem !important; }
  .wh-table tr{ display:grid; grid-template-columns:minmax(0,1fr) minmax(0,1fr) 62px 30px; gap:6px; background:#faf7f1; border-radius:12px; padding:8px; margin-bottom:8px; }
  .wh-table td{ padding:0; }
  .wh-table td:nth-child(1){ grid-column:1 / 3; grid-row:1; }
  .wh-table td:nth-child(5){ grid-column:3 / 5; grid-row:1; text-align:left; }
  .wh-table td:nth-child(2){ grid-column:1; grid-row:2; }
  .wh-table td:nth-child(3){ grid-column:2; grid-row:2; }
  .wh-table td:nth-child(4){ grid-column:3; grid-row:2; width:auto; }
  .wh-table td:nth-child(6){ grid-column:4; grid-row:2; }
  .wh-table input{ min-width:0; }
}`,
  tool: `
      <div class="tl-panel reveal">
        <div class="wh-set">
          <div class="tl-field">
            <span class="tl-lbl">שבוע העבודה</span>
            <div class="tl-seg" id="whWeek">
              <button type="button" class="on" data-n="5">5 ימים (8.6 שעות ביום)</button>
              <button type="button" data-n="6">6 ימים (8 שעות ביום)</button>
            </div>
          </div>
          <label class="tl-field" style="max-width:170px">
            <span>שכר לשעה (₪, לא חובה)</span>
            <input type="number" id="whWage" inputmode="decimal" min="0" step="any" placeholder="לדוגמה 40" dir="ltr">
          </label>
        </div>
        <div style="overflow-x:auto">
        <table class="wh-table">
          <thead><tr><th>יום</th><th>כניסה</th><th>יציאה</th><th class="brk">הפסקה (דק')</th><th style="text-align:center">שעות</th><th></th></tr></thead>
          <tbody id="whRows"></tbody>
        </table>
        </div>
        <div class="tl-btns" style="margin-bottom:22px">
          <button type="button" class="tl-small-btn" id="whAdd">+ הוספת יום</button>
          <button type="button" class="tl-small-btn" id="whClear">ניקוי</button>
        </div>
        <div class="tl-res" aria-live="polite">
          <div class="tl-split" style="gap:20px">
            <div>
              <span class="lbl">סה"כ שעות בשבוע</span>
              <span class="big"><bdi dir="ltr" id="whTotal">0:00</bdi></span>
              <div class="lines">
                <div class="ln"><span>שעות רגילות (100%)</span><b><bdi dir="ltr" id="whReg">0:00</bdi></b></div>
                <div class="ln"><span>שעות נוספות 125%</span><b><bdi dir="ltr" id="wh125">0:00</bdi></b></div>
                <div class="ln"><span>שעות נוספות 150%</span><b><bdi dir="ltr" id="wh150">0:00</bdi></b></div>
              </div>
            </div>
            <div>
              <span class="lbl">שכר משוער לשבוע (ברוטו)</span>
              <span class="big"><bdi dir="ltr" id="whPay">—</bdi></span>
              <div class="lines">
                <div class="ln"><span>שעות משוקללות</span><b><bdi dir="ltr" id="whWeighted">0.00</bdi></b></div>
                <div class="ln"><span>הערכה לחודש (×4.33)</span><b><bdi dir="ltr" id="whMonth">—</bdi></b></div>
                <div class="ln"><span>שעות בחודש (×4.33)</span><b><bdi dir="ltr" id="whMonthH">0:00</bdi></b></div>
              </div>
            </div>
          </div>
          <div class="tl-btns" style="margin-top:14px"><button type="button" class="tl-small-btn" id="whCopy">העתקת הסיכום</button></div>
          <p class="note">החישוב: עד 8.6 שעות ביום (או 8 בשבוע של 6 ימים) שעות רגילות, השעתיים הבאות 125% וכל השאר 150%. שעות רגילות מעל 42 בשבוע עוברות ל-125%. משמרות לילה, שבת וחג לא נכללות. זו הערכה ולא תחליף לתלוש או לייעוץ.</p>
        </div>
      </div>`,
  script: `
(function(){
  function $(id){ return document.getElementById(id); }
  var DAYS = ['ראשון','שני','שלישי','רביעי','חמישי','שישי','שבת'];
  var weekN = 5, rows = $('whRows');
  function hm(h){ var m = Math.round(h * 60); return Math.floor(m / 60) + ':' + String(m % 60).padStart(2, '0'); }
  function mins(t){ if (!t) return null; var p = t.split(':'); return (+p[0]) * 60 + (+p[1]); }
  function addRow(day, s, e, b){
    var tr = document.createElement('tr');
    tr.innerHTML = '<td class="day">' + day + '</td>' +
      '<td><input type="time" class="s" value="' + (s || '') + '" aria-label="שעת כניסה, ' + day + '"></td>' +
      '<td><input type="time" class="e" value="' + (e || '') + '" aria-label="שעת יציאה, ' + day + '"></td>' +
      '<td class="brk"><input type="number" class="b" min="0" step="5" inputmode="numeric" value="' + (b == null ? '' : b) + '" dir="ltr" aria-label="דקות הפסקה, ' + day + '"></td>' +
      '<td class="hrs">0:00</td><td><button type="button" class="tl-x" aria-label="מחיקת ' + day + '">×</button></td>';
    tr.querySelector('.tl-x').addEventListener('click', function(){ tr.remove(); calc(); });
    rows.appendChild(tr);
  }
  function defaults(){
    rows.innerHTML = '';
    for (var i = 0; i < 5; i++) addRow(DAYS[i], '08:00', '17:00', 30);
  }
  function calc(){
    var norm = weekN === 5 ? 8.6 : 8, reg = 0, o125 = 0, o150 = 0, any = false;
    rows.querySelectorAll('tr').forEach(function(tr){
      var s = mins(tr.querySelector('.s').value), e = mins(tr.querySelector('.e').value), b = parseFloat(tr.querySelector('.b').value) || 0;
      var h = 0;
      if (s != null && e != null) {
        var d = e - s; if (d <= 0) d += 24 * 60; // overnight shift
        h = Math.max(0, d - b) / 60; any = true;
      }
      tr.querySelector('.hrs').textContent = hm(h);
      var r = Math.min(h, norm), x = Math.max(0, h - norm);
      reg += r; o125 += Math.min(x, 2); o150 += Math.max(0, x - 2);
    });
    if (reg > 42) { o125 += reg - 42; reg = 42; } // weekly cap
    var total = reg + o125 + o150, weighted = reg + o125 * 1.25 + o150 * 1.5, wage = parseFloat($('whWage').value);
    $('whTotal').textContent = hm(total); $('whReg').textContent = hm(reg); $('wh125').textContent = hm(o125); $('wh150').textContent = hm(o150);
    $('whWeighted').textContent = alMoney(weighted); $('whMonthH').textContent = hm(total * 4.33);
    if (wage > 0) { $('whPay').textContent = alMoney(weighted * wage) + ' ₪'; $('whMonth').textContent = alMoney(weighted * wage * 4.33, 0) + ' ₪'; }
    else { $('whPay').textContent = '—'; $('whMonth').textContent = '—'; }
    return { total: total, reg: reg, o125: o125, o150: o150, weighted: weighted, wage: wage };
  }
  rows.addEventListener('input', function(){ calc(); alToolUsed('hours'); });
  $('whWage').addEventListener('input', function(){ calc(); alToolUsed('wage'); });
  $('whWeek').querySelectorAll('button').forEach(function(b){
    b.addEventListener('click', function(){
      weekN = +b.getAttribute('data-n');
      $('whWeek').querySelectorAll('button').forEach(function(x){ x.classList.toggle('on', x === b); });
      calc();
    });
  });
  $('whAdd').addEventListener('click', function(){
    var n = rows.querySelectorAll('tr').length;
    if (n >= 7) return;
    addRow(DAYS[n], '', '', 0); calc();
  });
  $('whClear').addEventListener('click', function(){ rows.querySelectorAll('input').forEach(function(i){ i.value = ''; }); calc(); });
  $('whCopy').addEventListener('click', function(){
    var c = calc();
    var t = 'סה"כ שעות: ' + hm(c.total) + '\\nרגילות: ' + hm(c.reg) + '\\n125%: ' + hm(c.o125) + '\\n150%: ' + hm(c.o150) + (c.wage > 0 ? '\\nשכר משוער לשבוע: ' + alMoney(c.weighted * c.wage) + ' ₪' : '');
    alToolEvent('tool_copy'); alCopy(t, this);
  });
  defaults(); calc();
})();`,
  cta: {
    eyebrow: "למנהלים ולבעלי עסקים",
    title: "סופרים שעות של עובדים מאקסל ומהודעות?",
    text: "כשיש כמה עובדים, איסוף השעות, האילוצים והשינויים לוקח שעות בכל שבוע. בנינו מערכת סידור עבודה שבה העובדים מגישים אילוצים מהטלפון, המנהל מאשר, והסידור השבועי נבנה לבד ונשלח לכולם.",
    links: [
      { href: "../shift-scheduling-system.html", label: "מערכת סידור עבודה" },
      { href: "../demo/shiftsync/", label: "להדגמה חיה" },
    ],
    wa: "היי, השתמשתי במחשבון שעות העבודה באתר ואשמח לשמוע על מערכת סידור עבודה",
  },
  waFloat: "היי, הגעתי ממחשבון שעות העבודה באתר ואשמח לשמוע על מערכת סידור עבודה",
  article: `
        <h2>איך מחשבים שעות עבודה?</h2>
        <p>לכל יום מחסירים את שעת הכניסה משעת היציאה, ומורידים את ההפסקה. למשל, מ-08:00 עד 17:00 עם חצי שעה הפסקה יוצא 8.5 שעות. כשמשמרת עוברת את חצות, למשל מ-22:00 עד 06:00, המחשבון מבין לבד שהיציאה היא ביום הבא.</p>
        <p>הפסקה שבה העובד חופשי לעזוב את מקום העבודה בדרך כלל לא נחשבת לשעות עבודה. אם העובד חייב להישאר זמין במקום, ההפסקה יכולה להיחשב כשעות עבודה. במקרה כזה רשמו 0 בעמודת ההפסקה.</p>

        <h2>מתי מתחילות שעות נוספות?</h2>
        <p>שבוע עבודה מלא בישראל הוא 42 שעות. בשבוע של 5 ימים מקובל לחשב שעות נוספות אחרי 8.6 שעות ביום, ובשבוע של 6 ימים אחרי 8 שעות ביום. מעבר לזה:</p>
        <ul>
          <li><strong>השעתיים הנוספות הראשונות</strong> בכל יום משולמות לפחות לפי 125% מהשכר הרגיל.</li>
          <li><strong>מהשעה הנוספת השלישית ואילך</strong> השכר הוא לפחות 150%.</li>
          <li><strong>שעות רגילות מעל 42 בשבוע</strong> נחשבות גם הן שעות נוספות, גם אם באף יום לא עברתם את המכסה היומית.</li>
        </ul>
        <p>יש מקרים שהמחשבון לא מכסה: משמרות לילה (שבהן יום העבודה קצר יותר), עבודה בשבת ובחג, הסכמים קיבוציים, צווי הרחבה בענפים מסוימים, ועובדים בתפקידי אמון שלא זכאים לשעות נוספות. במקרים כאלה כדאי לבדוק באתר "כל זכות" או מול מנהל החשבונות.</p>

        <h2>דוגמה</h2>
        <p>עובד בשבוע של 5 ימים עבד ביום מסוים מ-08:00 עד 19:00 עם 30 דקות הפסקה, כלומר 10.5 שעות. 8.6 שעות הן שעות רגילות, ו-1.9 השעות שנשארו משולמות לפי 125%. בשכר של 40 ₪ לשעה, היום הזה שווה 8.6 × 40 + 1.9 × 50 = 439 ₪.</p>

        <h2>למנהלים: למה זה חשוב לעקוב כל שבוע</h2>
        <p>שעות נוספות הן אחת ההוצאות שקל הכי פחות לראות. כשהסידור נבנה ברגע האחרון וכל שינוי עובר בהודעות, עובדים נשארים שעה פה ושעה שם, וזה מצטבר. סידור עבודה מסודר, שבו רואים מראש כמה שעות כל עובד מקבל, הוא הדרך הכי פשוטה לשלוט בהוצאה הזו.</p>`,
  faqTitle: "שאלות על חישוב שעות ושעות נוספות",
  faq: [
    ["כמה שעות זה יום עבודה מלא?", "שבוע עבודה מלא בישראל הוא 42 שעות. בשבוע של 5 ימים זה בממוצע 8.6 שעות ביום, ובשבוע של 6 ימים עד 8 שעות ביום, כשסך כל השבוע לא עובר 42 שעות."],
    ["איך מחשבים שעות נוספות 125% ו-150%?", "השעתיים הראשונות מעבר ליום העבודה הרגיל משולמות לפחות לפי 125%, וכל שעה נוספת אחריהן לפחות לפי 150%. המחשבון מפריד בין השתיים לבד."],
    ["ההפסקה נחשבת לשעות עבודה?", "אם העובד חופשי לעזוב את מקום העבודה בהפסקה, בדרך כלל היא לא נחשבת. אם הוא חייב להישאר זמין, היא נחשבת לשעות עבודה."],
    ["אפשר לחשב משמרת שעוברת את חצות?", "כן. אם שעת היציאה מוקדמת משעת הכניסה, המחשבון מבין שהמשמרת נגמרה ביום שלמחרת."],
    ["המחשבון מתאים לעבודה בשבת או במשמרות לילה?", "לא באופן מלא. בשבת ובחג יש תוספת נפרדת, ובמשמרת לילה יום העבודה קצר יותר. במקרים כאלה התוצאה היא הערכה בלבד."],
  ],
};
