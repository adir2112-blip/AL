// Product offer shown AFTER a tool finished its job (download / copy). Never blocks the result.
// Shown at most once every 7 days per browser. Content depends on the device:
//   Android -> StopZkor on Google Play, iPhone -> StopZkor iPhone waitlist, desktop -> QR + Play link.
// GA4: promo_view, promo_click, promo_close.
(function () {
  var KEY = 'al_promo_seen', DAYS = 7;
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

  function show() {
    var dev = device(), b = body(dev);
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
