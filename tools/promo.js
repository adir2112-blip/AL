// Offer shown AFTER a tool finished its job (download / copy). Never blocks the result.
// Shown at most once every 7 days per browser. Content depends on the device:
//   Android -> StopZkor on Google Play.
//   iPhone / desktop -> a short "we build this as a system for your business" card with a
//   name + phone form (27.12.2026). The lead goes to the site's contact endpoint
//   (al-contact-form -> public.leads, owner email + WhatsApp). After a sent lead the card
//   never shows again in that browser.
// GA4: promo_view, promo_click, promo_close, generate_lead.
(function () {
  var KEY = 'al_promo_seen', DAYS = 7, SENT = 'al_lead_sent';
  var LEAD_URL = 'https://iwixjlfbifsbxtyppvqb.supabase.co/functions/v1/al-contact-form';
  var PKG = 'com.azriasolutions.stopzkor';
  var IMG = '../assets/systems/stopzkor-app-summary-400.webp';
  var QR_LIB = 'https://cdnjs.cloudflare.com/ajax/libs/qrcode-generator/1.4.4/qrcode.min.js';
  var shown = false;

  function device() {
    var ua = navigator.userAgent || '';
    if (/Android/i.test(ua)) return 'android';
    if (/iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && navigator.maxTouchPoints > 1)) return 'ios';
    return 'desktop';
  }
  function tool() { return document.body.getAttribute('data-tool') || 'tools'; }
  function playUrl() {
    var ref = 'utm_source=al-systems&utm_medium=free-tools&utm_campaign=' + tool();
    return 'https://play.google.com/store/apps/details?id=' + PKG + '&referrer=' + encodeURIComponent(ref);
  }
  function siteUrl(hash) {
    return 'https://stopzkor.co.il/?utm_source=al-systems&utm_medium=free-tools&utm_campaign=' + tool() + (hash || '');
  }
  function recentlySeen() {
    try { var t = +localStorage.getItem(KEY); return t && Date.now() - t < DAYS * 864e5; } catch (e) { return false; }
  }
  function markSeen() { try { localStorage.setItem(KEY, String(Date.now())); } catch (e) { /* show anyway */ } }
  function ev(name, p) {
    try { gtag('event', name, Object.assign({ promo: 'stopzkor', tool_name: tool(), device: device() }, p || {})); } catch (e) { /* analytics only */ }
    if (window.alToolLog) window.alToolLog(name, p && p.target);
  }

  function body(dev) {
    if (dev === 'android') return {
      title: 'מדברים הרבה בטלפון בשביל העבודה?',
      text: 'StopZkor מקליטה את השיחות שלכם באנדרואיד ומתמללת אותן, עם תקציר, פרטים חשובים לרישום ותזכורות. <b>60 הדקות הראשונות עלינו.</b>',
      cta: '<a class="btn btn-gold" data-pr="play" href="' + playUrl() + '" target="_blank" rel="noopener">להורדה מ-Google Play</a>',
    };
    if (dev === 'ios') return {
      title: 'StopZkor מגיעה בקרוב לאייפון',
      text: 'אפליקציה שמקליטה את שיחות העבודה ומתמללת אותן, עם תקציר, פרטים חשובים לרישום ותזכורות. כרגע היא זמינה באנדרואיד, והגרסה לאייפון בדרך.',
      cta: '<a class="btn btn-gold" data-pr="ios-signup" href="' + siteUrl('#signup') + '" target="_blank" rel="noopener">עדכנו אותי כשהיא יוצאת</a>',
    };
    return {
      title: 'מדברים הרבה בטלפון בשביל העבודה?',
      text: 'StopZkor מקליטה את השיחות שלכם באנדרואיד ומתמללת אותן, עם תקציר, פרטים חשובים לרישום ותזכורות. <b>60 הדקות הראשונות עלינו.</b> סרקו את הקוד עם הטלפון:',
      cta: '<div class="pr-qr" id="prQr" aria-label="קוד QR להורדת StopZkor"></div><div class="pr-links"><a class="btn btn-gold" data-pr="play" href="' + playUrl() + '" target="_blank" rel="noopener">פתיחה ב-Google Play</a><a class="pr-site" data-pr="site" href="' + siteUrl() + '" target="_blank" rel="noopener">לאתר StopZkor ←</a></div>',
    };
  }

  function close(how) {
    var el = document.getElementById('alPromo'); if (!el) return;
    el.classList.remove('in'); setTimeout(function () { el.remove(); }, 250);
    document.removeEventListener('keydown', onKey);
    if (how) ev('promo_close', { how: how });
  }
  function onKey(e) { if (e.key === 'Escape') close('esc'); }

  // ---- lead card (iPhone + desktop) ----
  var PDF = { h: 'מחתימים לקוחות על מסמכים?', t: 'אנחנו בונים לעסקים מערכת ששולחת ללקוח מסמך לחתימה בטלפון, ומחזירה אליכם את המסמך החתום, שמור ומסודר לפי לקוח.' };
  var LEADS = { h: 'מקבלים פניות מלקוחות בוואטסאפ?', t: 'אנחנו בונים לעסקים מערכת לניהול לידים: כל פנייה נשמרת, יש תזכורת לחזור, ואף לקוח לא נופל בין הכיסאות.' };
  var PITCH = {
    'quote-generator': { h: 'שולחים הצעות מחיר כל שבוע?', t: 'אנחנו בונים לעסקים מערכת שבה הצעת המחיר נוצרת בקליק, נשלחת ללקוח לאישור ונשמרת יחד עם כל הלקוחות במקום אחד.' },
    'work-hours-calculator': { h: 'מנהלים עובדים במשמרות?', t: 'אנחנו בונים לעסקים מערכת לסידור עבודה ונוכחות: העובדים מדווחים שעות בטלפון, והסיכום לשכר יוצא לבד.' },
    'vat-calculator': { h: 'מנהלים את העסק באקסל ובפתקים?', t: 'אנחנו בונים לעסקים מערכת שמרכזת לקוחות, הצעות מחיר ותשלומים במקום אחד, ומחשבת הכל לבד.' },
    'pdf-editor': PDF, 'merge-pdf': PDF, 'split-pdf': PDF, 'image-to-pdf': PDF, 'pdf-to-image': PDF,
    'whatsapp-link-generator': LEADS, 'digital-business-card': LEADS, 'barcode-generator': LEADS
  };
  function leadSent() { try { return !!localStorage.getItem(SENT); } catch (e) { return false; } }

  function showLead(dev) {
    var p = PITCH[tool()] || LEADS;
    var el = document.createElement('aside');
    el.id = 'alPromo'; el.className = 'pr-card pr-lead pr-' + dev;
    el.setAttribute('role', 'dialog'); el.setAttribute('aria-labelledby', 'prTitle');
    el.innerHTML =
      '<button type="button" class="pr-x" aria-label="סגירה">×</button>' +
      '<p class="pr-done">✓ הקובץ שלכם מוכן</p>' +
      '<div class="pr-body"><span class="pr-brand">A.L Systems</span><h3 id="prTitle">' + p.h + '</h3><p>' + p.t + ' רוצים לשמוע איך זה ייראה אצלכם?</p>' +
      '<form class="pr-form" novalidate>' +
        '<input type="text" name="website" tabindex="-1" autocomplete="off" class="pr-hp" aria-hidden="true">' +
        '<div class="pr-row"><input name="name" type="text" required maxlength="120" autocomplete="name" placeholder="שם" aria-label="שם">' +
        '<input name="phone" type="tel" required maxlength="30" autocomplete="tel" inputmode="tel" placeholder="טלפון" aria-label="טלפון"></div>' +
        '<label class="pr-consent"><input type="checkbox" name="consent"> אשמח לקבל מדי פעם עדכונים והצעות מ-A.L Systems</label>' +
        '<button type="submit" class="btn btn-gold">חזרו אליי</button>' +
        '<p class="pr-note">נחזור אליכם בטלפון או בוואטסאפ, בלי התחייבות. <a href="../privacy.html" target="_blank" rel="noopener">פרטיות</a></p>' +
        '<p class="pr-msg" role="status" aria-live="polite"></p>' +
      '</form></div>';
    document.body.appendChild(el);
    requestAnimationFrame(function () { el.classList.add('in'); });
    el.querySelector('.pr-x').addEventListener('click', function () { close('x'); });
    document.addEventListener('keydown', onKey);
    var f = el.querySelector('form'), msg = el.querySelector('.pr-msg'), btn = f.querySelector('button');
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      var name = f.name.value.trim(), phone = f.phone.value.trim();
      if (!name || phone.replace(/\D/g, '').length < 9) { msg.textContent = 'נא למלא שם ומספר טלפון.'; msg.className = 'pr-msg err'; return; }
      btn.disabled = true; msg.textContent = 'שולח...'; msg.className = 'pr-msg';
      fetch(LEAD_URL, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name, phone: phone, website: f.website.value,
          message: 'השאיר/ה פרטים אחרי שימוש בכלי החינמי: ' + tool() + ' (' + p.h + ')',
          marketing_consent: f.consent.checked, source: 'contact', page_path: location.pathname,
          attribution: window.alAttribution ? window.alAttribution() : null
        })
      }).then(function (r) { return r.json().then(function (d) { if (!r.ok || !d.ok) throw 0; }); }).then(function () {
        try { localStorage.setItem(SENT, String(Date.now())); } catch (e2) {}
        ev('promo_click', { target: 'lead-submit' });
        try { gtag('event', 'generate_lead', { lead_source: 'free-tool', tool_name: tool(), device: dev }); } catch (e3) {}
        el.querySelector('.pr-body').innerHTML = '<span class="pr-brand">A.L Systems</span><h3>תודה, ' + name.replace(/[<>&"]/g, '') + '!</h3><p>קיבלנו את הפרטים ונחזור אליכם בקרוב.</p>';
        setTimeout(function () { close(); }, 6000);
      }).catch(function () {
        btn.disabled = false; msg.className = 'pr-msg err';
        msg.innerHTML = 'משהו השתבש בשליחה. אפשר לנסות שוב, או <a href="https://wa.me/972509143496" target="_blank" rel="noopener">לכתוב לנו בוואטסאפ</a>.';
      });
    });
    markSeen(); ev('promo_view', { target: 'lead' });
  }

  function show() {
    var dev = device();
    if (dev !== 'android') { if (!leadSent()) showLead(dev); return; }
    var b = body(dev);
    var el = document.createElement('aside');
    el.id = 'alPromo'; el.className = 'pr-card pr-' + dev;
    el.setAttribute('role', 'dialog'); el.setAttribute('aria-labelledby', 'prTitle');
    el.innerHTML =
      '<button type="button" class="pr-x" aria-label="סגירה">×</button>' +
      '<p class="pr-done">✓ הקובץ שלכם מוכן</p>' +
      '<div class="pr-main">' +
        '<img class="pr-img" src="' + IMG + '" alt="מסך סיכום שיחה באפליקציית StopZkor" width="400" height="832" loading="lazy">' +
        '<div class="pr-body"><span class="pr-brand">StopZkor</span><h3 id="prTitle">' + b.title + '</h3><p>' + b.text + '</p>' + b.cta + '</div>' +
      '</div>';
    document.body.appendChild(el);
    requestAnimationFrame(function () { el.classList.add('in'); });
    el.querySelector('.pr-x').addEventListener('click', function () { close('x'); });
    el.addEventListener('click', function (e) {
      var a = e.target.closest('[data-pr]'); if (!a) return;
      ev('promo_click', { target: a.getAttribute('data-pr') });
      setTimeout(function () { close(); }, 300);
    });
    document.addEventListener('keydown', onKey);
    if (dev === 'desktop') {
      var draw = function () {
        try { var q = qrcode(0, 'M'); q.addData(playUrl()); q.make(); document.getElementById('prQr').innerHTML = q.createSvgTag({ cellSize: 4, margin: 1, scalable: true }); } catch (e) { /* buttons still work */ }
      };
      if (window.qrcode) draw();
      else { var s = document.createElement('script'); s.src = QR_LIB; s.onload = draw; document.head.appendChild(s); }
    }
    markSeen(); ev('promo_view');
  }

  // Called by tools.js after a successful download/copy.
  window.alPromo = {
    offer: function () {
      if (shown || recentlySeen()) return;
      shown = true;
      setTimeout(show, 900); // let the download/print dialog finish first
    },
    // for testing: alPromo.preview('android'|'ios'|'desktop')
    preview: function (dev) { var d = device; if (dev) device = function () { return dev; }; show(); device = d; },
  };
})();
