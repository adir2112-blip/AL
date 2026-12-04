// Shared helpers for the free tools. GA4: tool_use (once per page view, on first real use)
// and tool_cta_click (CTA buttons under the tool).
(function () {
  var tool = document.body.getAttribute('data-tool') || 'unknown';
  var used = false;
  window.alToolUsed = function (action) {
    if (used) return;
    used = true;
    try { gtag('event', 'tool_use', { tool_name: tool, tool_action: action || 'use', page_path: location.pathname }); } catch (e) {}
  };
  window.alToolEvent = function (name, params) {
    try { gtag('event', name, Object.assign({ tool_name: tool, page_path: location.pathname }, params || {})); } catch (e) {}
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
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('[data-cta]');
    if (a) window.alToolEvent('tool_cta_click', { cta: a.getAttribute('data-cta') });
  });
})();
