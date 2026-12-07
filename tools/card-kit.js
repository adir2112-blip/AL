// Digital business card: the whole card lives in the link (#1<base64>), nothing is stored on a server.
// Shared by the builder (digital-business-card.html) and the viewer (card.html).
(function () {
  var F = ['n', 't', 'b', 'p', 'w', 'e', 's', 'a', 'i', 'f', 'l', 'k', 'd', 'c'];
  var MAX = { n: 40, t: 40, b: 40, a: 80, d: 160 };
  var COLORS = ['#b7862c', '#1c6fd1', '#0b8f6e', '#6741d9', '#d63a3a', '#1c2333', '#c2255c', '#0c8599'];
  var VIEW = 'https://al-systems.co.il/tools/card.html';
  var EMAIL = /^[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}$/;
  var HANDLE = /^[A-Za-z0-9._]{1,30}$/;
  var PATH = /^[A-Za-z0-9._\-\/?=&%]{1,80}$/;

  function clean(v, max) { return String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, max || 80); }
  function b64e(s) { return btoa(unescape(encodeURIComponent(s))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
  function b64d(s) { s = s.replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; return decodeURIComponent(escape(atob(s))); }

  // phone -> international digits (972501234567), '' when empty, null when invalid
  function phone(raw) {
    var d = String(raw || '').replace(/[^0-9+]/g, '');
    if (!d) return '';
    if (d.indexOf('+') === 0) d = d.slice(1);
    else if (d.indexOf('00') === 0) d = d.slice(2);
    else if (d.indexOf('0') === 0) d = '972' + d.slice(1);
    d = d.replace(/\+/g, '');
    if (d.indexOf('9720') === 0) d = '972' + d.slice(4);
    if (d.length < 9 || d.length > 15) return null;
    if (d.indexOf('972') === 0 && (d.length < 11 || d.length > 12)) return null;
    return d;
  }
  function phoneShow(d) {
    if (/^972\d{8,9}$/.test(d)) {
      var l = '0' + d.slice(3);
      return l.length === 10 ? l.slice(0, 3) + '-' + l.slice(3) : l.slice(0, 2) + '-' + l.slice(2);
    }
    return '+' + d;
  }
  // website -> stored without "https://"; null when invalid
  function site(raw) {
    var v = clean(raw, 100); if (!v) return '';
    var u = siteUrl(v); if (!u) return null;
    return u.href.replace(/^https:\/\//, '').replace(/\/$/, '');
  }
  function siteUrl(v) {
    if (!v) return null;
    try {
      var u = new URL(/^https?:\/\//i.test(v) ? v : 'https://' + v);
      if (!/^https?:$/.test(u.protocol) || u.hostname.indexOf('.') < 1 || u.username || u.password) return null;
      return u;
    } catch (e) { return null; }
  }
  function handle(raw, host) {
    var v = clean(raw, 120); if (!v) return '';
    var m = v.match(new RegExp(host + '\\.com/@?([A-Za-z0-9._]+)', 'i'));
    v = (m ? m[1] : v).replace(/^@/, '');
    return HANDLE.test(v) ? v : null;
  }
  // facebook / linkedin: keep the path after the domain (host is fixed when the link is built)
  function path(raw, re, plainPrefix) {
    var v = clean(raw, 160); if (!v) return '';
    var m = v.match(re);
    var h = v.replace(/^@/, '');
    v = m ? m[1] : /^[A-Za-z0-9.\-_]+$/.test(h) ? plainPrefix + h : v;
    v = v.replace(/\/+$/, '');
    return PATH.test(v) ? v : null;
  }

  // raw form values -> { d: clean card, err: { field: true } }
  function normalize(raw) {
    var d = {}, err = {};
    d.n = clean(raw.n, MAX.n); d.t = clean(raw.t, MAX.t); d.b = clean(raw.b, MAX.b);
    var p = phone(raw.p); if (p === null) { err.p = 1; p = ''; } d.p = p;
    d.w = p && raw.w ? '1' : '';
    d.e = clean(raw.e, 80); if (d.e && !EMAIL.test(d.e)) { err.e = 1; d.e = ''; }
    var s = site(raw.s); if (s === null) { err.s = 1; s = ''; } d.s = s;
    d.a = clean(raw.a, MAX.a);
    var i = handle(raw.i, 'instagram'); if (i === null) { err.i = 1; i = ''; } d.i = i;
    var f = path(raw.f, /(?:facebook|fb)\.com\/(.+)$/i, ''); if (f === null) { err.f = 1; f = ''; } d.f = f;
    var l = path(raw.l, /linkedin\.com\/(.+)$/i, 'in/'); if (l === null) { err.l = 1; l = ''; } d.l = l;
    var k = handle(raw.k, 'tiktok'); if (k === null) { err.k = 1; k = ''; } d.k = k;
    d.d = clean(raw.d, MAX.d);
    d.c = String(Math.max(0, Math.min(COLORS.length - 1, parseInt(raw.c, 10) || 0)));
    return { d: d, err: err };
  }

  function encode(d) {
    var vals = F.map(function (k) { return clean(d[k], MAX[k] || 100); });
    if (vals[13] === '0') vals[13] = '';
    while (vals.length && !vals[vals.length - 1]) vals.pop();
    return '1' + b64e(vals.join('\n'));
  }
  function decode(h) {
    h = String(h || '').replace(/^#/, '');
    if (h.charAt(0) !== '1') return null;
    try {
      var parts = b64d(h.slice(1)).split('\n'), raw = {};
      F.forEach(function (k, i) { raw[k] = parts[i] || ''; });
      var d = normalize(raw).d;
      return d.n ? d : null;
    } catch (e) { return null; }
  }
  function link(d) { return VIEW + '#' + encode(d); }

  // the clickable rows of a card (every href is built here from validated parts)
  function rows(d) {
    var r = [], u;
    if (/^\d{9,15}$/.test(d.p)) {
      r.push({ ic: 'call', href: 'tel:+' + d.p, label: 'התקשרות', sub: phoneShow(d.p), ltr: 1 });
      if (d.w) r.push({ ic: 'wa', href: 'https://wa.me/' + d.p, label: 'וואטסאפ', sub: 'שליחת הודעה', ext: 1 });
    }
    if (EMAIL.test(d.e)) r.push({ ic: 'mail', href: 'mailto:' + d.e, label: 'אימייל', sub: d.e, ltr: 1 });
    if ((u = siteUrl(d.s))) r.push({ ic: 'web', href: u.href, label: 'אתר', sub: u.hostname.replace(/^www\./, ''), ltr: 1, ext: 1 });
    if (d.a) r.push({ ic: 'nav', href: 'https://waze.com/ul?navigate=yes&q=' + encodeURIComponent(d.a), label: 'ניווט עם Waze', sub: d.a, ext: 1 });
    if (HANDLE.test(d.i)) r.push({ ic: 'ig', href: 'https://www.instagram.com/' + d.i + '/', label: 'אינסטגרם', sub: '@' + d.i, ltr: 1, ext: 1 });
    if (PATH.test(d.f)) r.push({ ic: 'fb', href: 'https://www.facebook.com/' + d.f, label: 'פייסבוק', sub: 'לעמוד שלנו', ext: 1 });
    if (PATH.test(d.l)) r.push({ ic: 'li', href: 'https://www.linkedin.com/' + d.l, label: 'לינקדאין', sub: 'לפרופיל', ext: 1 });
    if (HANDLE.test(d.k)) r.push({ ic: 'tt', href: 'https://www.tiktok.com/@' + d.k, label: 'טיקטוק', sub: '@' + d.k, ltr: 1, ext: 1 });
    return r;
  }

  var IC = {
    call: '<path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8.1 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.9.6 2.8.7a2 2 0 0 1 1.7 2z"/>',
    wa: '<path d="M3.5 20.5l1.3-4.6A8.5 8.5 0 1 1 8.2 19.2z"/><path d="M9 8.6c.3 2.6 2.2 4.8 4.9 5.6l1.1-1.1 2 1-.4 1.6c-3.9.4-8.2-3.6-8.1-7.7l1.6-.5 1 2z"/>',
    mail: '<rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="M3.5 7l8.5 6 8.5-6"/>',
    web: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.8 3 2.8 15 0 18M12 3c-2.8 3-2.8 15 0 18"/>',
    nav: '<path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
    ig: '<rect x="3.5" y="3.5" width="17" height="17" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.2" cy="6.8" r=".6" fill="currentColor"/>',
    fb: '<path d="M14 8h2.5V4.5H14A4 4 0 0 0 10 8.5V11H7.5v3.5H10V21h3.5v-6.5H16l.5-3.5h-3V9a1 1 0 0 1 1-1z"/>',
    li: '<rect x="3.5" y="3.5" width="17" height="17" rx="3"/><path d="M8 10.5V16M8 7.8v.1M11.5 16v-5.5M11.5 13c0-1.6 1-2.5 2.3-2.5s2.2.9 2.2 2.5v3"/>',
    tt: '<path d="M14 4v10.5a3.5 3.5 0 1 1-3.5-3.5"/><path d="M14 4c.4 2.4 2 4 4.5 4.2"/>',
    save: '<circle cx="10" cy="8" r="3.5"/><path d="M3.5 19.5c.8-3.3 3.4-5 6.5-5 1.3 0 2.5.3 3.5.9M18 14v6M15 17h6"/>',
    share: '<circle cx="18" cy="5.5" r="2.5"/><circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="18.5" r="2.5"/><path d="M8.2 10.8l7.6-4.1M8.2 13.2l7.6 4.1"/>'
  };
  function icon(k) { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + IC[k] + '</svg>'; }
  function el(tag, cls, text) { var x = document.createElement(tag); if (cls) x.className = cls; if (text != null) x.textContent = text; return x; }
  function initials(n) {
    var w = String(n || '').split(' ').filter(Boolean);
    return ((w[0] || '').charAt(0) + (w.length > 1 ? w[w.length - 1].charAt(0) : '')).toUpperCase() || '?';
  }

  // Draws the card into host. opts: { heading: 'h1'|'h2', onSave(), onShare(), footer: bool }
  function render(host, d, opts) {
    opts = opts || {};
    host.innerHTML = '';
    host.classList.add('dc-card');
    host.style.setProperty('--dc', COLORS[+d.c] || COLORS[0]);
    host.appendChild(el('div', 'dc-band'));
    host.appendChild(el('div', 'dc-av', initials(d.n)));
    host.appendChild(el(opts.heading || 'h2', 'dc-name', d.n));
    if (d.t) host.appendChild(el('p', 'dc-role', d.t));
    if (d.b) host.appendChild(el('p', 'dc-biz', d.b));
    if (d.d) host.appendChild(el('p', 'dc-about', d.d));
    var list = el('div', 'dc-rows');
    rows(d).forEach(function (r) {
      var a = el('a', 'dc-row'); a.href = r.href;
      if (r.ext) { a.target = '_blank'; a.rel = 'noopener nofollow'; }
      var ic = el('span', 'dc-ic dc-ic-' + r.ic); ic.innerHTML = icon(r.ic);
      var tx = el('span', 'dc-tx'); tx.appendChild(el('b', null, r.label));
      var sub = el('small', null, r.sub); if (r.ltr) sub.dir = 'ltr'; tx.appendChild(sub);
      a.appendChild(ic); a.appendChild(tx); list.appendChild(a);
    });
    host.appendChild(list);
    var btns = el('div', 'dc-btns');
    var save = el('button', 'dc-btn'); save.type = 'button'; save.innerHTML = icon('save'); save.appendChild(document.createTextNode('שמירה באנשי הקשר'));
    save.addEventListener('click', function () { downloadVcf(d); if (opts.onSave) opts.onSave(); });
    var share = el('button', 'dc-btn alt'); share.type = 'button'; share.innerHTML = icon('share'); share.appendChild(document.createTextNode('שיתוף הכרטיס'));
    share.addEventListener('click', function () { shareCard(d, share); if (opts.onShare) opts.onShare(); });
    btns.appendChild(save); btns.appendChild(share); host.appendChild(btns);
    if (opts.footer) {
      var f = el('p', 'dc-foot');
      f.appendChild(document.createTextNode('כרטיס ביקור דיגיטלי חינמי · '));
      var a2 = el('a', null, 'ליצירת כרטיס משלכם'); a2.href = 'digital-business-card.html?ref=card'; f.appendChild(a2);
      host.appendChild(f);
    }
  }

  function vcard(d) {
    function e(s) { return String(s).replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/([,;])/g, '\\$1'); }
    var w = d.n.split(' ').filter(Boolean), first = w[0] || '', last = w.slice(1).join(' '), u;
    var L = ['BEGIN:VCARD', 'VERSION:3.0', 'N:' + e(last) + ';' + e(first) + ';;;', 'FN:' + e(d.n)];
    if (d.b) L.push('ORG:' + e(d.b));
    if (d.t) L.push('TITLE:' + e(d.t));
    if (d.p) L.push('TEL;TYPE=CELL:+' + d.p);
    if (d.e) L.push('EMAIL;TYPE=INTERNET:' + d.e);
    if ((u = siteUrl(d.s))) L.push('URL:' + u.href);
    if (d.a) L.push('ADR;TYPE=WORK:;;' + e(d.a) + ';;;;');
    if (d.i) L.push('X-SOCIALPROFILE;TYPE=instagram:https://www.instagram.com/' + d.i + '/');
    if (d.f) L.push('X-SOCIALPROFILE;TYPE=facebook:https://www.facebook.com/' + d.f);
    if (d.l) L.push('X-SOCIALPROFILE;TYPE=linkedin:https://www.linkedin.com/' + d.l);
    if (d.k) L.push('X-SOCIALPROFILE;TYPE=tiktok:https://www.tiktok.com/@' + d.k);
    if (d.d) L.push('NOTE:' + e(d.d));
    L.push('END:VCARD');
    return L.join('\r\n');
  }
  function fileName(d, ext) { return (clean(d.n, 40).replace(/[\\\/:*?"<>|]/g, '') || 'contact') + '.' + ext; }
  function downloadVcf(d) {
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([vcard(d)], { type: 'text/vcard;charset=utf-8' }));
    a.download = fileName(d, 'vcf'); document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 8000);
  }
  function shareCard(d, btn) {
    var url = link(d);
    if (navigator.share) { navigator.share({ title: d.n, text: d.n + (d.b ? ' · ' + d.b : ''), url: url }).catch(function () {}); return; }
    if (window.alCopy) return window.alCopy(url, btn);
    try { navigator.clipboard.writeText(url); } catch (e) {}
  }
  // text for a QR that holds the contact itself (UTF-8 bytes as a binary string for qrcode-generator)
  function utf8(s) { return unescape(encodeURIComponent(s)); }

  window.alCard = {
    COLORS: COLORS, normalize: normalize, encode: encode, decode: decode, link: link, render: render,
    vcard: vcard, downloadVcf: downloadVcf, phoneShow: phoneShow, fileName: fileName, utf8: utf8, icon: icon
  };
})();
