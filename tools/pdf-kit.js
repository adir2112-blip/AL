// Shared engine for the free PDF tools (merge, split, image to PDF).
// Everything runs in the browser: files are read with FileReader/arrayBuffer and never uploaded.
(function () {
  var PDFLIB = 'https://cdnjs.cloudflare.com/ajax/libs/pdf-lib/1.17.1/pdf-lib.min.js';
  var PDFJS = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js';
  var PDFJS_WORKER = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
  var JSZIP = 'https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js';
  var A4 = [595.28, 841.89];

  function loadScript(src) {
    return new Promise(function (ok, bad) {
      var ex = document.querySelector('script[src="' + src + '"]');
      if (ex) { if (ex.dataset.ok) return ok(); ex.addEventListener('load', ok); ex.addEventListener('error', bad); return; }
      var s = document.createElement('script'); s.src = src;
      s.onload = function () { s.dataset.ok = '1'; ok(); };
      s.onerror = function () { bad(new Error('lib')); };
      document.head.appendChild(s);
    });
  }
  function pdfLib() { return loadScript(PDFLIB).then(function () { return window.PDFLib; }); }
  function pdfJs() {
    return loadScript(PDFJS).then(function () { window.pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS_WORKER; return window.pdfjsLib; });
  }
  function zip() { return loadScript(JSZIP).then(function () { return window.JSZip; }); }

  function isPdf(f) { return /pdf$/i.test(f.type) || /\.pdf$/i.test(f.name); }
  function isImage(f) { return /^image\//i.test(f.type) || /\.(jpe?g|png|webp|gif|bmp|heic|heif)$/i.test(f.name); }
  function baseName(n) { return String(n || '').replace(/\.[^.]+$/, ''); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function kb(n) { return n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB'; }

  // "1-3, 5, 8-" -> [0,1,2,4,7,...] (0-based). Empty -> all pages. Returns null when invalid.
  function parseRanges(str, n) {
    str = String(str || '').trim();
    if (!str || /^(הכל|all)$/i.test(str)) return Array.from({ length: n }, function (_, i) { return i; });
    var out = [];
    var parts = str.split(/[,،;\s]+/).filter(Boolean);
    for (var i = 0; i < parts.length; i++) {
      var m = parts[i].match(/^(\d*)\s*[-–]\s*(\d*)$/), a, b;
      if (m) { a = m[1] ? +m[1] : 1; b = m[2] ? +m[2] : n; }
      else if (/^\d+$/.test(parts[i])) { a = b = +parts[i]; }
      else return null;
      if (a < 1 || b < a || a > n) return null;
      b = Math.min(b, n);
      for (var p = a; p <= b; p++) out.push(p - 1);
    }
    return out.length ? out : null;
  }

  // Any image -> JPEG bytes through a canvas (fixes phone EXIF rotation, handles webp/gif/bmp).
  function imageToJpeg(file, maxSide) {
    maxSide = maxSide || 3000;
    return new Promise(function (ok, bad) {
      var url = URL.createObjectURL(file), img = new Image();
      img.onload = function () {
        var w = img.naturalWidth, h = img.naturalHeight, k = Math.min(1, maxSide / Math.max(w, h));
        var c = document.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(h * k);
        var x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        c.toBlob(function (b) {
          if (!b) return bad(new Error('img'));
          b.arrayBuffer().then(function (buf) { ok({ bytes: buf, width: c.width, height: c.height, thumb: c.toDataURL('image/jpeg', 0.5) }); });
        }, 'image/jpeg', 0.9);
      };
      img.onerror = function () { URL.revokeObjectURL(url); bad(new Error('img')); };
      img.src = url;
    });
  }

  // Adds an image as a page. mode: 'a4' (fit inside A4 with margin, orientation follows the image) or 'fit' (page = image).
  async function addImagePage(doc, img, mode, marginPt) {
    var jpg = await doc.embedJpg(img.bytes);
    if (mode === 'fit') {
      // 96 dpi pixels -> 72 dpi points
      var pw = img.width * 0.75, ph = img.height * 0.75;
      var pg = doc.addPage([pw, ph]); pg.drawImage(jpg, { x: 0, y: 0, width: pw, height: ph }); return;
    }
    var land = img.width > img.height, W = land ? A4[1] : A4[0], H = land ? A4[0] : A4[1], m = marginPt == null ? 28 : marginPt;
    var s = Math.min((W - 2 * m) / img.width, (H - 2 * m) / img.height);
    var w = img.width * s, h = img.height * s;
    var page = doc.addPage([W, H]);
    page.drawImage(jpg, { x: (W - w) / 2, y: (H - h) / 2, width: w, height: h });
  }

  function download(bytes, name, type) {
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([bytes], { type: type || 'application/pdf' }));
    a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 8000);
  }

  // Drop zone that hands over File objects.
  function dropZone(el, onFiles) {
    var input = el.querySelector('input[type=file]');
    input.addEventListener('change', function () { if (this.files.length) onFiles([].slice.call(this.files)); this.value = ''; });
    ['dragenter', 'dragover'].forEach(function (ev) { el.addEventListener(ev, function (e) { e.preventDefault(); el.classList.add('over'); }); });
    ['dragleave', 'drop'].forEach(function (ev) { el.addEventListener(ev, function (e) { e.preventDefault(); el.classList.remove('over'); }); });
    el.addEventListener('drop', function (e) { if (e.dataTransfer.files.length) onFiles([].slice.call(e.dataTransfer.files)); });
  }

  // Ordered file list with move up/down, remove and an optional page-range field per PDF.
  // opts: { listEl, accept: 'pdf'|'image'|'both', ranges: bool, onChange(items), onError(msg) }
  function fileList(opts) {
    var items = [], seq = 0;
    function render() {
      opts.listEl.innerHTML = items.map(function (it, i) {
        var meta = it.kind === 'pdf' ? (it.pages + (it.pages === 1 ? ' עמוד' : ' עמודים')) : 'תמונה';
        return '<li class="pk-row" data-id="' + it.id + '">' +
          '<span class="pk-num">' + (i + 1) + '</span>' +
          (it.thumb ? '<img class="pk-thumb" src="' + it.thumb + '" alt="">' : '<span class="pk-thumb pk-ico">PDF</span>') +
          '<span class="pk-info"><b title="' + esc(it.name) + '">' + esc(it.name) + '</b><small>' + meta + ' · ' + kb(it.size) + '</small>' +
          (opts.ranges && it.kind === 'pdf' && it.pages > 1 ? '<label class="pk-range">עמודים: <input type="text" value="' + esc(it.range) + '" placeholder="הכל (או 1-3, 5)" dir="ltr"></label><small class="pk-rerr"></small>' : '') +
          '</span>' +
          '<span class="pk-act"><button type="button" data-a="up" aria-label="הזזה למעלה"' + (i === 0 ? ' disabled' : '') + '>▲</button>' +
          '<button type="button" data-a="down" aria-label="הזזה למטה"' + (i === items.length - 1 ? ' disabled' : '') + '>▼</button>' +
          '<button type="button" data-a="del" class="pk-del" aria-label="הסרה">×</button></span></li>';
      }).join('');
      opts.onChange && opts.onChange(items);
    }
    opts.listEl.addEventListener('click', function (e) {
      var b = e.target.closest('button[data-a]'); if (!b) return;
      var id = +b.closest('.pk-row').dataset.id, i = items.findIndex(function (x) { return x.id === id; });
      if (b.dataset.a === 'del') items.splice(i, 1);
      else if (b.dataset.a === 'up' && i > 0) items.splice(i - 1, 0, items.splice(i, 1)[0]);
      else if (b.dataset.a === 'down' && i < items.length - 1) items.splice(i + 1, 0, items.splice(i, 1)[0]);
      render();
    });
    opts.listEl.addEventListener('input', function (e) {
      if (!e.target.closest('.pk-range')) return;
      var row = e.target.closest('.pk-row'), it = items.find(function (x) { return x.id === +row.dataset.id; });
      it.range = e.target.value;
      var ok = parseRanges(it.range, it.pages);
      row.querySelector('.pk-rerr').textContent = ok ? '' : 'לא הבנתי את טווח העמודים. דוגמה: 1-3, 5';
      opts.onChange && opts.onChange(items);
    });
    async function add(files) {
      var lib = await pdfLib();
      for (var i = 0; i < files.length; i++) {
        var f = files[i];
        try {
          if (isPdf(f) && opts.accept !== 'image') {
            var buf = await f.arrayBuffer();
            var d = await lib.PDFDocument.load(buf.slice(0), { ignoreEncryption: true });
            items.push({ id: ++seq, kind: 'pdf', name: f.name, size: f.size, bytes: buf, pages: d.getPageCount(), range: '' });
          } else if (isImage(f) && opts.accept !== 'pdf') {
            var img = await imageToJpeg(f);
            items.push({ id: ++seq, kind: 'image', name: f.name, size: f.size, img: img, thumb: img.thumb, pages: 1 });
          } else {
            opts.onError && opts.onError('"' + f.name + '" לא נתמך כאן. ' + (opts.accept === 'image' ? 'אפשר להוסיף תמונות (JPG, PNG).' : opts.accept === 'pdf' ? 'אפשר להוסיף רק קבצי PDF.' : 'אפשר להוסיף קבצי PDF ותמונות.'));
          }
        } catch (e) {
          console.error(e);
          opts.onError && opts.onError('לא הצלחתי לפתוח את "' + f.name + '". ייתכן שהוא מוגן בסיסמה או פגום.');
        }
      }
      render();
    }
    return {
      add: add, items: function () { return items; },
      clear: function () { items = []; render(); }, render: render,
    };
  }

  window.alPdf = {
    pdfLib: pdfLib, pdfJs: pdfJs, zip: zip, parseRanges: parseRanges, imageToJpeg: imageToJpeg, addImagePage: addImagePage,
    download: download, dropZone: dropZone, fileList: fileList, isPdf: isPdf, isImage: isImage, baseName: baseName, esc: esc, kb: kb,
  };
})();
