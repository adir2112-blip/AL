// Shared helpers for the free tools. GA4: tool_use (once per page view, on first real use)
// and tool_cta_click (CTA buttons under the tool).
(function () {
  var tool = document.body.getAttribute('data-tool') || 'unknown';
  var used = false;
  // Anonymous usage counter for the owner's dashboard: tool + action + a short code only,
  // never file names or anything the visitor typed. Files are never sent anywhere.
  var SB = 'https://iwixjlfbifsbxtyppvqb.supabase.co', SB_KEY = 'sb_publishable_iY-jr6JMmtFmyrS8QVQ5lA_qOKK9UrF';
  var ACTIONS = { tool_use: 'use', tool_download: 'download', tool_copy: 'copy', promo_view: 'promo_view', promo_click: 'promo_click', tool_cta_click: 'cta' };
  function device() {
    var ua = navigator.userAgent || '';
    if (/Android/i.test(ua)) return 'android';
    if (/iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && navigator.maxTouchPoints > 1)) return 'ios';
    return 'desktop';
  }
  window.alToolLog = function (name, detail) {
    var action = ACTIONS[name];
    if (!action || tool === 'index' || tool === 'unknown' || /^(localhost|127\.)/.test(location.hostname)) return;
    try {
      fetch(SB + '/rest/v1/rpc/log_tool_event', {
        method: 'POST', keepalive: true,
        headers: { 'Content-Type': 'application/json', apikey: SB_KEY, Authorization: 'Bearer ' + SB_KEY },
        body: JSON.stringify({ p_tool: tool, p_action: action, p_detail: detail ? String(detail) : null, p_device: device() })
      }).catch(function () {});
    } catch (e) {}
  };
  window.alToolUsed = function (action) {
    if (used) return;
    used = true;
    try { gtag('event', 'tool_use', { tool_name: tool, tool_action: action || 'use', page_path: location.pathname }); } catch (e) {}
    window.alToolLog('tool_use', action);
  };
  window.alToolEvent = function (name, params) {
    try { gtag('event', name, Object.assign({ tool_name: tool, page_path: location.pathname }, params || {})); } catch (e) {}
    var p = params || {};
    window.alToolLog(name, p.detail || p.action || p.format);
    // the tool did its job: offer one of our products (promo.js decides if/what to show)
    if ((name === 'tool_download' || name === 'tool_copy') && window.alPromo) window.alPromo.offer();
  };
  // copy text to clipboard, flash a "copied" note next to the button
  window.alCopy = function (text, btn) {
    function done() {
      if (!btn) return;
      var old = btn.textContent;
      btn.textContent = 'הועתק ✓';
      setTimeout(function () { btn.textContent = old; }, 1600);
    }
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(done, function () { fallback(); });
    } else fallback();
    function fallback() {
      var ta = document.createElement('textarea');
      ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); done(); } catch (e) {}
      ta.remove();
    }
  };
  // Hebrew money format: 1,234.50
  window.alMoney = function (n, digits) {
    if (!isFinite(n)) n = 0;
    var d = digits == null ? 2 : digits;
    return n.toLocaleString('he-IL', { minimumFractionDigits: d, maximumFractionDigits: d });
  };
  // A click toward us (contact page, systems, a service page, our WhatsApp) from a tool page.
  // Only links that lead to OUR site or OUR number count: the tools also make wa.me links
  // for the visitor's own number, and those are not interest in us.
  var OUR_WA = '972509143496', NOT_INTENT = /^\/(index\.html)?$|^\/(blog|about|privacy|terms|accessibility)\.html$|^\/(blog|tools)\//;
  function intentOf(a) {
    var u;
    try { u = new URL(a.getAttribute('href'), location.href); } catch (e) { return ''; }
    if (/(^|\.)wa\.me$/.test(u.hostname) || /whatsapp\.com$/.test(u.hostname)) return u.pathname.indexOf(OUR_WA) >= 0 || u.search.indexOf(OUR_WA) >= 0 ? 'whatsapp' : '';
    if (/(^|\.)callio-ai\.com$/.test(u.hostname)) return 'callio';
    if (u.hostname !== location.hostname || NOT_INTENT.test(u.pathname)) return '';
    if (u.pathname === '/contact.html') return 'contact';
    if (u.pathname === '/systems.html') return 'systems';
    return /\.html$/.test(u.pathname) ? 'service' : '';
  }
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href]');
    if (!a) return;
    var code = intentOf(a);
    if (a.hasAttribute('data-cta')) {
      try { gtag('event', 'tool_cta_click', { tool_name: tool, page_path: location.pathname, cta: a.getAttribute('data-cta') }); } catch (e2) {}
    }
    if (code) window.alToolLog('tool_cta_click', code);
  });
})();
