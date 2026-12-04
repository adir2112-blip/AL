export default {
  slug: "vat-calculator",
  appName: "מחשבון מע\"מ",
  title: "מחשבון מע\"מ 18% - הוספה והורדה של מע\"מ | A.L Systems",
  desc: "מחשבון מע\"מ חינמי לפי שיעור 18%: מוסיפים מע\"מ למחיר או מורידים מע\"מ מסכום כולל, ורואים את הפירוט המלא. כולל הסבר על הנוסחה ועל עוסק פטור.",
  eyebrow: "כלי חינמי · מע\"מ",
  h1: "מחשבון מע\"מ 18%",
  intro: "רושמים סכום, בוחרים אם להוסיף מע\"מ או להוריד אותו, ומקבלים מיד את הסכום לפני מע\"מ, את המע\"מ עצמו ואת הסכום הכולל. בלי הרשמה, והחישוב נעשה אצלכם בדפדפן.",
  tool: `
      <div class="tl-panel tl-split reveal">
        <div>
          <p class="tl-h">מה מחשבים?</p>
          <div class="tl-seg" role="tablist" aria-label="סוג חישוב">
            <button type="button" class="on" data-mode="add" role="tab" aria-selected="true">הוספת מע"מ</button>
            <button type="button" data-mode="remove" role="tab" aria-selected="false">הורדת מע"מ</button>
          </div>
          <label class="tl-field" style="margin-top:18px">
            <span id="vLbl">סכום לפני מע"מ (₪)</span>
            <input type="number" id="vAmt" inputmode="decimal" min="0" step="any" placeholder="לדוגמה 1000" dir="ltr" style="font-size:1.4rem;font-weight:700">
          </label>
          <label class="tl-field">
            <span>שיעור מע"מ (%)</span>
            <input type="number" id="vRate" inputmode="decimal" min="0" max="100" step="any" value="18" dir="ltr">
            <small>שיעור המע"מ בישראל הוא 18% מ-1.1.2025. אפשר לשנות לחישוב לפי שיעור אחר.</small>
          </label>
        </div>
        <div class="tl-res" aria-live="polite">
          <span class="lbl" id="vMainLbl">סכום כולל מע"מ</span>
          <span class="big"><bdi dir="ltr" id="vMain">0.00</bdi> ₪</span>
          <div class="lines">
            <div class="ln"><span>לפני מע"מ</span><b><bdi dir="ltr" id="vNet">0.00</bdi> ₪</b></div>
            <div class="ln"><span>מע"מ (<bdi dir="ltr"><span id="vRateShow">18</span>%</bdi>)</span><b><bdi dir="ltr" id="vVat">0.00</bdi> ₪</b></div>
            <div class="ln"><span>כולל מע"מ</span><b><bdi dir="ltr" id="vGross">0.00</bdi> ₪</b></div>
          </div>
          <div class="tl-btns" style="margin-top:16px">
            <button type="button" class="tl-small-btn" id="vCopy">העתקת הפירוט</button>
          </div>
          <p class="note" id="vFormula">הנוסחה: סכום × 1.18</p>
        </div>
      </div>`,
  script: `
(function(){
  var mode = 'add';
  var amt = document.getElementById('vAmt'), rate = document.getElementById('vRate');
  function $(id){ return document.getElementById(id); }
  function calc(){
    var a = parseFloat(amt.value) || 0, r = parseFloat(rate.value);
    if (!isFinite(r) || r < 0) r = 0;
    var k = 1 + r / 100, net, vat, gross;
    if (mode === 'add') { net = a; vat = a * r / 100; gross = net + vat; }
    else { gross = a; net = a / k; vat = gross - net; }
    $('vNet').textContent = alMoney(net); $('vVat').textContent = alMoney(vat); $('vGross').textContent = alMoney(gross);
    $('vMain').textContent = alMoney(mode === 'add' ? gross : net);
    $('vRateShow').textContent = r;
    var kk = +(k.toFixed(4));
    $('vFormula').textContent = mode === 'add' ? 'הנוסחה: סכום × ' + kk + ' = סכום כולל מע"מ' : 'הנוסחה: סכום כולל ÷ ' + kk + ' = סכום לפני מע"מ';
    if (a > 0) alToolUsed(mode);
    return { net: net, vat: vat, gross: gross, r: r };
  }
  document.querySelectorAll('.tl-seg button').forEach(function(b){
    b.addEventListener('click', function(){
      mode = b.getAttribute('data-mode');
      document.querySelectorAll('.tl-seg button').forEach(function(x){ var on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-selected', on); });
      $('vLbl').textContent = mode === 'add' ? 'סכום לפני מע"מ (₪)' : 'סכום כולל מע"מ (₪)';
      $('vMainLbl').textContent = mode === 'add' ? 'סכום כולל מע"מ' : 'סכום לפני מע"מ';
      calc(); amt.focus();
    });
  });
  amt.addEventListener('input', calc); rate.addEventListener('input', calc);
  $('vCopy').addEventListener('click', function(){
    var c = calc();
    alToolEvent('tool_copy'); alCopy('לפני מע"מ: ' + alMoney(c.net) + ' ₪\\nמע"מ (' + c.r + '%): ' + alMoney(c.vat) + ' ₪\\nכולל מע"מ: ' + alMoney(c.gross) + ' ₪', this);
  });
  calc();
})();`,
  cta: {
    eyebrow: "לעסקים שעובדים עם הרבה מספרים",
    title: "מחשבים מע\"מ ידנית כל יום?",
    text: "אם אתם מכינים הצעות מחיר, מעדכנים מחירונים או מעבירים מספרים בין אקסלים, אפשר שהמערכת תעשה את זה לבד. אנחנו בונים לעסקים מערכות ניהול לקוחות ומסמכים שמחשבות, שומרות ושולחות בלי עבודה ידנית.",
    links: [
      { href: "quote-generator.html", label: "מחולל הצעת מחיר חינם" },
      { href: "../demo/crm/", label: "להדגמה: מערכת CRM" },
    ],
    wa: "היי, השתמשתי במחשבון המע\"מ באתר ואשמח לשמוע על מערכת לעסק",
  },
  article: `
        <h2>איך מחשבים מע"מ?</h2>
        <p>מע"מ (מס ערך מוסף) בישראל עומד על <strong>18%</strong> מאז 1 בינואר 2025. יש שני חישובים שעושים כל הזמן, וכדאי להכיר את שניהם:</p>
        <ul>
          <li><strong>הוספת מע"מ:</strong> מכפילים את הסכום ב-1.18. מחיר של 1,000 ₪ לפני מע"מ הוא 1,180 ₪ כולל מע"מ, כשהמע"מ עצמו הוא 180 ₪.</li>
          <li><strong>הורדת מע"מ:</strong> מחלקים את הסכום הכולל ב-1.18. מסכום של 1,180 ₪ כולל מע"מ מקבלים 1,000 ₪ לפני מע"מ.</li>
        </ul>
        <p>הטעות הנפוצה היא להוריד מע"מ על ידי הכפלה ב-0.82, כלומר להוריד 18% מהסכום הכולל. זה נותן 967.60 ₪ במקום 1,000 ₪. המע"מ מחושב על הסכום שלפני המע"מ, ולכן כדי להוריד אותו מחלקים ולא מורידים אחוזים.</p>

        <h2>מתי מוסיפים מע"מ ומתי לא?</h2>
        <p><strong>עוסק מורשה</strong> גובה מע"מ על המכירות שלו ומעביר אותו לרשות המסים, ומקזז את המע"מ ששילם על הוצאות העסק. <strong>עוסק פטור</strong> לא גובה מע"מ מהלקוחות, ולכן המחיר שהוא נותן הוא המחיר הסופי. גם באילת, שהיא אזור סחר חופשי, רוב העסקאות המקומיות פטורות ממע"מ.</p>
        <p>כשאתם נותנים הצעת מחיר לעסק אחר, מקובל לכתוב את המחיר לפני מע"מ ולציין "+ מע"מ". מול לקוח פרטי עדיף לכתוב את המחיר הסופי כולל מע"מ, כדי שלא יופתע בתשלום.</p>

        <h2>טבלת עזר: סכומים נפוצים</h2>
        <div class="compare-wrap">
        <table class="compare-table">
          <thead><tr><th>לפני מע"מ</th><th>מע"מ 18%</th><th>כולל מע"מ</th></tr></thead>
          <tbody>
            <tr><td>100 ₪</td><td>18 ₪</td><td>118 ₪</td></tr>
            <tr><td>500 ₪</td><td>90 ₪</td><td>590 ₪</td></tr>
            <tr><td>1,000 ₪</td><td>180 ₪</td><td>1,180 ₪</td></tr>
            <tr><td>5,000 ₪</td><td>900 ₪</td><td>5,900 ₪</td></tr>
            <tr><td>10,000 ₪</td><td>1,800 ₪</td><td>11,800 ₪</td></tr>
          </tbody>
        </table>
        </div>
        <p class="tl-disclaimer">המחשבון נועד לחישוב מהיר ואינו מחליף ייעוץ של רואה חשבון או יועץ מס.</p>`,
  faqTitle: "שאלות על חישוב מע\"מ",
  faq: [
    ["כמה מע\"מ יש בישראל?", "שיעור המע\"מ בישראל הוא 18%, החל מ-1 בינואר 2025. לפני כן השיעור היה 17%."],
    ["איך מורידים מע\"מ מסכום כולל?", "מחלקים את הסכום הכולל ב-1.18. לדוגמה, 590 ₪ כולל מע\"מ חלקי 1.18 שווה 500 ₪ לפני מע\"מ, והמע\"מ הוא 90 ₪."],
    ["למה לא פשוט להוריד 18% מהסכום?", "כי המע\"מ מחושב על הסכום שלפני המע\"מ. הורדה של 18% מהסכום הכולל מורידה יותר מדי. הדרך הנכונה היא לחלק ב-1.18."],
    ["עוסק פטור צריך להוסיף מע\"מ?", "לא. עוסק פטור לא גובה מע\"מ מהלקוחות שלו, ולכן הוא לא מוסיף מע\"מ למחיר."],
    ["המחשבון שומר את הסכומים שאני מקליד?", "לא. החישוב נעשה בדפדפן שלכם בלבד, ושום סכום לא נשלח לשרת."],
  ],
};
