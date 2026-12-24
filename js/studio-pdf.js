/* AL Studio: PDF editor (fill text, date, check marks, hand signature).
   Runs entirely in the browser: the file is never uploaded anywhere.
   Positions are fractions of the page (x, y from the top-left), so they map
   straight onto the PDF page on export. Text is drawn on a canvas and embedded
   as an image, so Hebrew comes out right-to-left exactly as on screen. */
(function () {
  var PDFJS = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js';
  var PDFJS_WORKER = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
  var PDFLIB = 'https://cdnjs.cloudflare.com/ajax/libs/pdf-lib/1.17.1/pdf-lib.min.js';
  var SIG_KEY = 'al.studio.signature';      // old single signature (read once, migrated)
  var SIGS_KEY = 'al.studio.signatures';    // saved signatures, newest first
  var SIGS_MAX = 4;

  function loadScript(src) {
    return new Promise(function (ok, bad) {
      if (document.querySelector('script[src="' + src + '"]')) return ok();
      var s = document.createElement('script'); s.src = src; s.onload = ok;
      s.onerror = function () { bad(new Error('טעינת ספרייה נכשלה')); };
      document.head.appendChild(s);
    });
  }
  function uid() { return Math.random().toString(36).slice(2, 9); }
  function today() { return new Date().toLocaleDateString('he-IL'); }
  function getSigs() {
    try {
      var list = JSON.parse(localStorage.getItem(SIGS_KEY) || '[]');
      if (!Array.isArray(list)) list = [];
      var old = localStorage.getItem(SIG_KEY);
      if (old) { if (list.indexOf(old) < 0) list.unshift(old); localStorage.removeItem(SIG_KEY); localStorage.setItem(SIGS_KEY, JSON.stringify(list.slice(0, SIGS_MAX))); }
      return list.filter(function (v) { return typeof v === 'string' && v.indexOf('data:image/') === 0; }).slice(0, SIGS_MAX);
    } catch (e) { return []; }
  }
  function setSigs(list) { try { localStorage.setItem(SIGS_KEY, JSON.stringify(list)); } catch (e) { /* convenience only */ } }

  function mount(root, opts) {
    opts = opts || {};
    var emit = function (n, d) { try { opts.onEvent && opts.onEvent(n, d || {}); } catch (e) { /* analytics only */ } };
    var st = { name: '', bytes: null, pages: [], items: [], tool: 'none', sel: null, size: 25, color: '#1c2033', sigs: getSigs(), sig: '', busy: '', ready: null, readyKey: '', zoom: 1 };
    var IOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    st.sig = st.sigs[0] || '';

    root.innerHTML =
      '<div class="pe">' +
        '<label class="pe-drop" id="peDrop"><input type="file" id="peFile" accept="application/pdf,.pdf" hidden>' +
          '<b>בחירת קובץ PDF</b><span>או גוררים את הקובץ לכאן. הקובץ נשאר במחשב ולא נשלח לשום מקום.</span><span class="btn btn-gold">בחירת קובץ</span></label>' +
        '<div class="pe-bar pe-hide" id="peBar">' +
          '<strong class="pe-name" id="peName"></strong>' +
          '<div class="pe-tools" id="peTools">' +
            '<button type="button" data-t="text">✍️ טקסט</button>' +
            '<button type="button" data-t="date">📅 תאריך</button>' +
            '<button type="button" data-t="check">✓ סימון</button>' +
            '<button type="button" data-t="sign">🖊 חתימה</button>' +
            '<button type="button" class="pe-ghost" id="peSigEdit"></button>' +
          '</div>' +
          '<label class="pe-lbl">גודל <input type="number" id="peSize" min="6" max="120" value="25"></label>' +
          '<label class="pe-lbl">צבע <input type="color" id="peColor" value="#1c2033"></label>' +
          '<span class="pe-lbl pe-zoom" title="תקריב לדף">🔍 <button type="button" class="pe-zb" id="peZo" aria-label="הקטנת תצוגה">−</button><span id="peZv">100%</span><button type="button" class="pe-zb" id="peZi" aria-label="הגדלת תצוגה">+</button></span>' +
          '<span class="pe-sp"></span>' +
          '<button type="button" class="btn btn-ghost pe-small" id="peOther">קובץ אחר</button>' +
          '<button type="button" class="btn btn-gold pe-small" id="peSave">⬇ הורדת PDF</button>' +
          '<div class="pe-sigs pe-hide" id="peSigs"></div>' +
        '</div>' +
        '<p class="pe-hint pe-hide" id="peHint"></p>' +
        '<p class="pe-err" id="peErr"></p>' +
        '<p class="pe-rv pe-hide" id="peRv"><span>הכלי עזר לך? נשמח מאוד לדירוג קצר בגוגל ⭐</span> <a class="pe-rvgo" id="peRvGo" href="#" target="_blank" rel="noopener">לדרג</a><button type="button" class="pe-rvx" id="peRvX" aria-label="סגירה" title="סגירה">✕</button></p>' +
        '<div class="pe-pages" id="pePages"></div>' +
        '<div class="pe-modal pe-hide" id="pePad"><div class="pe-pad">' +
          '<b>חתימה ביד</b><small>חותמים עם העכבר, משטח המגע או האצבע בטלפון.</small>' +
          '<canvas id="peCanvas"></canvas>' +
          '<div class="pe-pad-row"><label class="pe-lbl">דיו <select id="peInk"><option value="#1a237e">כחול</option><option value="#111111">שחור</option></select></label>' +
          '<span class="pe-sp"></span><button type="button" class="btn btn-ghost pe-small" id="peClear">ניקוי</button>' +
          '<button type="button" class="btn btn-ghost pe-small" id="peCancel">ביטול</button>' +
          '<button type="button" class="btn btn-gold pe-small" id="peSigSave">שמירת חתימה</button></div>' +
        '</div></div>' +
      '</div>';

    function $(id) { return root.querySelector('#' + id); }
    function err(m) { $('peErr').textContent = m || ''; }
    function selItem() { return st.items.filter(function (i) { return i.id === st.sel; })[0]; }

    function paintBar() {
      var has = st.pages.length > 0;
      $('peDrop').classList.toggle('pe-hide', has);
      $('peBar').classList.toggle('pe-hide', !has);
      $('peHint').classList.toggle('pe-hide', !has);
      $('peName').textContent = '📄 ' + st.name;
      $('peSigEdit').textContent = st.sigs.length ? '+ חתימה חדשה' : 'יצירת חתימה';
      $('peSigEdit').classList.toggle('pe-hide', st.tool === 'sign' && st.sigs.length > 0);
      paintSigs();
      root.querySelectorAll('#peTools [data-t]').forEach(function (b) { b.classList.toggle('on', b.dataset.t === st.tool); });
      var s = selItem();
      var isImg = !!(s && s.kind === 'image');
      $('peSize').min = isImg ? 5 : 6; $('peSize').max = isImg ? 95 : 120;
      $('peSize').value = isImg ? Math.round(s.w * 100) : s && s.kind === 'text' ? s.size : st.size;
      $('peColor').value = s && s.kind === 'text' ? s.color : st.color;
      $('peHint').textContent = st.tool === 'none' ? 'בוחרים כלי ולוחצים על המקום בדף. אפשר לגרור כל פריט ולמחוק עם ✕.'
        : (st.tool === 'sign' && !st.sig) ? 'קודם יוצרים חתימה: לחצו "יצירת חתימה".'
        : st.tool === 'sign' ? 'בוחרים חתימה מהרשימה ולוחצים על המקום בדף. 🗑 מוחק חתימה שמורה.' : 'לחצו על המקום בדף שבו להוסיף.';
      if (isReady()) $('peHint').textContent = 'הקובץ מוכן. לחצו "שמירה לטלפון" ובחרו "שמירה בקבצים" (או שלחו בוואטסאפ/מייל).';
      $('peSave').disabled = !!st.busy;
      $('peSave').textContent = st.busy || (isReady() ? '📲 שמירה לטלפון' : '⬇ הורדת PDF');
    }

    // ---------- iPhone/iPad delivery ----------
    function stateKey() { return st.name + '|' + JSON.stringify(st.items); }
    function isReady() { return !!st.ready && st.readyKey === stateKey(); }
    function openBlob(file) {
      var u = URL.createObjectURL(file);
      var w = window.open(u, '_blank');
      if (!w) location.href = u;
    }
    // ---------- one gentle Google review ask, after a successful save (same ask for everyone) ----------
    var RV_KEY = 'al.pdf.review', RV_SAVES = 'al.pdf.saves';
    function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
    function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* ignore */ } }
    function maybeAskReview() {
      if (!opts.reviewUrl || lsGet(RV_KEY)) return;
      var saves = (Number(lsGet(RV_SAVES)) || 0) + 1; lsSet(RV_SAVES, String(saves));
      if (st.pages.length < 3 && saves < 2) return;
      $('peRvGo').href = opts.reviewUrl;
      $('peRv').classList.remove('pe-hide');
      emit('review', { action: 'shown' });
    }
    function closeReview(action) { lsSet(RV_KEY, action); $('peRv').classList.add('pe-hide'); emit('review', { action: action }); }
    $('peRvGo').addEventListener('click', function () { closeReview('click'); });
    $('peRvX').addEventListener('click', function () { closeReview('closed'); });

    function deliver(file) {
      maybeAskReview();
      if (navigator.canShare && navigator.share && navigator.canShare({ files: [file] })) {
        navigator.share({ files: [file], title: file.name }).catch(function (e) {
          if (e && e.name !== 'AbortError') openBlob(file);
        });
      } else {
        openBlob(file);
      }
    }

    // ---------- saved signatures ----------
    function paintSigs() {
      var box = $('peSigs');
      box.classList.toggle('pe-hide', !(st.pages.length && st.tool === 'sign' && st.sigs.length));
      box.innerHTML = '<span class="pe-sg-lbl">החתימות שלי:</span>' + st.sigs.map(function (v, i) {
        return '<span class="pe-sg' + (v === st.sig ? ' on' : '') + '" data-i="' + i + '" role="button" tabindex="0" title="שימוש בחתימה הזו">' +
          '<img src="' + v + '" alt="חתימה ' + (i + 1) + '"><button type="button" class="pe-sg-del" data-del="' + i + '" title="מחיקת החתימה השמורה" aria-label="מחיקת החתימה השמורה">🗑</button></span>';
      }).join('') + '<button type="button" class="pe-sg-new" id="peSigNew">+ חתימה חדשה</button>';
    }
    function useSig(i) { st.sig = st.sigs[i] || ''; paintBar(); }
    function delSig(i) {
      var v = st.sigs[i]; st.sigs.splice(i, 1); setSigs(st.sigs);
      if (st.sig === v) st.sig = st.sigs[0] || '';
      paintBar();
    }

    // ---------- pages ----------
    function renderPages() {
      $('pePages').innerHTML = st.pages.map(function (p, i) {
        return '<div class="pe-pw"><div class="pe-page" data-p="' + i + '" style="aspect-ratio:' + p.width + '/' + p.height + '">' +
          '<img class="pe-bg" src="' + p.url + '" alt="" draggable="false"></div><small>עמוד ' + (i + 1) + '</small></div>';
      }).join('');
      paintItems();
    }
    function pageEl(i) { return root.querySelector('.pe-page[data-p="' + i + '"]'); }
    function paintItems() {
      st.pages.forEach(function (p, i) {
        var el = pageEl(i); if (!el) return;
        el.classList.toggle('placing', st.tool !== 'none');
        var scale = el.clientWidth / p.width;
        el.querySelectorAll('.pe-item').forEach(function (n) {
          if (!st.items.some(function (it) { return it.id === n.dataset.id; })) n.remove();
        });
        st.items.filter(function (it) { return it.page === i; }).forEach(function (it) {
          var n = el.querySelector('.pe-item[data-id="' + it.id + '"]');
          if (!n) {
            n = document.createElement('div');
            n.className = 'pe-item ' + it.kind; n.dataset.id = it.id;
            n.innerHTML = it.kind === 'text'
              ? '<span class="pe-grip">⠿</span><input dir="auto" placeholder="הקלידו..."><button type="button" class="pe-x" title="מחיקה">✕</button><span class="pe-hd" title="גוררים כדי להגדיל או להקטין"></span>'
              : '<img alt="חתימה" draggable="false"><button type="button" class="pe-x" title="מחיקה">✕</button><span class="pe-hd" title="גוררים כדי להגדיל או להקטין"></span>' +
                '<span class="pe-zm"><button type="button" class="pe-zo" data-z="-1" title="הקטנה" aria-label="הקטנה">−</button><button type="button" class="pe-zo" data-z="1" title="הגדלה" aria-label="הגדלה">+</button></span>';
            el.appendChild(n);
            if (it.kind === 'text') { n.querySelector('input').value = it.text; if (!it.text) setTimeout(function () { n.querySelector('input').focus(); }, 0); }
            else n.querySelector('img').src = it.src;
          }
          n.classList.toggle('sel', st.sel === it.id);
          if (it.kind === 'text') {
            n.style.right = ((1 - it.x) * 100) + '%'; n.style.top = (it.y * 100) + '%';
            var inp = n.querySelector('input');
            inp.style.fontSize = (it.size * scale) + 'px'; inp.style.color = it.color; inp.style.height = (it.size * scale * 1.35) + 'px';
            inp.size = Math.max(4, it.text.length + 1);
          } else {
            n.style.left = (it.x * 100) + '%'; n.style.top = (it.y * 100) + '%'; n.style.width = (it.w * 100) + '%';
          }
        });
      });
    }

    function load(file) {
      err('');
      if (!file) return;
      if (!/pdf$/i.test(file.type) && !/\.pdf$/i.test(file.name)) { err('אפשר להעלות רק קובץ PDF'); return; }
      $('peHint').classList.remove('pe-hide'); $('peHint').textContent = 'טוען את הקובץ...';
      Promise.all([loadScript(PDFJS), loadScript(PDFLIB)]).then(function () {
        window.pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS_WORKER;
        return file.arrayBuffer();
      }).then(async function (buf) {
        var doc = await window.pdfjsLib.getDocument({ data: buf.slice(0), isEvalSupported: false }).promise; // CVE-2024-4367
        var out = [];
        for (var i = 1; i <= doc.numPages; i++) {
          var page = await doc.getPage(i);
          var base = page.getViewport({ scale: 1 });
          var vp = page.getViewport({ scale: 2 });
          var c = document.createElement('canvas'); c.width = vp.width; c.height = vp.height;
          await page.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
          out.push({ width: base.width, height: base.height, url: c.toDataURL('image/jpeg', 0.85) });
        }
        st.bytes = buf; st.pages = out; st.items = []; st.sel = null; st.tool = 'none';
        st.name = file.name.replace(/\.pdf$/i, '');
        renderPages(); paintBar(); emit('open', { pages: out.length });
      }).catch(function (e) {
        console.error(e);
        err('לא הצלחתי לפתוח את הקובץ. ייתכן שהוא מוגן בסיסמה או פגום.');
        paintBar();
      });
    }

    function place(page, x, y) {
      var id = uid();
      if (st.tool === 'text' || st.tool === 'date') st.items.push({ id: id, page: page, kind: 'text', x: x, y: y, text: st.tool === 'date' ? today() : '', size: st.size, color: st.color });
      else if (st.tool === 'check') st.items.push({ id: id, page: page, kind: 'text', x: x, y: y, text: '✓', size: st.size + 4, color: st.color });
      else if (st.tool === 'sign') {
        if (!st.sig) { openPad(); return; }
        var img = new Image();
        img.onload = function () {
          st.items.push({ id: id, page: page, kind: 'image', x: x, y: y, w: 0.25, src: st.sig, ratio: img.height / img.width });
          st.sel = id; st.tool = 'none'; paintItems(); paintBar();
        };
        img.src = st.sig; return;
      } else return;
      st.sel = id;
      if (st.tool !== 'text') st.tool = 'none';
      paintItems(); paintBar();
    }

    function frac(el, e) { var r = el.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height }; }

    $('pePages').addEventListener('pointerdown', function (e) {
      var pg = e.target.closest('.pe-page'); if (!pg) return;
      var p = Number(pg.dataset.p);
      var itemEl = e.target.closest('.pe-item');
      if (itemEl && e.target.closest('.pe-hd')) {
        // corner handle: drag to resize (text and V by font size, signature by width)
        e.preventDefault();
        var rit = st.items.filter(function (i) { return i.id === itemEl.dataset.id; })[0]; if (!rit) return;
        st.sel = rit.id; paintItems(); paintBar();
        var r0 = frac(pg, e), s0 = rit.size, w0 = rit.w, P = st.pages[p];
        var rmove = function (ev) {
          var q = frac(pg, ev);
          if (rit.kind === 'text') {
            // text is anchored on its right edge, handle sits bottom-left: left/down = bigger
            var d = ((r0.x - q.x) * P.width + (q.y - r0.y) * P.height) / 2;
            rit.size = Math.round(Math.min(120, Math.max(6, s0 + d * 0.5)));
          } else {
            rit.w = Math.min(0.95, Math.max(0.05, w0 + (q.x - r0.x)));
          }
          paintItems(); paintBar();
        };
        var rup = function () { window.removeEventListener('pointermove', rmove); window.removeEventListener('pointerup', rup); };
        window.addEventListener('pointermove', rmove); window.addEventListener('pointerup', rup);
        return;
      }
      if (itemEl) {
        if (e.target.closest('input,button')) { st.sel = itemEl.dataset.id; paintBar(); return; }
        e.preventDefault();
        var it = st.items.filter(function (i) { return i.id === itemEl.dataset.id; })[0];
        st.sel = it.id; paintItems(); paintBar();
        var start = frac(pg, e), ox = it.x, oy = it.y;
        var move = function (ev) {
          var q = frac(pg, ev);
          it.x = Math.min(1, Math.max(0, ox + q.x - start.x)); it.y = Math.min(1, Math.max(0, oy + q.y - start.y));
          paintItems();
        };
        var up = function () { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); };
        window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
        return;
      }
      if (st.tool === 'none') { st.sel = null; paintItems(); paintBar(); return; }
      var q = frac(pg, e);
      place(p, q.x, Math.max(0, q.y - (st.size * 1.35) / 2 / st.pages[p].height));
    });
    $('pePages').addEventListener('input', function (e) {
      var n = e.target.closest('.pe-item'); if (!n) return;
      var it = st.items.filter(function (i) { return i.id === n.dataset.id; })[0]; if (!it) return;
      if (it.kind === 'text') it.text = e.target.value; else it.w = Number(e.target.value);
      paintItems();
    });
    $('pePages').addEventListener('click', function (e) {
      var z = e.target.closest('.pe-zo');
      if (z) {
        // phone-friendly resize for a placed signature/picture: − / + buttons
        var zit = st.items.filter(function (i) { return i.id === z.closest('.pe-item').dataset.id; })[0];
        if (zit) { zit.w = Math.max(0.05, Math.min(0.95, zit.w * (z.dataset.z === '1' ? 1.15 : 1 / 1.15))); st.sel = zit.id; paintItems(); paintBar(); }
        return;
      }
      var x = e.target.closest('.pe-x'); if (!x) return;
      var id = x.closest('.pe-item').dataset.id;
      st.items = st.items.filter(function (i) { return i.id !== id; }); st.sel = null; paintItems(); paintBar();
    });
    window.addEventListener('resize', function () { if (st.pages.length) paintItems(); });

    $('peFile').addEventListener('change', function () { load(this.files[0]); this.value = ''; });
    var drop = $('peDrop');
    ['dragenter', 'dragover'].forEach(function (ev) { drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.add('over'); }); });
    ['dragleave', 'drop'].forEach(function (ev) { drop.addEventListener(ev, function (e) { e.preventDefault(); drop.classList.remove('over'); }); });
    drop.addEventListener('drop', function (e) { load(e.dataTransfer.files[0]); });

    $('peTools').addEventListener('click', function (e) {
      var b = e.target.closest('[data-t]'); if (!b) return;
      st.tool = st.tool === b.dataset.t ? 'none' : b.dataset.t; paintItems(); paintBar();
    });
    $('peSigEdit').addEventListener('click', openPad);
    $('peSigs').addEventListener('click', function (e) {
      var d = e.target.closest('[data-del]'); if (d) { e.stopPropagation(); delSig(Number(d.dataset.del)); return; }
      if (e.target.closest('#peSigNew')) { openPad(); return; }
      var g = e.target.closest('.pe-sg'); if (g) useSig(Number(g.dataset.i));
    });
    $('peSigs').addEventListener('keydown', function (e) {
      var g = e.target.closest('.pe-sg'); if (g && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); useSig(Number(g.dataset.i)); }
    });
    $('peSize').addEventListener('input', function () {
      var s = selItem();
      if (s && s.kind === 'image') { var pc = Number(this.value); if (pc) { s.w = Math.max(0.05, Math.min(0.95, pc / 100)); paintItems(); } return; }
      var v = Math.max(6, Math.min(120, Number(this.value) || 25));
      if (s && s.kind === 'text') s.size = v; else st.size = v; paintItems();
    });
    $('peColor').addEventListener('input', function () {
      var s = selItem(); if (s && s.kind === 'text') s.color = this.value; else st.color = this.value; paintItems();
    });
    // ---------- page zoom (view only; positions are fractions, so nothing moves) ----------
    function setZoom(z) {
      st.zoom = Math.max(0.5, Math.min(3, Math.round(z * 4) / 4));
      $('pePages').style.setProperty('--pez', st.zoom);
      $('pePages').classList.toggle('zoomed', st.zoom > 1);
      $('peZv').textContent = Math.round(st.zoom * 100) + '%';
      paintItems();
    }
    $('peZo').addEventListener('click', function () { setZoom(st.zoom - 0.25); });
    $('peZi').addEventListener('click', function () { setZoom(st.zoom + 0.25); });

    $('peOther').addEventListener('click', function () { st.pages = []; st.items = []; st.bytes = null; $('pePages').innerHTML = ''; err(''); paintBar(); });

    // ---------- signature pad ----------
    var cv = $('peCanvas'), inked = false;
    function openPad() {
      $('pePad').classList.remove('pe-hide');
      var dpr = window.devicePixelRatio || 1;
      cv.width = cv.clientWidth * dpr; cv.height = cv.clientHeight * dpr; inked = false;
    }
    function closePad() { $('pePad').classList.add('pe-hide'); }
    cv.addEventListener('pointerdown', function (e) {
      var ctx = cv.getContext('2d'), r = cv.getBoundingClientRect(), k = cv.width / r.width;
      try { cv.setPointerCapture(e.pointerId); } catch (x) { /* drawing works without it */ }
      ctx.strokeStyle = $('peInk').value; ctx.lineWidth = 2.6 * k; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.beginPath(); ctx.moveTo((e.clientX - r.left) * k, (e.clientY - r.top) * k); inked = true;
      var move = function (ev) {
        var co = ev.getCoalescedEvents ? ev.getCoalescedEvents() : [];
        (co.length ? co : [ev]).forEach(function (p) { ctx.lineTo((p.clientX - r.left) * k, (p.clientY - r.top) * k); });
        ctx.stroke();
      };
      var up = function () { cv.removeEventListener('pointermove', move); cv.removeEventListener('pointerup', up); };
      cv.addEventListener('pointermove', move); cv.addEventListener('pointerup', up);
    });
    $('peClear').addEventListener('click', function () { cv.getContext('2d').clearRect(0, 0, cv.width, cv.height); inked = false; });
    $('peCancel').addEventListener('click', closePad);
    $('pePad').addEventListener('click', function (e) { if (e.target === this) closePad(); });
    $('peSigSave').addEventListener('click', function () {
      if (!inked) return;
      // crop to the strokes so the signature has no empty margins
      var ctx = cv.getContext('2d'), d = ctx.getImageData(0, 0, cv.width, cv.height), W = d.width, H = d.height;
      var x0 = W, y0 = H, x1 = 0, y1 = 0;
      for (var y = 0; y < H; y++) for (var x = 0; x < W; x++) if (d.data[(y * W + x) * 4 + 3] > 0) {
        if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      }
      if (x1 <= x0) return;
      var pad = 6, out = document.createElement('canvas');
      out.width = x1 - x0 + pad * 2; out.height = y1 - y0 + pad * 2;
      out.getContext('2d').drawImage(cv, x0 - pad, y0 - pad, out.width, out.height, 0, 0, out.width, out.height);
      st.sig = out.toDataURL('image/png');
      st.sigs = [st.sig].concat(st.sigs.filter(function (v) { return v !== st.sig; })).slice(0, SIGS_MAX); setSigs(st.sigs);
      closePad(); st.tool = 'sign'; paintItems(); paintBar();
    });

    // ---------- export ----------
    $('peSave').addEventListener('click', async function () {
      if (!st.bytes) return;
      if (isReady()) { deliver(st.ready); return; }
      st.ready = null;
      st.busy = 'מכין את הקובץ...'; paintBar(); err('');
      try {
        try { await document.fonts.load('500 40px Heebo'); } catch (x) { /* falls back to Arial */ }
        var doc = await window.PDFLib.PDFDocument.load(st.bytes.slice(0), { ignoreEncryption: true });
        var pages = doc.getPages();
        for (var i = 0; i < st.items.length; i++) {
          var it = st.items[i], page = pages[it.page], info = st.pages[it.page];
          if (!page || !info) continue;
          var W = info.width, H = info.height;
          if (it.kind === 'image') {
            var png = await doc.embedPng(it.src), w = it.w * W, h = w * it.ratio;
            page.drawImage(png, { x: it.x * W, y: H - it.y * H - h, width: w, height: h });
          } else if (it.text.trim()) {
            var k = 6, c = document.createElement('canvas'), cx = c.getContext('2d');
            var font = '500 ' + (it.size * k) + 'px Heebo, Arial, sans-serif';
            cx.font = font;
            var tw = Math.ceil(cx.measureText(it.text).width) + 4 * k, th = Math.ceil(it.size * k * 1.35);
            c.width = tw; c.height = th;
            cx.font = font; cx.direction = 'rtl'; cx.textAlign = 'right'; cx.textBaseline = 'middle'; cx.fillStyle = it.color;
            cx.fillText(it.text, tw - 2 * k, th / 2);
            var tp = await doc.embedPng(c.toDataURL('image/png'));
            // x is the right edge of a text box (Hebrew grows to the left)
            page.drawImage(tp, { x: it.x * W - tw / k, y: H - it.y * H - th / k, width: tw / k, height: th / k });
          }
        }
        var bytes = await doc.save();
        var fname = (st.name || 'מסמך') + (opts.suffix == null ? ' - חתום' : opts.suffix) + '.pdf';
        emit('save', { items: st.items.length, pages: st.pages.length, signs: st.items.filter(function (x) { return x.kind === 'image'; }).length });
        if (IOS) {
          // iPhone/iPad Safari ignores a download started after async work (the tap "expires").
          // Keep the file and let the next tap open the share sheet ("Save to Files").
          st.ready = new File([bytes], fname, { type: 'application/pdf' });
          st.readyKey = stateKey();
        } else {
          var a = document.createElement('a');
          a.href = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
          a.download = fname;
          document.body.appendChild(a); a.click(); a.remove();
          setTimeout(function () { URL.revokeObjectURL(a.href); }, 5000);
          maybeAskReview();
        }
      } catch (e) {
        console.error(e); err('השמירה נכשלה. נסו שוב.');
      }
      st.busy = ''; paintBar();
    });

    paintBar();
  }

  window.ALStudioPdf = { mount: mount };
})();
