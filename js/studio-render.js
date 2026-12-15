/* Studio AL (dashboard.html#studio): turns the JSON that the studio function
   returns into the finished files, always in the A.L Systems look.
   - deck  -> PowerPoint (.pptx) built with PptxGenJS, plus an HTML preview
   - doc   -> one HTML page in the A.L quote template, saved as Word (.doc)
              or printed to PDF
   Claude only writes the content; the design lives here, so every file comes
   out the same. Works in the browser (window.ALStudioRender) and in Node
   (module.exports) for local tests. */
(function (root) {
  'use strict';

  // ---------- brand ----------
  var C = {
    navy: '142A45', navy2: '1C3D5E', gold: 'C99A3A', goldPale: 'F3E7CF',
    ink: '1B2430', soft: '4B5563', faint: '8992A0', band: 'EEF2F6', line: 'DDE2E8',
    paper: 'FFFFFF', green: '1F7A43', red: 'B3261E', box: 'E3EBF3'
  };
  var FONT = 'Arial';
  var W = 13.333, H = 7.5; // 16:9 in inches

  function s(v) { return v == null ? '' : String(v); }
  // PowerPoint flips Latin/number runs inside Hebrew ("TOP 10" shows as
  // "10TOP"). Writing each Latin chunk as its own left-to-right run keeps it
  // in order; the paragraph itself stays right-to-left.
  // a sign in front of a number ("-5", "+44.87%") belongs to it, so it is part of the same run
  var LATIN = /((?:^|(?<=\s))[+\-−]\d[\d.,:%]*|[A-Za-z0-9][A-Za-z0-9 .,:&'+/%-]*[A-Za-z0-9%])/;
  function splitRun(run) {
    var t = s(run.text), o = run.options || {};
    // no Hebrew at all ("-7.5%", "+44%", "01:30"): one left-to-right run
    if (!/[֐-׿]/.test(t)) return [{ text: t, options: Object.assign({}, o, { lang: 'en-US', rtlMode: !!o.bullet }) }];
    var parts = t.split(LATIN).filter(function (x) { return x !== '' && x != null; });
    if (parts.length < 2 && !/[A-Za-z]/.test(t)) return [{ text: t, options: Object.assign({ lang: 'he-IL', rtlMode: true }, o) }];
    return parts.map(function (x, i) {
      var po = {};
      for (var k in o) if (!((k === 'bullet' || k === 'paraSpaceAfter' || k === 'indentLevel') && i > 0) && !(k === 'breakLine' && i < parts.length - 1)) po[k] = o[k];
      // the first run sets the paragraph direction: right-to-left, since there is Hebrew
      return { text: x, options: Object.assign(po, /[A-Za-z]|^[+\-−]\d/.test(x) ? { lang: 'en-US', rtlMode: i === 0 } : { lang: 'he-IL', rtlMode: true }) };
    });
  }
  function toRuns(text) {
    if (typeof text === 'string') return splitRun({ text: text });
    if (Array.isArray(text)) return text.reduce(function (all, r) { return all.concat(splitRun(r)); }, []);
    return text;
  }
  // every slide's addText goes through toRuns
  function newSlide(pres) {
    var slide = pres.addSlide(), add = slide.addText;
    // every paragraph is right-to-left unless a call says otherwise
    slide.addText = function (text, opts) { return add.call(slide, toRuns(text), Object.assign({ rtlMode: true, lang: 'he-IL' }, opts)); };
    return slide;
  }

  function arr(v) { return Array.isArray(v) ? v : []; }
  function nonEmpty(list) { return arr(list).map(s).map(function (x) { return x.trim(); }).filter(Boolean); }

  // ---------- measured text fitting ----------
  // PowerPoint's own "shrink on overflow" only works after the file is opened
  // and edited, so every text box gets a font size that already fits: the
  // text is word-wrapped here with Arial's character widths (in em).
  function charEm(c) {
    if (c === ' ') return 0.28;
    if (/[֐-׿]/.test(c)) return 0.57;
    if (/[0-9]/.test(c)) return 0.56;
    if (/[A-Z]/.test(c)) return 0.68;
    if (/[a-z]/.test(c)) return 0.52;
    if (/[.,:;'|!ilj()\[\]\/-]/.test(c)) return 0.3;
    if (/[%₪▲▼–—]/.test(c)) return 0.9;
    return 0.6;
  }
  function textW(t, pt, bold) {
    var em = 0; t = s(t);
    for (var i = 0; i < t.length; i++) em += charEm(t[i]);
    return em * pt / 72 * (bold ? 1.07 : 1);
  }
  // lines a text needs at this size in a box w inches wide
  function wrapCount(text, pt, w, bold) {
    return s(text).split('\n').reduce(function (n, para) {
      var words = para.split(/\s+/).filter(Boolean), lines = 1, cur = 0, sp = textW(' ', pt, bold);
      words.forEach(function (wd) {
        var ww = textW(wd, pt, bold);
        if (ww > w) { lines += (cur ? 1 : 0) + Math.ceil(ww / w) - 1; cur = ww % w; return; }
        if (cur && cur + sp + ww > w) { lines++; cur = ww; } else cur += (cur ? sp : 0) + ww;
      });
      return n + lines;
    }, 0);
  }
  var LH = 1.2; // line height as a share of the font size
  // the biggest size (max..min, half points) at which the text fits the box;
  // o: {bold, lines: most lines allowed, inset: inner margin of the box}
  function fit(text, w, h, max, min, o) {
    o = o || {};
    var iw = w - (o.inset == null ? 0.2 : o.inset * 2), ih = h - 0.1;
    for (var pt = max; pt >= min; pt -= 0.5) {
      var n = wrapCount(text, pt, iw, o.bold);
      if (n * pt * LH / 72 <= ih && (!o.lines || n <= o.lines)) return { size: pt, lines: n };
    }
    return { size: min, lines: wrapCount(text, min, iw, o.bold) };
  }
  // height a text takes (inches) at a size, box w wide
  function textH(text, pt, w, bold) { return wrapCount(text, pt, w - 0.2, bold) * pt * LH / 72 + 0.1; }
  // bullet list: size at which all items fit (bullet indent + space after)
  function fitList(items, w, h, max, min) {
    for (var pt = max; pt >= min; pt -= 0.5) {
      var lines = items.reduce(function (n, t) { return n + wrapCount(t, pt, w - 0.2 - 0.3, false); }, 0);
      if (lines * pt * LH / 72 + items.length * 7 / 72 + 0.1 <= h) return pt;
    }
    return min;
  }

  // ---------- colours and pictures ----------
  function mix(hex, to, f) { // f = share of `to`
    var a = parseInt(hex, 16), b = parseInt(to, 16), o = '';
    for (var sh = 16; sh >= 0; sh -= 8) {
      var x = (a >> sh) & 255, y = (b >> sh) & 255;
      o += ('0' + Math.round(x + (y - x) * f).toString(16)).slice(-2);
    }
    return o.toUpperCase();
  }
  function tint(hex, f) { return mix(hex, 'FFFFFF', f); }
  // pixel size of a data-URL picture (PNG / JPEG / GIF / WebP), or null
  function imgSize(url) {
    try {
      var m = /^data:image\/([a-z+]+);base64,(.+)$/i.exec(s(url));
      if (!m) return null;
      var b64 = m[2].slice(0, 400000);
      b64 = b64.slice(0, b64.length - (b64.length % 4));
      var bin = typeof atob === 'function' ? atob(b64) : Buffer.from(b64, 'base64').toString('binary');
      var u = function (i) { return bin.charCodeAt(i) & 255; };
      if (u(0) === 0x89 && bin.slice(1, 4) === 'PNG') return { w: (u(16) << 24 | u(17) << 16 | u(18) << 8 | u(19)) >>> 0, h: (u(20) << 24 | u(21) << 16 | u(22) << 8 | u(23)) >>> 0 };
      if (bin.slice(0, 3) === 'GIF') return { w: u(6) | u(7) << 8, h: u(8) | u(9) << 8 };
      if (bin.slice(0, 4) === 'RIFF' && bin.slice(8, 12) === 'WEBP') {
        if (bin.slice(12, 16) === 'VP8X') return { w: 1 + (u(24) | u(25) << 8 | u(26) << 16), h: 1 + (u(27) | u(28) << 8 | u(29) << 16) };
        if (bin.slice(12, 16) === 'VP8 ') return { w: (u(26) | u(27) << 8) & 0x3fff, h: (u(28) | u(29) << 8) & 0x3fff };
        if (bin.slice(12, 16) === 'VP8L') { var b0 = u(21), b1 = u(22), b2 = u(23), b3 = u(24); return { w: 1 + (((b1 & 0x3f) << 8) | b0), h: 1 + (((b3 & 0xf) << 10) | (b2 << 2) | ((b1 & 0xc0) >> 6)) }; }
      }
      if (u(0) === 0xFF && u(1) === 0xD8) {
        for (var i = 2; i < bin.length - 9;) {
          if (u(i) !== 0xFF) { i++; continue; }
          var mk = u(i + 1), len = u(i + 2) << 8 | u(i + 3);
          if (mk >= 0xC0 && mk <= 0xCF && mk !== 0xC4 && mk !== 0xC8 && mk !== 0xCC) return { h: u(i + 5) << 8 | u(i + 6), w: u(i + 7) << 8 | u(i + 8) };
          i += 2 + len;
        }
      }
    } catch (e) { /* not a picture we can read */ }
    return null;
  }
  // a photo that fills the box (cropped, never stretched)
  function photo(slide, im, x, y, w, h) {
    var sz = imgSize(im);
    if (!sz || !sz.w || !sz.h) { slide.addImage({ data: im, x: x, y: y, w: w, h: h }); return; }
    slide.addImage({ data: im, x: x, y: y, w: sz.w / 100, h: sz.h / 100, sizing: { type: 'cover', w: w, h: h } });
  }
  // a picture of (almost) one colour compresses to almost nothing: an empty
  // placeholder, or a transparent logo saved as a black JPEG. Not a photo.
  function flatImage(url) {
    var sz = imgSize(url), bytes = (s(url).length - s(url).indexOf(',') - 1) * 0.75;
    return !!(sz && sz.w * sz.h > 40000 && bytes / (sz.w * sz.h) < 0.02);
  }
  // a logo inside the box, keeping its proportions; align: 'l' | 'r' | 'c'
  // tile: a colour to put behind it (a white logo made for dark backgrounds)
  function logo(slide, im, x, y, w, h, align, tile, pres) {
    var sz = imgSize(im), lw = w, lh = h;
    if (tile && pres) { x += 0.12; y += 0.08; w -= 0.24; h -= 0.16; lw = w; lh = h; }
    if (sz && sz.w && sz.h) { var r = sz.w / sz.h; if (w / h > r) lw = h * r; else lh = w / r; }
    var lx = align === 'l' ? x : align === 'c' ? x + (w - lw) / 2 : x + w - lw, ly = y + (h - lh) / 2;
    if (tile && pres) slide.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: lx - 0.12, y: ly - 0.08, w: lw + 0.24, h: lh + 0.16, rectRadius: 0.08, fill: { color: tile } });
    slide.addImage({ data: im, x: lx, y: ly, w: lw, h: lh });
  }

  // ---------- themes ----------
  // A deck is A.L Systems by default, or in a client's brand (colour, logo,
  // photos) when the owner picks one of his saved clients. Every slide is
  // light; the brand colour is the accent and the photos open the parts.
  //   head:   table header and chart colour   accent: highlights, pills
  //   dark:   kept for old saved brands        logo: the brand on light slides
  function theme(t, photosOn) {
    t = t || {};
    var hex = function (v, d) { v = s(v).replace('#', '').toUpperCase(); return /^[0-9A-F]{6}$/.test(v) ? v : d; };
    var al = !t.color;
    var imgs = photosOn === false ? [] : arr(t.images).filter(function (im) { return /^data:image\//.test(s(im)) && !flatImage(im); }).slice(0, 6);
    var head = al ? '1C3D5E' : hex(t.color, '1C3D5E');
    return {
      al: al, name: s(t.name) || 'A.L Systems', site: s(t.site) || (al ? 'al-systems.co.il' : ''),
      head: head, accent: al ? 'C99A3A' : head, dark: al ? '142A45' : hex(t.dark, '1F2229'),
      logo: t.logo || t.logo_dark || null, logoDark: t.logo_dark || null, images: imgs, mark: t.mark || null,
      // a white logo (made for dark backgrounds) sits on a small tile in the brand's dark colour
      tile: t.logo_on_dark ? hex(t.dark, '1F2229') : null, pres: null,
      pi: imgs.length > 1 ? 1 : 0 // next photo to use (the cover opens with the first)
    };
  }
  // a picture the owner attached, placed on a slide by number (slide.image)
  function ownPic(T, sl) {
    var i = sl && typeof sl.image === 'number' ? sl.image : -1, im = i >= 0 ? T.own[i] : null;
    return im && s(im.src).indexOf('data:image/') === 0 ? im.src : null;
  }
  // the whole picture inside the box (a screenshot is never cropped), on a white card
  function fitPic(pres, slide, src, x, y, w, h) {
    card(pres, slide, x, y, w, h);
    logo(slide, src, x + 0.12, y + 0.12, w - 0.24, h - 0.24, 'c');
  }
  function nextPhoto(T) { if (!T.images.length) return null; var im = T.images[T.pi % T.images.length]; T.pi++; return im; }
  var BG = 'F4F5F7', CARD = 'FFFFFF', CARD_LINE = 'E5E7EB', PREV = 'C3C8D0', GREEN = '16A34A', RED = 'DC2626', INK = '111827', GREY = '6B7280';

  // ---------- PowerPoint ----------
  function card(pres, slide, x, y, w, h, fill) {
    slide.addShape(pres.shapes.ROUNDED_RECTANGLE, {
      x: x, y: y, w: w, h: h, rectRadius: 0.1, fill: { color: fill || CARD }, line: { color: CARD_LINE, width: 0.75 },
      shadow: { type: 'outer', color: '000000', opacity: 0.06, blur: 6, offset: 1.5, angle: 90 }
    });
  }
  function brandMark(slide, T, x, y, w, h, align) {
    if (T.logo) logo(slide, T.logo, x, y, w, h, align, T.tile, T.pres);
    else if (T.mark) {
      slide.addImage({ data: T.mark, x: x, y: y + (h - 0.53) / 2, w: 0.6, h: 0.53 });
      slide.addText('A.L Systems', { x: x + 0.65, y: y, w: w - 0.65, h: h, fontFace: FONT, fontSize: 13, bold: true, color: '142A45', align: 'left', valign: 'middle', rtlMode: false });
    }
  }

  // light content slide: title on the right, the brand on the left.
  // Returns the top of the body.
  var BOTTOM = H - 0.5;
  function frame(pres, slide, n, T, ttl, sub) {
    slide.background = { color: BG };
    slide.addShape(pres.shapes.RECTANGLE, { x: 0, y: 0, w: W, h: 0.06, fill: { color: T.accent } });
    var x = 3.0, w = W - 0.55 - x, y = 0.3;
    ttl = s(ttl);
    var f = fit(ttl, w, 0.62, 26, 18, { bold: true, lines: 1 }), th = 0.62;
    if (f.lines > 1) { f = fit(ttl, w, 1.0, 22, 14, { bold: true, lines: 2 }); th = 1.0; }
    slide.addText(ttl, { x: x, y: y, w: w, h: th, fontFace: FONT, fontSize: f.size, bold: true, color: INK, align: 'right', valign: 'middle' });
    y += th;
    if (sub) {
      var fs = fit(s(sub), w, 0.6, 13, 10, { lines: 2 }), sh = fs.lines > 1 ? 0.58 : 0.34;
      slide.addText(s(sub), { x: x, y: y - 0.02, w: w, h: sh, fontFace: FONT, fontSize: fs.size, color: GREY, align: 'right', valign: 'top' });
      y += sh;
    }
    slide.addShape(pres.shapes.RECTANGLE, { x: W - 0.55 - 0.9, y: y + 0.04, w: 0.9, h: 0.05, fill: { color: T.accent } });
    brandMark(slide, T, 0.55, 0.33, 2.3, 0.52, 'l');
    slide.addText(String(n), { x: 0.4, y: H - 0.42, w: 0.6, h: 0.3, fontFace: FONT, fontSize: 9, color: '9CA3AF', align: 'left' });
    if (!T.al) slide.addText('A.L Systems', { x: W - 2.6, y: H - 0.42, w: 2.2, h: 0.3, fontFace: FONT, fontSize: 8, color: 'C4C8CF', align: 'right' });
    return y + 0.3;
  }

  function bulletRuns(items, size, color) {
    return items.map(function (t) {
      return { text: t, options: { bullet: { code: '25A0', indent: 18 }, fontSize: size, color: color || '1F2937', paraSpaceAfter: 7, breakLine: true } };
    });
  }

  // ---- blocks that go inside cards ----
  function kpi(pres, slide, T, k, x, y, w, h) {
    card(pres, slide, x, y, w, h);
    slide.addShape(pres.shapes.RECTANGLE, { x: x + w - 0.07, y: y + 0.18, w: 0.07, h: Math.min(0.5, h - 0.36), fill: { color: T.accent } });
    var iw = w - 0.3, ix = x + 0.12, pad = 0.1;
    var label = s(k.label), value = s(k.value), note = s(k.note);
    var up = /^\s*\+|▲|↑|עלי|גידול/.test(note), down = /^\s*[-−]|▼|↓|ירי|קיטון/.test(note);
    if (note && (up || down) && !/^[▲▼]/.test(note)) note = (up ? '▲ ' : '▼ ') + note;
    // label and note get what they need (up to 2 lines), the number gets the rest
    var fl = fit(label, iw, 0.5, 11, 8.5, { lines: 2 }), lh = fl.lines * fl.size * LH / 72 + 0.1;
    var fn = note ? fit(note, iw, 0.55, 10, 8, { lines: 3, bold: up || down }) : null, nh = fn ? fn.lines * fn.size * LH / 72 + 0.1 : 0;
    var vh = h - pad * 2 - lh - nh;
    if (vh < 0.4) { fn = note ? fit(note, iw, 0.32, 8.5, 7.5, { lines: 1 }) : null; nh = fn ? 0.3 : 0; vh = h - pad * 2 - lh - nh; }
    var fv = fit(value, iw, Math.max(0.35, vh), Math.min(32, Math.max(12, vh * 72 / LH - 4)), 11, { bold: true, lines: 1 });
    slide.addText(label, { x: ix, y: y + pad, w: iw, h: lh, fontFace: FONT, fontSize: fl.size, color: GREY, align: 'right', valign: 'top' });
    slide.addText(value, { x: ix, y: y + pad + lh, w: iw, h: vh, fontFace: FONT, fontSize: fv.size, bold: true, color: T.head, align: 'right', valign: 'middle' });
    if (fn) slide.addText(note, { x: ix, y: y + h - pad - nh, w: iw, h: nh, fontFace: FONT, fontSize: fn.size, bold: up || down, color: up ? GREEN : down ? RED : GREY, align: 'right', valign: 'bottom' });
  }

  // ---- tables: column widths by content, font size and row heights measured ----
  function tableLayout(t, rows, total, w, h, maxPt, minPt) {
    var heads = arr(t.headers).map(s), all = [heads].concat(rows, total ? [total] : []);
    var nc = Math.max(1, all.reduce(function (m, r) { return Math.max(m, r.length); }, 0));
    // what each column needs to keep its cells on one line (headers may wrap between words)
    var need = [];
    for (var c = 0; c < nc; c++) {
      var body = all.slice(1).reduce(function (m, r) { return Math.max(m, textW(s(r[c]), 11.5, c === 0)); }, 0);
      var head = s(heads[c]).split(/\s+/).reduce(function (m, wd) { return Math.max(m, textW(wd, 11.5, true)); }, 0);
      need.push(Math.max(0.6, body, head) + 0.26);
    }
    var total0 = need.reduce(function (a, b) { return a + b; }, 0), colW;
    if (total0 <= w) colW = need.map(function (x) { return x / total0 * w; });
    else {
      // short columns (numbers, names) keep their width; long text columns share the rest and wrap
      var shortW = 0, longW = 0;
      need.forEach(function (x) { if (x <= 1.7) shortW += x; else longW += x; });
      var room = w - shortW;
      colW = need.map(function (x) { return x <= 1.7 || room <= 0 ? x : Math.max(1.0, x / longW * room); });
      var sum2 = colW.reduce(function (a, b) { return a + b; }, 0);
      colW = colW.map(function (x) { return x / sum2 * w; });
    }
    var rowHs = function (pt) {
      return all.map(function (r, ri) {
        var lines = 1;
        for (var c2 = 0; c2 < nc; c2++) lines = Math.max(lines, wrapCount(s(r[c2]), pt, colW[c2] - 0.2, ri === 0 || c2 === 0));
        return lines * pt * LH / 72 + 0.14;
      });
    };
    for (var pt = maxPt; pt >= minPt; pt -= 0.5) {
      var hs = rowHs(pt), tot = hs.reduce(function (a, b) { return a + b; }, 0);
      if (tot <= h) return { size: pt, colW: colW, rowH: hs, height: tot, fits: true };
    }
    var hm = rowHs(minPt);
    return { size: minPt, colW: colW, rowH: hm, height: hm.reduce(function (a, b) { return a + b; }, 0), fits: false };
  }

  function tableRows(T, t, rows, withTotal, size) {
    var heads = arr(t.headers).map(s), all = rows.concat(withTotal ? [withTotal] : []);
    var head = heads.slice().reverse().map(function (h) { return { text: toRuns(h), options: { bold: true, color: 'FFFFFF', fill: { color: T.head }, align: 'center', fontSize: size } }; });
    var body = all.map(function (r, ri) {
      var isTotal = withTotal && ri === all.length - 1;
      return r.slice().reverse().map(function (c, i) {
        var first = i === r.length - 1;
        return { text: toRuns(c), options: {
          fontSize: size, bold: isTotal || first, color: isTotal ? T.head : '1F2937',
          fill: { color: isTotal ? tint(T.head, 0.85) : (ri % 2 ? 'F9FAFB' : CARD) }, align: first ? 'right' : 'center'
        } };
      });
    });
    return [head].concat(body);
  }

  // the card height a table needs (title + rows), for placing a note under it
  function tableBlock(pres, slide, T, t, rows, total, x, y, w, h, lay) {
    card(pres, slide, x, y, w, h);
    var top = y + 0.12;
    if (t.title) {
      var ft = fit(s(t.title), w - 0.3, 0.34, 11.5, 9, { bold: true, lines: 1 });
      slide.addText(s(t.title), { x: x + 0.15, y: y + 0.08, w: w - 0.3, h: 0.32, fontFace: FONT, fontSize: ft.size, bold: true, color: '374151', align: 'right' });
      top += 0.32;
    }
    lay = lay || tableLayout(t, rows, total, w - 0.24, y + h - top - 0.12, 12, 8);
    slide.addTable(tableRows(T, t, rows, total, lay.size), {
      x: x + 0.12, y: top, w: w - 0.24, colW: lay.colW.slice().reverse(), rowH: lay.rowH, fontFace: FONT, valign: 'middle',
      border: { type: 'solid', pt: 0.5, color: 'E5E7EB' }, autoPage: false
    });
    return lay;
  }
  // rows that fit in a table card of this size at a readable font (>= 9pt)
  function rowsThatFit(t, rows, total, w, h) {
    var titleH = t.title ? 0.32 : 0, avail = h - 0.24 - titleH;
    var n = rows.length;
    while (n > 1 && !tableLayout(t, rows.slice(0, n), n === rows.length ? total : null, w - 0.24, avail, 12, 9).fits) n--;
    return n;
  }

  function seriesColors(T, n) {
    if (n <= 1) return [T.head];
    if (n === 2) return [PREV, T.head];
    return [PREV, '8B93A1', tint(T.head, 0.45), T.head, T.accent].slice(-n);
  }
  // number format for a set of values: thousands separator, decimals only when needed
  function numFmt(vals) {
    var d = vals.reduce(function (m, v) { var t = String(v).split('.')[1]; return Math.max(m, t ? Math.min(2, t.length) : 0); }, 0);
    return d === 0 ? '#,##0' : d === 1 ? '#,##0.0' : '#,##0.00';
  }
  // least squares line through the points (index, value)
  function trendLine(vals) {
    var n = vals.length, sx = 0, sy = 0, sxy = 0, sxx = 0;
    vals.forEach(function (v, i) { sx += i; sy += v; sxy += i * v; sxx += i * i; });
    var b = (n * sxy - sx * sy) / ((n * sxx - sx * sx) || 1), a = (sy - b * sx) / n;
    return vals.map(function (v, i) { return Math.round((a + b * i) * 100) / 100; });
  }
  var TREND = '374151';

  function chartBlock(pres, slide, T, ch, x, y, w, h) {
    card(pres, slide, x, y, w, h);
    var labels = arr(ch.labels).map(s), type = ch.type;
    var ser = arr(ch.series).filter(function (q) { return q && arr(q.values).length; }).map(function (q) {
      return { name: s(q.name), labels: labels, values: arr(q.values).map(function (v) { return Number(v) || 0; }), as: q.as };
    });
    var top = y + 0.1;
    if (ch.title) {
      var ft = fit(s(ch.title), w - 0.3, 0.34, 12, 9, { bold: true, lines: 1 });
      slide.addText(s(ch.title), { x: x + 0.15, y: y + 0.08, w: w - 0.3, h: 0.32, fontFace: FONT, fontSize: ft.size, bold: true, color: '374151', align: 'center' });
      top += 0.3;
    }
    if (!ser.length) return;
    var box = { x: x + 0.12, y: top, w: w - 0.24, h: y + h - top - 0.08 };
    var nl = labels.length, small = box.h < 2.6 || box.w < 5;
    var catSize = nl > 18 ? 7 : nl > 12 ? 8 : small ? 8.5 : 9.5;
    var labelsOn = nl <= (type === 'hbar' ? (ser.length > 1 ? 12 : 26) : 14);
    var base = {
      showLegend: ser.length > 1 || type === 'pie', legendPos: 't', legendFontFace: FONT, legendFontSize: 9, legendColor: '4B5563',
      catAxisLabelFontFace: FONT, catAxisLabelFontSize: catSize, valAxisLabelFontFace: FONT, valAxisLabelFontSize: 8, valAxisLabelColor: '9CA3AF', catAxisLabelColor: '4B5563',
      valGridLine: { color: 'EEF0F3', size: 0.5 }, catGridLine: { style: 'none' }, catAxisLineShow: true, catAxisLineColor: 'D1D5DB', valAxisLineShow: false,
      dataLabelFontSize: nl > 18 ? 7 : small ? 8 : 9, dataLabelColor: '374151', dataLabelFontFace: FONT
    };
    // a trend line: asked for by the content, or always on a line over time with 4+ points
    var wantTrend = (ch.trend === true || (ch.trend == null && type === 'line' && nl >= 4)) && nl >= 3 && (type === 'bar' || type === 'line' || type === 'combo');
    if (type === 'combo') {
      var bars = ser.filter(function (q) { return q.as !== 'line'; }), lines = ser.filter(function (q) { return q.as === 'line'; });
      if (!bars.length) bars = ser.slice(0, 1);
      var pct = lines.length && lines.every(function (q) { return q.values.every(function (v) { return Math.abs(v) <= 1.5; }); });
      var bc = bars.length === 1 ? [T.head] : [PREV, T.head, '8B93A1'].slice(0, bars.length);
      var lineColor = T.al ? T.accent : mix(T.head, '000000', 0.35);
      var types = [{ type: pres.charts.BAR, data: bars, options: { chartColors: bc, barGrouping: 'clustered', barGapWidthPct: 45, showValue: !lines.length && bars.length < 3 && nl <= 8 && labelsOn, dataLabelPosition: 'outEnd', dataLabelFormatCode: numFmt([].concat.apply([], bars.map(function (q) { return q.values; }))) } }];
      if (wantTrend) {
        var main = bars[bars.length - 1];
        types.push({ type: pres.charts.LINE, data: [{ name: 'מגמה', labels: labels, values: trendLine(main.values) }], options: { chartColors: [TREND], lineSize: 1.75, lineDash: 'dash', lineDataSymbol: 'none', showValue: false, dataLabelPosition: 't' } });
      }
      if (lines.length) types.push({ type: pres.charts.LINE, data: lines, options: { chartColors: [lineColor], lineSize: 2.5, lineDataSymbol: 'circle', lineDataSymbolSize: 7, secondaryValAxis: true, secondaryCatAxis: true, showValue: nl <= 14, dataLabelPosition: 't', dataLabelFormatCode: pct ? '0%' : numFmt([].concat.apply([], lines.map(function (q) { return q.values; }))) } });
      slide.addChart(types, Object.assign({}, box, base, {
        showLegend: true, catAxisOrientation: 'minMax',
        valAxes: lines.length ? [{ showValAxisTitle: false, valGridLine: { color: 'EEF0F3', size: 0.5 } }, { showValAxisTitle: false, valGridLine: { style: 'none' }, valAxisLabelFormatCode: pct ? '0%' : numFmt([].concat.apply([], lines.map(function (q) { return q.values; }))) }] : undefined,
        catAxes: lines.length ? [{ catAxisTitle: '' }, { catAxisHidden: true }] : undefined
      }));
      return;
    }
    if (type === 'pie') {
      slide.addChart(pres.charts.DOUGHNUT, ser.slice(0, 1), Object.assign({}, box, base, {
        chartColors: [T.head, PREV, T.accent === T.head ? tint(T.head, 0.5) : T.accent, '8B93A1', mix(T.head, '000000', 0.4), 'D1D5DB'],
        holeSize: 58, showPercent: true, showValue: false, legendPos: 'r', dataLabelColor: 'FFFFFF'
      }));
      return;
    }
    var all = [].concat.apply([], ser.map(function (q) { return q.values; })), fmt = numFmt(all);
    var colors = seriesColors(T, ser.length);
    var opts = Object.assign({}, box, base, {
      chartColors: colors, barDir: type === 'hbar' ? 'bar' : 'col', barGapWidthPct: nl > 12 ? 30 : 50, barGrouping: 'clustered',
      catAxisOrientation: 'minMax', showValue: labelsOn, dataLabelPosition: type === 'line' ? 't' : 'outEnd', dataLabelFormatCode: fmt,
      valAxisLabelFormatCode: fmt, lineSize: 2.5, lineDataSymbol: 'circle', lineDataSymbolSize: 7
    });
    if (labelsOn) { opts.valAxisHidden = true; opts.valGridLine = { style: 'none' }; }
    if (type === 'hbar') { opts.catAxisOrientation = 'minMax'; opts.valAxisHidden = true; opts.valGridLine = { style: 'none' }; opts.catAxisLabelPos = 'high';
      // room past the longest bar so its value label never runs into the category names
      if (labelsOn) {
        var nums = all.filter(function (v) { return isFinite(v); });
        var hi = Math.max.apply(null, nums.concat([0])), lo = Math.min.apply(null, nums.concat([0])), pad = (hi - lo) * 0.16;
        if (hi > 0) opts.valAxisMaxVal = hi + pad;
        if (lo < 0) opts.valAxisMinVal = lo - pad;
      }
    }
    if (wantTrend) {
      var mainS = ser[ser.length - 1];
      var t1 = { type: type === 'line' ? pres.charts.LINE : pres.charts.BAR, data: ser, options: { chartColors: colors, barDir: 'col', barGapWidthPct: 50, barGrouping: 'clustered', showValue: labelsOn, dataLabelPosition: type === 'line' ? 't' : 'inEnd', dataLabelColor: type === 'line' ? '374151' : 'FFFFFF', dataLabelFormatCode: fmt, lineSize: 2.5, lineDataSymbol: 'circle', lineDataSymbolSize: 7 } };
      var t2 = { type: pres.charts.LINE, data: [{ name: 'מגמה', labels: labels, values: trendLine(mainS.values) }], options: { chartColors: [TREND], lineSize: 1.75, lineDash: 'dash', lineDataSymbol: 'none', showValue: false, dataLabelPosition: 't' } };
      opts.showLegend = true;
      delete opts.dataLabelPosition; // each type has its own (a line cannot take outEnd)
      slide.addChart([t1, t2], opts);
      return;
    }
    slide.addChart(type === 'hbar' ? pres.charts.BAR : type === 'line' ? pres.charts.LINE : pres.charts.BAR, ser, opts);
  }

  function bulletsBlock(pres, slide, items, x, y, w, h, base) {
    card(pres, slide, x, y, w, h);
    var size = fitList(items, w - 0.5, h - 0.4, base || 20, 10);
    slide.addText(bulletRuns(items, size), { x: x + 0.25, y: y + 0.2, w: w - 0.5, h: h - 0.4, fontFace: FONT, align: 'right', valign: 'top' });
  }

  // ---- slides ----
  // cover and closing: white, photos on the left (or a soft brand panel), the brand and title on the right
  function coverLike(pres, sl, deck, T, closing) {
    var slide = newSlide(pres);
    slide.background = { color: 'FFFFFF' };
    var imgs = T.images.length ? T.images.slice(closing ? 1 : 0).concat(closing ? T.images.slice(0, 1) : []) : [];
    if (ownPic(T, sl)) imgs = [ownPic(T, sl)];
    var px = 0, pw = 6.4; // the picture side
    if (imgs.length >= 3) {
      photo(slide, imgs[0], 0, 0, 4.3, H);
      photo(slide, imgs[1], 4.4, 0, 2.0, H / 2 - 0.05);
      photo(slide, imgs[2], 4.4, H / 2 + 0.05, 2.0, H / 2 - 0.05);
    } else if (imgs.length === 2) {
      photo(slide, imgs[0], 0, 0, 3.15, H);
      photo(slide, imgs[1], 3.25, 0, 3.15, H);
    } else if (imgs.length === 1) {
      photo(slide, imgs[0], 0, 0, pw, H);
    } else {
      pw = 5.2;
      slide.addShape(pres.shapes.RECTANGLE, { x: 0, y: 0, w: pw, h: H, fill: { color: tint(T.head, 0.92) } });
      slide.addShape(pres.shapes.OVAL, { x: -1.4, y: -1.2, w: 4.2, h: 4.2, fill: { color: tint(T.head, 0.84) } });
      slide.addShape(pres.shapes.OVAL, { x: 2.7, y: 4.7, w: 3.6, h: 3.6, fill: { color: tint(T.accent, 0.8) } });
      slide.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: 0.8, y: 2.6, w: 3.6, h: 2.0, rectRadius: 0.15, fill: { color: 'FFFFFF' }, shadow: { type: 'outer', color: '000000', opacity: 0.08, blur: 10, offset: 2, angle: 90 } });
      if (T.logo) logo(slide, T.logo, 1.05, 2.8, 3.1, 1.6, 'c', T.tile, pres);
      else if (T.mark) logo(slide, T.mark, 1.05, 2.8, 3.1, 1.6, 'c');
    }
    slide.addShape(pres.shapes.RECTANGLE, { x: px + pw, y: 0, w: 0.08, h: H, fill: { color: T.accent } });
    // soft brand circle behind the logo
    slide.addShape(pres.shapes.OVAL, { x: W - 2.3, y: -1.5, w: 3.6, h: 3.6, fill: { color: tint(T.head, 0.93) } });
    var tx = pw + 0.75, tw = W - 0.6 - tx;
    if (imgs.length && (T.logo || T.mark)) logo(slide, T.logo || T.mark, W - 0.6 - 2.8, 0.55, 2.8, 0.85, 'r', T.logo ? T.tile : null, pres);
    var ttl = s(sl.title) || (closing ? 'תודה' : s(deck.title));
    var ft = fit(ttl, tw, 2.1, closing ? 54 : 40, 22, { bold: true, lines: 3 });
    var th = Math.min(2.1, ft.lines * ft.size * LH / 72 + 0.15);
    var ty = 3.85 - th;
    slide.addText(ttl, { x: tx, y: ty, w: tw, h: th, fontFace: FONT, fontSize: ft.size, bold: true, color: INK, align: 'right', valign: 'bottom' });
    slide.addShape(pres.shapes.RECTANGLE, { x: W - 0.6 - 1.2, y: 4.0, w: 1.2, h: 0.07, fill: { color: T.accent } });
    var sub = s(sl.subtitle) || (closing ? 'שאלות והערות' : s(deck.subtitle)), y = 4.25;
    if (sub) {
      var fs = fit(sub, tw, 1.0, 18, 12, { lines: 3 }), sh = fs.lines * fs.size * LH / 72 + 0.12;
      slide.addText(sub, { x: tx, y: y, w: tw, h: sh, fontFace: FONT, fontSize: fs.size, color: '4B5563', align: 'right', valign: 'top' });
      y += sh + 0.25;
    }
    var pill = closing ? T.site : s(deck.date_label);
    if (pill) {
      var pw2 = Math.min(tw, Math.max(1.8, textW(pill, 13, true) + 0.7));
      slide.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: tx + tw - pw2, y: y, w: pw2, h: 0.5, rectRadius: 0.25, fill: { color: T.accent } });
      slide.addText(pill, { x: tx + tw - pw2, y: y, w: pw2, h: 0.5, fontFace: FONT, fontSize: 13, bold: true, color: 'FFFFFF', align: 'center', valign: 'middle' });
    }
    if (!closing) slide.addText(T.al ? 'A.L Systems' : 'הוכן ע״י A.L Systems', { x: tx, y: H - 0.7, w: tw, h: 0.35, fontFace: FONT, fontSize: 10, color: '9CA3AF', align: 'right' });
    if (sl.notes) slide.addNotes(s(sl.notes));
  }

  // a part of the deck: a photo (or a soft brand panel with the part number) and the title
  function slideSection(pres, sl, n, T, part) {
    var slide = newSlide(pres);
    slide.background = { color: 'FFFFFF' };
    var pw = 4.9, own = ownPic(T, sl), im = own ? null : nextPhoto(T);
    if (own) {
      slide.addShape(pres.shapes.RECTANGLE, { x: 0, y: 0, w: pw, h: H, fill: { color: tint(T.head, 0.92) } });
      logo(slide, own, 0.35, 0.5, pw - 0.7, H - 1.0, 'c');
    } else if (im) photo(slide, im, 0, 0, pw, H);
    else {
      slide.addShape(pres.shapes.RECTANGLE, { x: 0, y: 0, w: pw, h: H, fill: { color: tint(T.head, 0.92) } });
      slide.addShape(pres.shapes.OVAL, { x: 0.9, y: 2.0, w: 3.1, h: 3.1, fill: { color: tint(T.head, 0.84) } });
      slide.addText(String(part).padStart(2, '0'), { x: 0.9, y: 2.0, w: 3.1, h: 3.1, fontFace: FONT, fontSize: 80, bold: true, color: T.head, align: 'center', valign: 'middle', rtlMode: false });
    }
    slide.addShape(pres.shapes.RECTANGLE, { x: pw, y: 0, w: 0.08, h: H, fill: { color: T.accent } });
    brandMark(slide, T, W - 0.6 - 2.3, 0.45, 2.3, 0.52, 'r');
    var tx = pw + 0.8, tw = W - 0.7 - tx;
    slide.addText('חלק ' + part, { x: tx, y: 2.25, w: tw, h: 0.4, fontFace: FONT, fontSize: 14, bold: true, color: T.accent, align: 'right' });
    var ttl = s(sl.title), ft = fit(ttl, tw, 1.6, 40, 22, { bold: true, lines: 2 });
    var th = ft.lines * ft.size * LH / 72 + 0.15;
    slide.addText(ttl, { x: tx, y: 2.7, w: tw, h: th, fontFace: FONT, fontSize: ft.size, bold: true, color: INK, align: 'right', valign: 'top' });
    slide.addShape(pres.shapes.RECTANGLE, { x: W - 0.7 - 1.2, y: 2.75 + th, w: 1.2, h: 0.07, fill: { color: T.accent } });
    if (sl.subtitle) {
      var fs = fit(s(sl.subtitle), tw, 1.2, 18, 12, { lines: 3 });
      slide.addText(s(sl.subtitle), { x: tx, y: 3.0 + th, w: tw, h: 1.2, fontFace: FONT, fontSize: fs.size, color: '4B5563', align: 'right', valign: 'top' });
    }
    slide.addText(String(n), { x: W - 1.0, y: H - 0.42, w: 0.6, h: 0.3, fontFace: FONT, fontSize: 9, color: '9CA3AF', align: 'right' });
    if (sl.notes) slide.addNotes(s(sl.notes));
  }

  // a plain whole number from 1,000 up gets a thousands separator; ids and
  // phone numbers (8+ digits, a leading 0) and anything else stay as written.
  // A column whose numbers are all 1990-2035 is a column of years: left alone.
  var PLAIN = /^-?[1-9]\d{3,6}$/;
  function fmtRows(rows) {
    var years = {};
    rows.forEach(function (r) {
      r.forEach(function (c, i) {
        var t = s(c).trim();
        if (!PLAIN.test(t)) return;
        var n = Number(t), y = n >= 1990 && n <= 2035;
        years[i] = years[i] === undefined ? y : years[i] && y;
      });
    });
    return rows.map(function (r) {
      return r.map(function (c, i) {
        var t = s(c).trim();
        return PLAIN.test(t) && !years[i] ? Number(t).toLocaleString('en-US') : c;
      });
    });
  }
  function tableParts(t) {
    var rows = fmtRows(arr(t.rows).map(function (r) { return arr(r).map(s); }));
    var total = t.total_row && rows.length ? rows.pop() : null;
    return { rows: rows, total: total };
  }

  // a table on its own slides: rows split evenly so no slide gets a short tail
  function tableSlides(pres, sl, n, T, rows, total, cont) {
    var t = sl.table || {}, chunks = [];
    if (!rows.length) chunks.push([]);
    else {
      var maxH = H - 0.5 - 1.6 - 0.3; // body height with a one-line title and subtitle
      var per = rowsThatFit(t, rows, total, W - 1.1, maxH);
      var k = Math.ceil(rows.length / Math.max(1, per)), size = Math.ceil(rows.length / k);
      for (var i = 0; i < rows.length; i += size) chunks.push(rows.slice(i, i + size));
    }
    chunks.forEach(function (part, ci) {
      var last = ci === chunks.length - 1, slide = newSlide(pres);
      var top = frame(pres, slide, n + ci, T, s(sl.title) + (cont || ci ? ' (המשך)' : ''), cont || ci ? '' : sl.subtitle);
      var avail = H - 0.5 - top - (last && t.note ? 0.4 : 0);
      var room = avail - 0.24 - (t.title ? 0.32 : 0);
      var lay = tableLayout(t, part, last ? total : null, W - 1.1 - 0.24, room, 13, 8);
      // few rows: taller rows instead of an empty card
      var rowMin = Math.min(0.48, room / lay.rowH.length);
      lay.rowH = lay.rowH.map(function (r) { return Math.max(r, rowMin); });
      lay.height = lay.rowH.reduce(function (a, b) { return a + b; }, 0);
      var h = Math.min(avail, lay.height + 0.24 + (t.title ? 0.32 : 0));
      tableBlock(pres, slide, T, t, part, last ? total : null, 0.55, top, W - 1.1, h, lay);
      if (last && t.note) {
        var fnote = fit(s(t.note), W - 1.1, 0.36, 10, 8, { lines: 1 });
        slide.addText(s(t.note), { x: 0.55, y: top + h + 0.05, w: W - 1.1, h: 0.32, fontFace: FONT, fontSize: fnote.size, color: GREY, align: 'right' });
      }
      if (sl.notes && !ci && !cont) slide.addNotes(s(sl.notes));
    });
    return chunks.length;
  }

  // stats + chart + table on one slide (or any two of them); a table too long
  // for the slide continues on the next one
  function slideDashboard(pres, sl, n, T) {
    var slide = newSlide(pres), top = frame(pres, slide, n, T, sl.title, sl.subtitle);
    var st = arr(sl.stats).slice(0, 4), tp = tableParts(sl.table || {}), hasT = tp.rows.length > 0;
    var hasC = sl.chart && arr(sl.chart.series).some(function (q) { return arr(q.values).length; });
    var items = nonEmpty(sl.bullets);
    var L = 0.55, R = W - 0.55, gap = 0.22;
    var right = hasT ? (hasC || st.length || items.length ? 6.2 : R - L) : 0, leftW = R - L - (hasT ? right + gap : 0);
    var extra = 0;
    if (hasT) {
      var t = sl.table, fitN = rowsThatFit(t, tp.rows, tp.total, right, BOTTOM - top);
      var shown = tp.rows.slice(0, fitN), rest = tp.rows.slice(fitN);
      var titleH = t.title ? 0.32 : 0;
      var lay = tableLayout(t, shown, rest.length ? null : tp.total, right - 0.24, BOTTOM - top - 0.24 - titleH, 12, 8);
      tableBlock(pres, slide, T, t, shown, rest.length ? null : tp.total, R - right, top, right, Math.min(BOTTOM - top, lay.height + 0.24 + titleH), lay);
      if (rest.length) extra = rest;
    }
    if (leftW > 0.5) {
      var y = top;
      if (st.length) {
        var kw = (leftW - gap * (st.length - 1)) / st.length, kh = hasC || items.length ? (st.some(function (k) { return s(k.note).length > 28 || s(k.label).length > 22; }) ? 1.7 : 1.45) : BOTTOM - top;
        st.forEach(function (k, i) { kpi(pres, slide, T, k, L + leftW - kw - i * (kw + gap), y, kw, Math.min(kh, 2.4)); });
        y += Math.min(kh, 2.4) + gap;
      }
      if (hasC) chartBlock(pres, slide, T, sl.chart, L, y, leftW, BOTTOM - y);
      else if (items.length && BOTTOM - y > 0.8) bulletsBlock(pres, slide, items, L, y, leftW, BOTTOM - y, 16);
    }
    if (sl.notes) slide.addNotes(s(sl.notes));
    return 1 + (extra ? tableSlides(pres, sl, n + 1, T, extra, tp.total, true) : 0);
  }

  function slideTable(pres, sl, n, T) {
    var tp = tableParts(sl.table || {});
    return tableSlides(pres, sl, n, T, tp.rows, tp.total, false);
  }

  function slideStats(pres, sl, n, T) {
    var slide = newSlide(pres), top = frame(pres, slide, n, T, sl.title, sl.subtitle);
    var st = arr(sl.stats).slice(0, 4), gap = 0.25, items = nonEmpty(sl.bullets);
    var w = (W - 1.1 - gap * (st.length - 1)) / Math.max(1, st.length);
    var own = ownPic(T, sl), band = !own && !items.length && T.images.length ? Math.min(3, T.images.length) : 0;
    var kh = items.length || band ? 1.9 : Math.min(2.6, BOTTOM - top), ky = items.length || band ? top : top + (BOTTOM - top - kh) / 2.6;
    if (own && !items.length) { kh = 1.9; ky = top; }
    st.forEach(function (k, i) { kpi(pres, slide, T, k, W - 0.55 - w - i * (w + gap), ky, w, kh); });
    if (own && !items.length) fitPic(pres, slide, own, 0.55, top + kh + 0.25, W - 1.1, BOTTOM - top - kh - 0.25);
    if (band) { // a strip of brand photos under the numbers
      var py = top + kh + 0.25, pw = (W - 1.1 - gap * (band - 1)) / band;
      for (var b = 0; b < band; b++) photo(slide, nextPhoto(T), W - 0.55 - pw - b * (pw + gap), py, pw, BOTTOM - py);
    }
    if (items.length) {
      var by = top + kh + 0.25, im = own || (items.length <= 4 ? nextPhoto(T) : null), iw = im ? (own ? 4.6 : 3.6) : 0;
      if (own) fitPic(pres, slide, own, 0.55, by, iw, BOTTOM - by); else if (im) photo(slide, im, 0.55, by, iw, BOTTOM - by);
      bulletsBlock(pres, slide, items, 0.55 + (iw ? iw + 0.22 : 0), by, W - 1.1 - (iw ? iw + 0.22 : 0), BOTTOM - by, 17);
    }
    if (sl.notes) slide.addNotes(s(sl.notes));
  }

  function slideChart(pres, sl, n, T) {
    var slide = newSlide(pres), top = frame(pres, slide, n, T, sl.title, sl.subtitle);
    var items = nonEmpty(sl.bullets), side = items.length ? 3.9 : 0;
    chartBlock(pres, slide, T, sl.chart || {}, 0.55, top, W - 1.1 - (side ? side + 0.22 : 0), BOTTOM - top);
    if (side) bulletsBlock(pres, slide, items, W - 0.55 - side, top, side, BOTTOM - top, 15);
    if (sl.notes) slide.addNotes(s(sl.notes));
  }

  function slideColumns(pres, sl, n, T) {
    var slide = newSlide(pres), top = frame(pres, slide, n, T, sl.title, sl.subtitle);
    var cols = arr(sl.columns).slice(0, 3), gap = 0.25, h = BOTTOM - top;
    var own = ownPic(T, sl), im = own || (cols.length <= 2 ? nextPhoto(T) : null), iw = im ? (own ? (cols.length > 2 ? 3.0 : 4.2) : 3.3) : 0;
    if (own) fitPic(pres, slide, own, 0.55, top, iw, h); else if (im) photo(slide, im, 0.55, top, iw, h);
    var area = W - 1.1 - (iw ? iw + gap : 0);
    var w = (area - gap * (cols.length - 1)) / Math.max(1, cols.length);
    cols.forEach(function (c, i) {
      var x = W - 0.55 - w - i * (w + gap);
      card(pres, slide, x, top, w, h);
      slide.addShape(pres.shapes.RECTANGLE, { x: x + w - 0.07, y: top + 0.2, w: 0.07, h: 0.45, fill: { color: T.accent } });
      var hd = s(c.heading), fh = fit(hd, w - 0.5, 0.75, 17, 12, { bold: true, lines: 2 }), hh = fh.lines * fh.size * LH / 72 + 0.12;
      slide.addText(hd, { x: x + 0.25, y: top + 0.15, w: w - 0.5, h: hh, fontFace: FONT, fontSize: fh.size, bold: true, color: INK, align: 'right', valign: 'middle' });
      var items = nonEmpty(c.bullets), by = top + 0.25 + hh, bh = h - (by - top) - 0.2;
      slide.addText(bulletRuns(items, fitList(items, w - 0.5, bh, cols.length > 2 ? 17 : 19, 9.5)), { x: x + 0.25, y: by, w: w - 0.5, h: bh, fontFace: FONT, align: 'right', valign: 'top' });
    });
    if (sl.notes) slide.addNotes(s(sl.notes));
  }

  function slideBullets(pres, sl, n, T) {
    var slide = newSlide(pres), top = frame(pres, slide, n, T, sl.title, sl.subtitle);
    var items = nonEmpty(sl.bullets), own = ownPic(T, sl), im = own || nextPhoto(T), iw = im ? (own ? 6.2 : 4.3) : 0;
    if (own) fitPic(pres, slide, own, 0.55, top, iw, BOTTOM - top); else if (im) photo(slide, im, 0.55, top, iw, BOTTOM - top);
    bulletsBlock(pres, slide, items, 0.55 + (iw ? iw + 0.25 : 0), top, W - 1.1 - (iw ? iw + 0.25 : 0), BOTTOM - top, items.length <= 4 ? 28 : 22);
    if (sl.notes) slide.addNotes(s(sl.notes));
  }

  // one big attached picture, up to 3 short points beside it
  function slideImage(pres, sl, n, T) {
    var own = ownPic(T, sl);
    if (!own) return slideBullets(pres, sl, n, T);
    var slide = newSlide(pres), top = frame(pres, slide, n, T, sl.title, sl.subtitle);
    var items = nonEmpty(sl.bullets).slice(0, 3), side = items.length ? 3.6 : 0;
    fitPic(pres, slide, own, 0.55, top, W - 1.1 - (side ? side + 0.25 : 0), BOTTOM - top);
    if (side) bulletsBlock(pres, slide, items, W - 0.55 - side, top, side, BOTTOM - top, 18);
    if (sl.notes) slide.addNotes(s(sl.notes));
  }

  // =====================================================================
  // Design "vivid": a second, completely different look for decks.
  // Bright and playful: organic waves in the brand's palette on the cover,
  // the closing and the section slides; content slides on white with a
  // three-colour rule under the title, numbered cards, rows with number
  // pills and charts in the palette. Same JSON as the classic design, so
  // any deck can be built in either one.
  // =====================================================================
  var V_INK = '1F2A44', V_SOFT = '5B6478', V_BG = 'FAFAFC', V_LINE = 'E8EAF0';
  // the default palette (and the one for A.L itself)
  var V_PAL = ['2F75BB', 'E03E62', 'F6BA5D', '7FD1E8', 'A9C94F', '8E6BD8'];

  function hsl(hex) {
    var r = parseInt(hex.slice(0, 2), 16) / 255, g = parseInt(hex.slice(2, 4), 16) / 255, b = parseInt(hex.slice(4, 6), 16) / 255;
    var mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, h = 0, sat = 0, d = mx - mn;
    if (d) {
      sat = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
      h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
      h /= 6;
    }
    return [h, sat, l];
  }
  function fromHsl(h, sat, l) {
    function f(p, q, t) { if (t < 0) t += 1; if (t > 1) t -= 1; return t < 1 / 6 ? p + (q - p) * 6 * t : t < 1 / 2 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p; }
    var q = l < 0.5 ? l * (1 + sat) : l + sat - l * sat, p = 2 * l - q;
    return [f(p, q, h + 1 / 3), f(p, q, h), f(p, q, h - 1 / 3)].map(function (x) { return ('0' + Math.round(x * 255).toString(16)).slice(-2); }).join('').toUpperCase();
  }
  // the brand's own palette, or one built around its colour
  function vPalette(brand, T) {
    var hex = function (v) { v = s(v).replace('#', '').toUpperCase(); return /^[0-9A-F]{6}$/.test(v) ? v : null; };
    var own = arr(brand && brand.palette).map(hex).filter(Boolean);
    if (own.length >= 3) return own.concat(V_PAL).slice(0, 6);
    if (T.al) return ['1C3D5E', 'C99A3A', '4F86C6', 'E3B860', '8FB3D9', 'B07A2A'];
    var c = hsl(T.head), sat = Math.max(0.55, c[1]), l = Math.min(0.55, Math.max(0.42, c[2]));
    return [T.head].concat([0.42, 0.12, 0.55, 0.28, 0.75].map(function (dh, i) {
      return fromHsl((c[0] + dh) % 1, sat, i === 2 ? 0.7 : l + (i % 2 ? 0.08 : 0));
    }));
  }

  // a band from the left edge to an S curve, from x=a at the top to x=b at
  // the bottom (c1, c2: the curve's control points), as one editable shape
  function vWave(pres, slide, a, b, c1, c2, color, flip, top, height) {
    top = top || 0; height = height || H;
    var k = height / H, X = function (x) { return flip ? W - x : x; };
    var pts = [{ x: X(0), y: 0 }, { x: X(a), y: 0 }, { x: X(b), y: height, curve: { type: 'cubic', x1: X(c1[0]), y1: c1[1] * k, x2: X(c2[0]), y2: c2[1] * k } }, { x: X(0), y: height }, { close: true }];
    slide.addShape(pres.shapes.CUSTOM_GEOMETRY, { x: 0, y: top, w: W, h: height, points: pts, fill: { color: color }, line: { type: 'none' } });
  }
  // the cover's wave group, also used (smaller) on section slides
  function vWaves(pres, slide, P, flip, scale) {
    scale = scale || 1;
    var m = function (v) { return v * scale; };
    vWave(pres, slide, m(4.7), m(8.6), [m(2.0), 2.4], [m(10.4), 4.8], P[1], flip);
    vWave(pres, slide, m(4.25), m(7.75), [m(1.5), 2.6], [m(9.3), 5.0], P[2], flip);
    vWave(pres, slide, m(3.0), m(3.9), [m(2.0), 2.2], [m(4.6), 4.6], tint(P[3], 0.35), flip);
    vWave(pres, slide, m(1.3), m(3.25), [m(1.6), 2.5], [m(3.0), 5.0], P[3], flip);
  }
  // the brand in a corner: its logo, or its name
  function vBrand(slide, T, x, y, w, h, align) {
    if (T.logo) logo(slide, T.logo, x, y, w, h, align, T.tile, T.pres);
    else slide.addText(T.name, { x: x, y: y, w: w, h: h, fontFace: FONT, fontSize: 14, bold: true, color: T.P[0], align: align === 'l' ? 'left' : 'right', valign: 'middle' });
  }

  // white content slide: title on the right, the palette rule under it,
  // the brand top left, the page number in a coloured circle. Returns the body top.
  function vFrame(pres, slide, n, T, ttl, sub) {
    var P = T.P;
    slide.background = { color: V_BG };
    // a soft corner of colour, top left
    slide.addShape(pres.shapes.CUSTOM_GEOMETRY, { x: 0, y: 0, w: 1.6, h: 1.1, points: [{ x: 0, y: 0 }, { x: 1.6, y: 0 }, { x: 0, y: 1.1, curve: { type: 'cubic', x1: 1.0, y1: 0.15, x2: 0.55, y2: 0.9 } }, { close: true }], fill: { color: tint(P[3], 0.55) }, line: { type: 'none' } });
    slide.addShape(pres.shapes.CUSTOM_GEOMETRY, { x: 0, y: 0, w: 0.95, h: 0.62, points: [{ x: 0, y: 0 }, { x: 0.95, y: 0 }, { x: 0, y: 0.62, curve: { type: 'cubic', x1: 0.6, y1: 0.1, x2: 0.3, y2: 0.5 } }, { close: true }], fill: { color: tint(P[2], 0.25) }, line: { type: 'none' } });
    var x = 3.1, w = W - 0.6 - x, y = 0.38;
    ttl = s(ttl);
    var f = fit(ttl, w, 0.7, 30, 18, { bold: true, lines: 1 }), th = 0.7;
    if (f.lines > 1) { f = fit(ttl, w, 1.1, 24, 15, { bold: true, lines: 2 }); th = 1.1; }
    slide.addText(ttl, { x: x, y: y, w: w, h: th, fontFace: FONT, fontSize: f.size, bold: true, color: V_INK, align: 'right', valign: 'middle' });
    y += th + 0.06;
    // the rule: three short bars in the palette
    [[0, 0.75], [1, 0.32], [2, 0.18]].forEach(function (b, i, all) {
      var right = W - 0.6 - all.slice(0, i).reduce(function (t, q) { return t + q[1] + 0.07; }, 0);
      slide.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: right - b[1], y: y, w: b[1], h: 0.07, rectRadius: 0.035, fill: { color: P[b[0]] }, line: { type: 'none' } });
    });
    y += 0.14;
    if (sub) {
      var fs = fit(s(sub), w, 0.6, 14, 10, { lines: 2 }), sh = fs.lines > 1 ? 0.6 : 0.38;
      slide.addText(s(sub), { x: x, y: y, w: w, h: sh, fontFace: FONT, fontSize: fs.size, color: V_SOFT, align: 'right', valign: 'top' });
      y += sh;
    }
    vBrand(slide, T, 0.5, 0.42, 2.4, 0.62, 'l');
    slide.addShape(pres.shapes.OVAL, { x: 0.45, y: H - 0.62, w: 0.38, h: 0.38, fill: { color: P[0] }, line: { type: 'none' } });
    slide.addText(String(n), { x: 0.45, y: H - 0.62, w: 0.38, h: 0.38, fontFace: FONT, fontSize: 10, bold: true, color: 'FFFFFF', align: 'center', valign: 'middle', rtlMode: false });
    if (!T.al) slide.addText('A.L Systems', { x: W - 2.6, y: H - 0.5, w: 2.0, h: 0.3, fontFace: FONT, fontSize: 8, color: 'C4C8CF', align: 'right' });
    return y + 0.22;
  }
  var V_BOTTOM = H - 0.75;

  function vCard(pres, slide, x, y, w, h, fill, line) {
    slide.addShape(pres.shapes.ROUNDED_RECTANGLE, {
      x: x, y: y, w: w, h: h, rectRadius: 0.16, fill: { color: fill || 'FFFFFF' }, line: line ? { color: line, width: 1 } : { color: V_LINE, width: 0.75 },
      shadow: { type: 'outer', color: '1F2A44', opacity: 0.07, blur: 10, offset: 2, angle: 90 }
    });
  }

  function vCoverLike(pres, sl, deck, T, closing) {
    var slide = newSlide(pres), P = T.P;
    slide.background = { color: 'FFFFFF' };
    vWaves(pres, slide, P, false, 0.84);
    var x = 7.0, w = W - 0.7 - x;
    vBrand(slide, T, W - 0.7 - 3.2, 0.5, 3.2, 1.0, 'r');
    var title = s(sl.title || (closing ? 'תודה' : deck.title)), sub = s(sl.subtitle || (closing ? '' : deck.subtitle));
    var ft = fit(title, w, closing ? 1.4 : 1.9, closing ? 54 : 40, 22, { bold: true, lines: closing ? 1 : 3 });
    var th = Math.max(0.9, ft.lines * ft.size * LH / 72 + 0.15), y = closing ? 2.75 : 2.35;
    slide.addText(title, { x: x, y: y, w: w, h: th, fontFace: FONT, fontSize: ft.size, bold: true, color: P[0], align: 'right', valign: 'middle', italic: closing });
    y += th + 0.12;
    slide.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: W - 0.7 - 1.1, y: y, w: 1.1, h: 0.09, rectRadius: 0.045, fill: { color: P[1] }, line: { type: 'none' } });
    y += 0.25;
    if (sub) {
      var fs = fit(sub, w, 1.0, 18, 11, { lines: 3 });
      slide.addText(sub, { x: x, y: y, w: w, h: 1.0, fontFace: FONT, fontSize: fs.size, color: V_SOFT, align: 'right', valign: 'top' });
      y += 1.0;
    }
    var date = s(deck.date_label);
    if (!closing && date) {
      var dw = Math.min(w, textW(date, 13, true) + 0.6);
      slide.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: W - 0.7 - dw, y: y + 0.05, w: dw, h: 0.46, rectRadius: 0.23, fill: { color: tint(P[2], 0.55) }, line: { type: 'none' } });
      slide.addText(date, { x: W - 0.7 - dw, y: y + 0.05, w: dw, h: 0.46, fontFace: FONT, fontSize: 13, bold: true, color: V_INK, align: 'center', valign: 'middle' });
    }
    slide.addText(T.al ? 'al-systems.co.il' : 'הוכן ע״י A.L Systems', { x: x, y: H - 0.65, w: w, h: 0.3, fontFace: FONT, fontSize: 9, color: '9CA3AF', align: 'right' });
    if (sl.notes) slide.addNotes(s(sl.notes));
  }

  function vSection(pres, sl, n, T, part) {
    var slide = newSlide(pres), P = T.P;
    slide.background = { color: tint(P[0], 0.92) };
    vWaves(pres, slide, P, true, 0.62);
    var num = ('0' + part).slice(-2), x = 0.8, w = 6.6;
    slide.addText(num, { x: x, y: 1.7, w: 2.6, h: 1.4, fontFace: FONT, fontSize: 80, bold: true, color: P[1], align: 'left', valign: 'middle', rtlMode: false });
    var ft = fit(s(sl.title), w, 1.5, 40, 22, { bold: true, lines: 2 });
    slide.addText(s(sl.title), { x: x, y: 3.15, w: w, h: 1.5, fontFace: FONT, fontSize: ft.size, bold: true, color: V_INK, align: 'right', valign: 'top' });
    if (sl.subtitle) slide.addText(s(sl.subtitle), { x: x, y: 4.7, w: w, h: 0.9, fontFace: FONT, fontSize: fit(s(sl.subtitle), w, 0.9, 18, 11, { lines: 2 }).size, color: V_SOFT, align: 'right', valign: 'top' });
    if (sl.notes) slide.addNotes(s(sl.notes));
  }

  // a number tile: a coloured dot and value, the label under it
  function vStat(pres, slide, T, k, i, x, y, w, h) {
    var c = T.P[i % T.P.length];
    vCard(pres, slide, x, y, w, h);
    slide.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: x, y: y, w: w, h: 0.12, rectRadius: 0.06, fill: { color: c }, line: { type: 'none' } });
    var note = s(k.note), up = /^\s*\+|▲|↑|עלי|גידול/.test(note), down = /^\s*[-−]|▼|↓|ירי|קיטון/.test(note);
    // a low tile (on a dashboard) gets a one-line label and note, so the number keeps its room
    var low = h < 2.3, lh = low ? 0.38 : 0.62, nh = note ? (low ? 0.3 : 0.5) : 0;
    var fl = fit(s(k.label), w - 0.4, lh, low ? 12 : 14, 8.5, { lines: low ? 1 : 2 }), fn = note ? fit(note, w - 0.4, nh, low ? 10 : 11, 8, { lines: low ? 1 : 2 }) : null;
    var vh = h - (low ? 0.22 : 0.35) - lh - nh - 0.08;
    var fv = fit(s(k.value), w - 0.4, vh, 46, 16, { bold: true, lines: 1 });
    slide.addText(s(k.value), { x: x + 0.2, y: y + (low ? 0.17 : 0.25), w: w - 0.4, h: vh, fontFace: FONT, fontSize: fv.size, bold: true, color: c === T.P[2] || c === T.P[3] ? mix(c, '000000', 0.25) : c, align: 'center', valign: 'middle' });
    slide.addText(s(k.label), { x: x + 0.2, y: y + (low ? 0.17 : 0.25) + vh, w: w - 0.4, h: lh, fontFace: FONT, fontSize: fl.size, bold: true, color: V_INK, align: 'center', valign: 'top' });
    if (fn) slide.addText(note, { x: x + 0.2, y: y + h - nh - 0.08, w: w - 0.4, h: nh, fontFace: FONT, fontSize: fn.size, bold: up || down, color: up ? GREEN : down ? RED : V_SOFT, align: 'center', valign: 'middle' });
  }
  function vStatsRow(pres, slide, T, st, x, y, w, h) {
    var gap = 0.25, cw = (w - gap * (st.length - 1)) / st.length;
    st.forEach(function (k, i) { vStat(pres, slide, T, k, i, x + w - cw - i * (cw + gap), y, cw, h); });
  }

  function vChart(pres, slide, T, ch, x, y, w, h) {
    var P = T.P;
    vCard(pres, slide, x, y, w, h);
    var labels = arr(ch.labels).map(s), type = ch.type;
    var ser = arr(ch.series).filter(function (q) { return q && arr(q.values).length; }).map(function (q) {
      return { name: s(q.name), labels: labels, values: arr(q.values).map(function (v) { return Number(v) || 0; }), as: q.as };
    });
    var top = y + 0.15;
    if (ch.title) {
      slide.addText(s(ch.title), { x: x + 0.2, y: y + 0.12, w: w - 0.4, h: 0.38, fontFace: FONT, fontSize: fit(s(ch.title), w - 0.4, 0.38, 14, 9, { bold: true, lines: 1 }).size, bold: true, color: V_INK, align: 'right' });
      top += 0.38;
    }
    if (!ser.length) return;
    var box = { x: x + 0.15, y: top, w: w - 0.3, h: y + h - top - 0.12 }, nl = labels.length;
    var base = {
      showLegend: ser.length > 1 || type === 'pie', legendPos: 't', legendFontFace: FONT, legendFontSize: 10, legendColor: V_SOFT,
      catAxisLabelFontFace: FONT, catAxisLabelFontSize: nl > 12 ? 8 : 10, catAxisLabelColor: V_SOFT, valAxisLabelFontFace: FONT, valAxisLabelFontSize: 8, valAxisLabelColor: 'A0A6B4',
      valGridLine: { color: 'EEF0F4', size: 0.5 }, catGridLine: { style: 'none' }, catAxisLineShow: true, catAxisLineColor: 'DDE1E8', valAxisLineShow: false,
      dataLabelFontFace: FONT, dataLabelFontSize: nl > 12 ? 7.5 : 9, dataLabelColor: V_INK, catAxisOrientation: 'minMax'
    };
    var all = [].concat.apply([], ser.map(function (q) { return q.values; })), fmt = numFmt(all);
    // shares written as fractions (0.56) under a title about percent show as 56%
    if (all.every(function (v) { return v >= 0 && v <= 1; }) && /%|אחוז/.test(s(ch.title) + ser.map(function (q) { return q.name; }).join(' '))) fmt = '0%';
    if (type === 'pie') {
      slide.addChart(pres.charts.DOUGHNUT, ser.slice(0, 1), Object.assign({}, box, base, { chartColors: P, holeSize: 55, showPercent: true, showValue: false, legendPos: 'r', dataLabelColor: 'FFFFFF', catAxisOrientation: undefined }));
      return;
    }
    if (type === 'combo') {
      var bars = ser.filter(function (q) { return q.as !== 'line'; }), lines = ser.filter(function (q) { return q.as === 'line'; });
      if (!bars.length) bars = ser.slice(0, 1);
      var pct = lines.length && lines.every(function (q) { return q.values.every(function (v) { return Math.abs(v) <= 1.5; }); });
      var lf = pct ? '0%' : numFmt([].concat.apply([], lines.map(function (q) { return q.values; })));
      var maxBar = Math.max.apply(null, [].concat.apply([0], bars.map(function (q) { return q.values; })));
      var types = [{ type: pres.charts.BAR, data: bars, options: { chartColors: bars.length === 1 ? [P[0]] : P, barGrouping: 'clustered', barGapWidthPct: 40, showValue: nl <= 14, dataLabelPosition: 'inEnd', dataLabelColor: 'FFFFFF', dataLabelFormatCode: numFmt([].concat.apply([], bars.map(function (q) { return q.values; }))) } }];
      if (lines.length) types.push({ type: pres.charts.LINE, data: lines, options: { chartColors: [P[2]], lineSize: 3, lineDataSymbol: 'circle', lineDataSymbolSize: 9, secondaryValAxis: true, secondaryCatAxis: true, showValue: nl <= 14, dataLabelPosition: 't', dataLabelFormatCode: lf } });
      slide.addChart(types, Object.assign({}, box, base, {
        showLegend: true,
        // the bars keep to the lower part, so the percent line above them never crosses them
        valAxes: lines.length ? [{ showValAxisTitle: false, valGridLine: { color: 'EEF0F4', size: 0.5 }, valAxisMinVal: 0, valAxisMaxVal: maxBar > 0 ? Math.ceil(maxBar * 1.5 / 50) * 50 : undefined }, { showValAxisTitle: false, valGridLine: { style: 'none' }, valAxisLabelFormatCode: lf, valAxisMinVal: 0 }] : undefined,
        catAxes: lines.length ? [{ catAxisTitle: '' }, { catAxisHidden: true }] : undefined
      }));
      return;
    }
    var single = ser.length === 1 && type !== 'line';
    var opts = Object.assign({}, box, base, {
      // one series: every bar in its own palette colour; several: one colour each
      chartColors: single ? P.concat(P.map(function (c) { return tint(c, 0.3); })) : P, barDir: type === 'hbar' ? 'bar' : 'col', barGapWidthPct: nl > 12 ? 35 : 55, barGrouping: 'clustered',
      showValue: nl <= (ser.length > 2 ? 14 : 18), dataLabelPosition: type === 'line' ? 't' : 'outEnd', dataLabelFormatCode: fmt, valAxisLabelFormatCode: fmt,
      lineSize: 3, lineDataSymbol: 'circle', lineDataSymbolSize: 8
    });
    if (opts.showValue && type !== 'line') { opts.valAxisHidden = true; opts.valGridLine = { style: 'none' }; }
    // right to left: the first item on top, the bars grow from the names on the right
    if (type === 'hbar') { opts.catAxisOrientation = 'maxMin'; opts.valAxisOrientation = 'maxMin'; opts.catAxisLabelPos = 'low'; opts.valAxisHidden = true; opts.valGridLine = { style: 'none' }; }
    if (ch.trend === true && nl >= 3 && type !== 'hbar') {
      var mainS = ser[ser.length - 1];
      var t1 = { type: type === 'line' ? pres.charts.LINE : pres.charts.BAR, data: ser, options: { chartColors: opts.chartColors, barGapWidthPct: opts.barGapWidthPct, barGrouping: 'clustered', showValue: opts.showValue, dataLabelPosition: type === 'line' ? 't' : 'inEnd', dataLabelColor: type === 'line' ? V_INK : 'FFFFFF', dataLabelFormatCode: fmt, lineSize: 3, lineDataSymbol: 'circle' } };
      var t2 = { type: pres.charts.LINE, data: [{ name: 'מגמה', labels: labels, values: trendLine(mainS.values) }], options: { chartColors: [V_INK], lineSize: 1.75, lineDash: 'dash', lineDataSymbol: 'none', showValue: false } };
      opts.showLegend = true;
      delete opts.dataLabelPosition;
      slide.addChart([t1, t2], opts);
      return;
    }
    slide.addChart(type === 'line' ? pres.charts.LINE : pres.charts.BAR, ser, opts);
  }

  // a bullet "heading: detail" (or "heading | detail" / "heading – detail") splits in two
  function vSplit(t) {
    var m = /^(.{2,48}?)\s*(?:\||:|\s[–-]\s)\s*(.+)$/.exec(s(t));
    return m ? { head: m[1].trim(), body: m[2].trim() } : { head: s(t), body: '' };
  }
  // numbered cards, two columns, right to left
  function vNumbered(pres, slide, T, items, x, y, w, h) {
    var P = T.P, nItems = items.length, cols = nItems > 3 ? 2 : 1, rows = Math.ceil(nItems / cols);
    var gap = 0.22, cw = (w - gap * (cols - 1)) / cols, ch = Math.min(1.45, (h - gap * (rows - 1)) / rows);
    items.forEach(function (t, i) {
      var c = i % cols, r = Math.floor(i / cols), cx = x + w - cw - c * (cw + gap), cy = y + r * (ch + gap), col = P[i % P.length], sp = vSplit(t);
      vCard(pres, slide, cx, cy, cw, ch);
      var bw = Math.min(0.9, ch - 0.3);
      slide.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: cx + cw - bw - 0.18, y: cy + (ch - bw) / 2, w: bw, h: bw, rectRadius: 0.14, fill: { color: col }, line: { type: 'none' } });
      slide.addText(String(i + 1), { x: cx + cw - bw - 0.18, y: cy + (ch - bw) / 2, w: bw, h: bw, fontFace: FONT, fontSize: Math.min(28, bw * 34), bold: true, color: 'FFFFFF', align: 'center', valign: 'middle', rtlMode: false });
      var tx = cx + 0.2, tw = cw - bw - 0.55;
      if (sp.body) {
        var fh = fit(sp.head, tw, 0.42, 17, 11, { bold: true, lines: 1 }), fb = fit(sp.body, tw, ch - 0.62, 13, 8.5, {});
        slide.addText(sp.head, { x: tx, y: cy + 0.12, w: tw, h: 0.42, fontFace: FONT, fontSize: fh.size, bold: true, color: V_INK, align: 'right', valign: 'middle' });
        slide.addText(sp.body, { x: tx, y: cy + 0.52, w: tw, h: ch - 0.62, fontFace: FONT, fontSize: fb.size, color: V_SOFT, align: 'right', valign: 'top' });
      } else {
        var f1 = fit(sp.head, tw, ch - 0.2, 17, 9, {});
        slide.addText(sp.head, { x: tx, y: cy + 0.1, w: tw, h: ch - 0.2, fontFace: FONT, fontSize: f1.size, color: V_INK, align: 'right', valign: 'middle' });
      }
    });
  }
  function vBullets(pres, sl, n, T) {
    var slide = newSlide(pres), top = vFrame(pres, slide, n, T, sl.title, sl.subtitle);
    var items = nonEmpty(sl.bullets), own = ownPic(T, sl), x = 0.6, w = W - 1.2;
    if (own) { fitPic(pres, slide, own, x, top, 4.6, V_BOTTOM - top); x += 4.85; w -= 4.85; }
    if (items.length <= 8) vNumbered(pres, slide, T, items, x, top, w, V_BOTTOM - top);
    else {
      vCard(pres, slide, x, top, w, V_BOTTOM - top);
      var size = fitList(items, w - 0.6, V_BOTTOM - top - 0.4, 18, 9);
      slide.addText(bulletRuns(items, size, V_INK), { x: x + 0.3, y: top + 0.2, w: w - 0.6, h: V_BOTTOM - top - 0.4, fontFace: FONT, align: 'right', valign: 'top' });
    }
    if (sl.notes) slide.addNotes(s(sl.notes));
  }

  // a table as rows of cards: the name on the right, numbers in pills
  var V_NUM = /^[\s+\-−]?[\d.,]+\s*%?\s*$|^[\d.,]+\s*₪$/;
  function vRows(pres, slide, T, t, rows, total, x, y, w, h) {
    var P = T.P, heads = arr(t.headers).map(s), nc = Math.max(heads.length, rows.reduce(function (m, r) { return Math.max(m, r.length); }, 0));
    var list = rows.concat(total ? [total] : []), nr = list.length + (heads.length ? 1 : 0);
    var rh = Math.min(0.62, (h - 0.05) / Math.max(1, nr)), gap = Math.min(0.1, rh * 0.18), cellH = rh - gap;
    // first column (the name) gets the room it needs, the rest share the remainder
    var nameW = Math.min(w * 0.55, Math.max(2.2, list.concat(heads.length ? [heads] : []).reduce(function (m, r) { return Math.max(m, textW(s(r[0]), 13, true) + 0.5); }, 0)));
    var restW = Math.min(2.3, (w - nameW - 0.3) / Math.max(1, nc - 1));
    var numeric = []; for (var c = 1; c < nc; c++) numeric[c] = rows.every(function (r) { return !s(r[c]).trim() || V_NUM.test(s(r[c])); });
    var fsz = Math.max(9, Math.min(14, cellH * 30)), cy = y;
    if (heads.length) {
      heads.forEach(function (hd, ci) {
        var cx = ci === 0 ? x + w - nameW : x + w - nameW - 0.3 - ci * restW;
        slide.addText(hd, { x: cx, y: cy, w: ci === 0 ? nameW - 0.25 : restW, h: cellH, fontFace: FONT, fontSize: fit(hd, ci === 0 ? nameW : restW, cellH, fsz - 1, 8, { bold: true, lines: 2 }).size, bold: true, color: V_SOFT, align: ci === 0 ? 'right' : 'center', valign: 'middle' });
      });
      cy += rh;
    }
    list.forEach(function (r, ri) {
      var isTotal = total && ri === list.length - 1;
      slide.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: x, y: cy, w: w, h: cellH, rectRadius: Math.min(0.14, cellH / 2), fill: { color: isTotal ? tint(P[0], 0.85) : ri % 2 ? 'FFFFFF' : 'F4F6FA' }, line: { color: V_LINE, width: 0.5 } });
      slide.addShape(pres.shapes.RECTANGLE, { x: x + w - 0.09, y: cy + cellH * 0.2, w: 0.06, h: cellH * 0.6, fill: { color: P[ri % P.length] }, line: { type: 'none' } });
      for (var ci = 0; ci < nc; ci++) {
        var v = s(r[ci]);
        if (ci === 0) {
          slide.addText(v, { x: x + w - nameW, y: cy, w: nameW - 0.25, h: cellH, fontFace: FONT, fontSize: fit(v, nameW - 0.25, cellH, fsz, 8, { bold: isTotal, lines: 2 }).size, bold: !!isTotal, color: V_INK, align: 'right', valign: 'middle' });
          continue;
        }
        var cx = x + w - nameW - 0.3 - ci * restW;
        if (numeric[ci] && v.trim()) {
          var pw = Math.min(restW - 0.2, Math.max(0.75, textW(v, fsz, true) + 0.35)), ph = Math.min(0.42, cellH - 0.12), col = P[(ci - 1) % P.length];
          slide.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: cx + (restW - pw) / 2, y: cy + (cellH - ph) / 2, w: pw, h: ph, rectRadius: ph / 2, fill: { color: isTotal ? V_INK : col }, line: { type: 'none' } });
          slide.addText(v, { x: cx + (restW - pw) / 2, y: cy + (cellH - ph) / 2, w: pw, h: ph, fontFace: FONT, fontSize: Math.min(fsz, ph * 30), bold: true, color: col === P[2] || col === P[3] ? V_INK : 'FFFFFF', align: 'center', valign: 'middle', rtlMode: false });
        } else {
          slide.addText(v, { x: cx, y: cy, w: restW, h: cellH, fontFace: FONT, fontSize: fit(v, restW, cellH, fsz - 1, 8, { lines: 2 }).size, color: V_INK, align: 'center', valign: 'middle' });
        }
      }
      cy += rh;
    });
    return cy - y;
  }
  function vTableSlides(pres, sl, n, T) {
    var t = sl.table || {}, tp = tableParts(t), rows = tp.rows, per = 9, chunks = [];
    if (!rows.length) chunks.push([]);
    else { var k = Math.ceil(rows.length / per), size = Math.ceil(rows.length / k); for (var i = 0; i < rows.length; i += size) chunks.push(rows.slice(i, i + size)); }
    chunks.forEach(function (part, ci) {
      var last = ci === chunks.length - 1, slide = newSlide(pres);
      var top = vFrame(pres, slide, n + ci, T, s(sl.title) + (ci ? ' (המשך)' : ''), ci ? '' : sl.subtitle);
      if (t.title) { slide.addText(s(t.title), { x: 0.6, y: top - 0.05, w: W - 1.2, h: 0.4, fontFace: FONT, fontSize: 15, bold: true, color: T.P[0], align: 'right' }); top += 0.4; }
      var used = vRows(pres, slide, T, t, part, last ? tp.total : null, 0.6, top, W - 1.2, V_BOTTOM - top - (last && t.note ? 0.4 : 0));
      if (last && t.note) slide.addText(s(t.note), { x: 0.6, y: top + used + 0.05, w: W - 1.2, h: 0.35, fontFace: FONT, fontSize: 10, color: V_SOFT, align: 'right' });
      if (sl.notes && !ci) slide.addNotes(s(sl.notes));
    });
    return chunks.length;
  }

  function vStats(pres, sl, n, T) {
    var slide = newSlide(pres), top = vFrame(pres, slide, n, T, sl.title, sl.subtitle), st = arr(sl.stats).slice(0, 4), items = nonEmpty(sl.bullets);
    var h = items.length ? Math.min(2.6, (V_BOTTOM - top) * 0.55) : Math.min(3.2, V_BOTTOM - top);
    vStatsRow(pres, slide, T, st, 0.6, top + (items.length ? 0 : (V_BOTTOM - top - h) / 3), W - 1.2, h);
    if (items.length) vNumbered(pres, slide, T, items.slice(0, 4), 0.6, top + h + 0.3, W - 1.2, V_BOTTOM - top - h - 0.3);
    if (sl.notes) slide.addNotes(s(sl.notes));
  }

  function vChartSlide(pres, sl, n, T) {
    var slide = newSlide(pres), top = vFrame(pres, slide, n, T, sl.title, sl.subtitle), items = nonEmpty(sl.bullets), side = items.length ? 3.6 : 0;
    vChart(pres, slide, T, sl.chart || {}, 0.6, top, W - 1.2 - (side ? side + 0.25 : 0), V_BOTTOM - top);
    if (side) vNumbered(pres, slide, T, items.slice(0, 4), W - 0.6 - side, top, side, V_BOTTOM - top);
    if (sl.notes) slide.addNotes(s(sl.notes));
  }

  function vDashboard(pres, sl, n, T) {
    var slide = newSlide(pres), top = vFrame(pres, slide, n, T, sl.title, sl.subtitle), st = arr(sl.stats).slice(0, 4);
    var hasC = sl.chart && arr(sl.chart.series).some(function (q) { return arr(q.values).length; }), tp = tableParts(sl.table || {});
    var y = top;
    if (st.length) { var sh = hasC || tp.rows.length ? 1.75 : 3; vStatsRow(pres, slide, T, st, 0.6, y, W - 1.2, sh); y += sh + 0.25; }
    var restH = V_BOTTOM - y;
    if (hasC && tp.rows.length) {
      vChart(pres, slide, T, sl.chart, 0.6, y, 6.0, restH);
      vRows(pres, slide, T, sl.table, tp.rows.slice(0, 6), tp.total, 6.85, y, W - 0.6 - 6.85, restH);
    } else if (hasC) vChart(pres, slide, T, sl.chart, 0.6, y, W - 1.2, restH);
    else if (tp.rows.length) vRows(pres, slide, T, sl.table, tp.rows.slice(0, 7), tp.total, 0.6, y, W - 1.2, restH);
    if (sl.notes) slide.addNotes(s(sl.notes));
    return 1;
  }

  function vColumns(pres, sl, n, T) {
    var slide = newSlide(pres), top = vFrame(pres, slide, n, T, sl.title, sl.subtitle), cols = arr(sl.columns).slice(0, 3);
    var gap = 0.3, cw = (W - 1.2 - gap * (cols.length - 1)) / Math.max(1, cols.length), h = V_BOTTOM - top;
    cols.forEach(function (c, i) {
      var x = W - 0.6 - cw - i * (cw + gap), col = T.P[i % T.P.length], items = nonEmpty(c.bullets);
      vCard(pres, slide, x, top, cw, h);
      slide.addShape(pres.shapes.ROUNDED_RECTANGLE, { x: x + 0.2, y: top + 0.2, w: cw - 0.4, h: 0.62, rectRadius: 0.31, fill: { color: col }, line: { type: 'none' } });
      slide.addText(s(c.heading), { x: x + 0.3, y: top + 0.2, w: cw - 0.6, h: 0.62, fontFace: FONT, fontSize: fit(s(c.heading), cw - 0.6, 0.62, 17, 10, { bold: true, lines: 1 }).size, bold: true, color: col === T.P[2] || col === T.P[3] ? V_INK : 'FFFFFF', align: 'center', valign: 'middle' });
      if (items.length) {
        var size = fitList(items, cw - 0.5, h - 1.2, 16, 9);
        slide.addText(bulletRuns(items, size, V_INK), { x: x + 0.25, y: top + 1.0, w: cw - 0.5, h: h - 1.2, fontFace: FONT, align: 'right', valign: 'top' });
      }
    });
    if (sl.notes) slide.addNotes(s(sl.notes));
  }

  function vImage(pres, sl, n, T) {
    var slide = newSlide(pres), top = vFrame(pres, slide, n, T, sl.title, sl.subtitle), own = ownPic(T, sl), items = nonEmpty(sl.bullets), side = items.length ? 3.8 : 0;
    if (own) fitPic(pres, slide, own, 0.6, top, W - 1.2 - (side ? side + 0.25 : 0), V_BOTTOM - top);
    if (side) vNumbered(pres, slide, T, items.slice(0, 4), W - 0.6 - side, top, side, V_BOTTOM - top);
    if (sl.notes) slide.addNotes(s(sl.notes));
  }

  function buildVivid(pres, slides, deck, T) {
    var n = 1, part = 0;
    slides.forEach(function (sl) {
      switch (sl.layout) {
        case 'cover': vCoverLike(pres, sl, deck, T, false); n++; break;
        case 'closing': vCoverLike(pres, sl, deck, T, true); n++; break;
        case 'section': vSection(pres, sl, n, T, ++part); n++; break;
        case 'dashboard': n += vDashboard(pres, sl, n, T); break;
        case 'table': n += vTableSlides(pres, sl, n, T); break;
        case 'stats': vStats(pres, sl, n, T); n++; break;
        case 'two_columns': vColumns(pres, sl, n, T); n++; break;
        case 'chart': vChartSlide(pres, sl, n, T); n++; break;
        case 'image': vImage(pres, sl, n, T); n++; break;
        default: vBullets(pres, sl, n, T); n++;
      }
    });
  }

  // deck: {title, subtitle, date_label, photos?, images?:[{src,w,h,name}], slides:[{layout, image?,...}]}
  // assets: {mark: A.L mark (data URL), brand: {name, color, dark, logo, logo_dark, images, site, palette?} or null,
  //          photos: false to leave the brand photos out, design: 'classic' (default) | 'vivid'}
  function buildDeck(PptxGenJS, deck, assets) {
    assets = assets || {};
    var T = theme(Object.assign({}, assets.brand || {}, { mark: assets.mark }), assets.photos === false || deck.photos === false ? false : true);
    var pres = new PptxGenJS();
    T.pres = pres;
    T.own = arr(deck.images);
    pres.layout = 'LAYOUT_WIDE';
    pres.rtlMode = true;
    pres.author = 'A.L Systems';
    pres.company = T.name;
    pres.title = s(deck.title);
    var slides = arr(deck.slides);
    if (!slides.length || slides[0].layout !== 'cover') slides = [{ layout: 'cover', title: deck.title, subtitle: deck.subtitle }].concat(slides);
    if ((assets.design || deck.design) === 'vivid') {
      T.P = vPalette(assets.brand, T);
      buildVivid(pres, slides, deck, T);
      return pres;
    }
    var n = 1, part = 0;
    slides.forEach(function (sl) {
      switch (sl.layout) {
        case 'cover': coverLike(pres, sl, deck, T, false); n++; break;
        case 'closing': coverLike(pres, sl, deck, T, true); n++; break;
        case 'section': slideSection(pres, sl, n, T, ++part); n++; break;
        case 'dashboard': n += slideDashboard(pres, sl, n, T); break;
        case 'table': n += slideTable(pres, sl, n, T); break;
        case 'stats': slideStats(pres, sl, n, T); n++; break;
        case 'two_columns': slideColumns(pres, sl, n, T); n++; break;
        case 'chart': slideChart(pres, sl, n, T); n++; break;
        case 'image': slideImage(pres, sl, n, T); n++; break;
        default: slideBullets(pres, sl, n, T); n++;
      }
    });
    return pres;
  }

  // ---------- editing ----------
  // In edit mode every text in the preview carries data-p="path.in.json" and
  // is contenteditable; readEdits() writes the texts back into the JSON, so
  // the downloads always come from the (edited) JSON.
  function esc(v) { return s(v).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function E(path, text, edit, tag, cls, num) {
    tag = tag || 'span';
    return '<' + tag + (cls ? ' class="' + cls + '"' : '') + (edit ? ' data-p="' + path + '" contenteditable="true"' + (num ? ' data-num="1"' : '') : '') + '>' +
      esc(text).replace(/\n/g, '<br>') + '</' + tag + '>';
  }
  function setPath(obj, path, val) {
    var keys = path.split('.'), o = obj;
    for (var i = 0; i < keys.length - 1; i++) {
      var k = keys[i], next = /^\d+$/.test(keys[i + 1]) ? [] : {};
      if (o[k] == null || typeof o[k] !== 'object') o[k] = next;
      o = o[k];
    }
    o[keys[keys.length - 1]] = val;
  }
  // root: element holding the preview; obj: the JSON to update (a copy)
  function readEdits(root, obj) {
    Array.prototype.forEach.call(root.querySelectorAll('[data-p]'), function (el) {
      var t = (el.innerText || el.textContent || '').replace(/ /g, ' ').replace(/\n{3,}/g, '\n\n').trim();
      if (el.getAttribute('data-num')) {
        var n = Number(t.replace(/[^\d.\-]/g, ''));
        setPath(obj, el.getAttribute('data-p'), isFinite(n) ? n : 0);
      } else setPath(obj, el.getAttribute('data-p'), t);
    });
    return obj;
  }

  // ---------- HTML preview of a deck (what the dashboard shows) ----------
  // brand: the client brand or null; the colours come in as CSS variables
  function deckPreview(deck, markUrl, edit, brand) {
    var T = theme(brand, deck.photos !== false), logo = T.logo || markUrl, ph = 0;
    T.own = arr(deck.images);
    var tileCss = T.tile && T.logo ? ' style="background:#' + T.tile + ';padding:2px 4px;border-radius:3px"' : '';
    var slides = arr(deck.slides), auto = !slides.length || slides[0].layout !== 'cover';
    if (auto) slides = [{ layout: 'cover', title: deck.title, subtitle: deck.subtitle }].concat(slides);
    var html = slides.map(function (sl, i) {
      var L = sl.layout, inner = '', P = auto ? (i === 0 ? null : 'slides.' + (i - 1)) : 'slides.' + i;
      var pth = function (k) { return P ? P + '.' + k : k; }; // auto cover edits the deck title
      var lis = function (list, key) { return '<ul>' + arr(list).map(function (b, k) { return E(pth(key + '.' + k), b, edit, 'li'); }).join('') + '</ul>'; };
      var stats = function () {
        return '<div class="sp-stats">' + arr(sl.stats).map(function (k, j) {
          return '<div>' + E(pth('stats.' + j + '.label'), k.label, edit, 'span') + E(pth('stats.' + j + '.value'), k.value, edit, 'b') + (k.note || edit ? E(pth('stats.' + j + '.note'), k.note, edit, 'small') : '') + '</div>';
        }).join('') + '</div>';
      };
      var table = function () {
        var t = sl.table || {};
        return '<table><tr>' + arr(t.headers).map(function (h, j) { return E(pth('table.headers.' + j), h, edit, 'th'); }).join('') + '</tr>' +
          arr(t.rows).map(function (r, ri) { return '<tr' + (t.total_row && ri === arr(t.rows).length - 1 ? ' class="sp-total"' : '') + '>' + arr(r).map(function (c, ci) { return E(pth('table.rows.' + ri + '.' + ci), c, edit, 'td'); }).join('') + '</tr>'; }).join('') + '</table>';
      };
      var chart = function () {
        var ch = sl.chart || {}, labels = arr(ch.labels), sers = arr(ch.series);
        if (edit) {
          return '<table class="sp-chart-edit"><tr><th></th>' + labels.map(function (l, j) { return E(pth('chart.labels.' + j), l, edit, 'th'); }).join('') + '</tr>' +
            sers.map(function (q, si) { return '<tr><th>' + esc(q.name) + '</th>' + arr(q.values).map(function (v, j) { return E(pth('chart.series.' + si + '.values.' + j), v, edit, 'td', '', true); }).join('') + '</tr>'; }).join('') + '</table>';
        }
        var bars = sers.filter(function (q) { return q.as !== 'line'; }), q0 = bars[bars.length - 1] || sers[0] || {};
        var vals = arr(q0.values).map(Number), mx = Math.max.apply(null, vals.concat([1]));
        return '<div class="sp-chart' + (ch.type === 'hbar' ? ' sp-h' : '') + '">' + (ch.title ? '<span>' + esc(ch.title) + '</span>' : '') +
          '<div>' + vals.map(function (v, j) { return '<i style="' + (ch.type === 'hbar' ? 'width' : 'height') + ':' + Math.max(4, Math.round(v / mx * 100)) + '%" title="' + esc(labels[j]) + ': ' + v + '"></i>'; }).join('') + '</div></div>';
      };
      if (L === 'cover' || L === 'closing' || L === 'section') {
        var im = ownPic(T, sl) || (T.images.length ? T.images[(ph++) % T.images.length] : null);
        inner = '<div class="sp-dark">' + (im ? '<i class="sp-ph" style="background-image:url(' + esc(im) + ')"></i>' : '') + (L !== 'section' && logo ? '<img src="' + esc(logo) + '" alt=""' + tileCss + '>' : '') +
          '<div>' + E(pth('title'), sl.title || (L === 'closing' ? 'תודה' : deck.title), edit, 'b') + E(pth('subtitle'), sl.subtitle || (L === 'cover' ? deck.subtitle : ''), edit, 'span') + '</div></div>';
      } else {
        var body = '';
        if (L === 'dashboard') body = '<div class="sp-dash"><div class="sp-dash-l">' + (arr(sl.stats).length ? stats() : '') + (sl.chart && arr(sl.chart.series).length ? chart() : lis(sl.bullets, 'bullets')) + '</div>' + (arr((sl.table || {}).rows).length ? '<div class="sp-dash-r">' + table() + '</div>' : '') + '</div>';
        else if (L === 'table' && sl.table) body = table();
        else if (L === 'stats') body = stats() + (arr(sl.bullets).length ? lis(sl.bullets, 'bullets') : '');
        else if (L === 'two_columns') {
          body = '<div class="sp-cols">' + arr(sl.columns).map(function (c, j) {
            return '<div>' + E(pth('columns.' + j + '.heading'), c.heading, edit, 'b') + '<ul>' + arr(c.bullets).map(function (b, k) { return E(pth('columns.' + j + '.bullets.' + k), b, edit, 'li'); }).join('') + '</ul></div>';
          }).join('') + '</div>';
        } else if (L === 'chart' && sl.chart) body = chart() + (arr(sl.bullets).length ? lis(sl.bullets, 'bullets') : '');
        else body = lis(sl.bullets, 'bullets');
        var pic = L !== 'dashboard' && L !== 'table' && L !== 'chart' ? ownPic(T, sl) : null;
        if (pic) body = '<div class="sp-withpic' + (L === 'image' ? ' sp-big' : '') + '"><div>' + body + '</div><img class="sp-pic" src="' + esc(pic) + '" alt=""></div>';
        inner = '<div class="sp-light">' + (T.logo || markUrl ? '<img class="sp-logo" src="' + esc(T.logo || markUrl) + '" alt=""' + (T.logo ? tileCss : '') + '>' : '') +
          E(pth('title'), sl.title, edit, 'h5') + (sl.subtitle || edit ? E(pth('subtitle'), sl.subtitle, edit, 'p', 'sp-sub') : '') + body + '<em>' + (i + 1) + '</em></div>';
      }
      return '<div class="sp-slide' + (edit ? ' sp-edit' : '') + (L === 'dashboard' ? ' sp-wide' : '') + '">' + inner + '</div>';
    }).join('');
    return html;
  }
  // CSS variables for the preview container
  function deckVars(brand) {
    var T = theme(brand);
    return '--sp-head:#' + T.head + ';--sp-accent:#' + T.accent + ';--sp-dark:#' + T.dark;
  }

  // ---------- money ----------
  function nis(n) { return (Math.round(Number(n || 0) * 100) / 100).toLocaleString('he-IL', { maximumFractionDigits: 2 }) + ' ₪'; }
  function newPricing(p) { return arr(p.rows).some(function (r) { return typeof r.quantity === 'number' || typeof r.unit_price === 'number'; }); }
  // {rows:[{...line}], sub, vat, total, vatPct, mode}
  function priceTotals(p, vatPct) {
    var v = Number(vatPct == null ? 18 : vatPct) / 100, mode = p.vat_mode || 'plus_vat';
    var rows = arr(p.rows).map(function (r) { return Number(r.quantity || 0) * Number(r.unit_price || 0); });
    var sum = rows.reduce(function (a, b) { return a + b; }, 0), sub, vat, total;
    if (mode === 'included') { total = sum; sub = sum / (1 + v); vat = total - sub; }
    else if (mode === 'none') { sub = sum; vat = 0; total = sum; }
    else { sub = sum; vat = sum * v; total = sum + vat; }
    return { lines: rows, sub: sub, vat: vat, total: total, vatPct: Math.round(v * 1000) / 10, mode: mode };
  }

  // ---------- documents (the A.L quote template) ----------
  var DOC_CSS = [
    '@page{size:A4;margin:14mm 12mm}',
    'body{margin:0;background:#eef1f4;color:#1b2430;font-family:Heebo,Arial,sans-serif;direction:rtl;line-height:1.65}',
    '.sheet{max-width:780px;margin:24px auto;background:#fff;border:1px solid #dde2e8;border-radius:4px;box-shadow:0 16px 40px -24px rgba(15,20,30,.25);padding:28px 44px 30px}',
    '.brandbar{width:100%;border-collapse:collapse;margin:0 0 22px;border-bottom:3px solid #c99a3a}',
    '.brandbar td{padding:0 0 14px;vertical-align:middle;border:none;background:none}',
    '.brandbar img{width:62px;height:55px;display:block}',
    '.brandbar .bt{padding-right:14px}',
    '.brandbar b{display:block;font-size:24px;font-weight:800;color:#142a45;letter-spacing:.3px;line-height:1.15}',
    '.brandbar span{display:block;font-size:13px;color:#9c7530;font-weight:600}',
    '.brandbar .bc{text-align:left;font-size:12px;color:#8992a0;line-height:1.7;direction:ltr}',
    'h1{font-weight:800;font-size:26px;line-height:1.3;margin:0 0 6px;color:#1c3d5e}',
    '.subtitle{font-size:14.5px;color:#4b5563;margin:0 0 18px}',
    '.meta-row{display:flex;justify-content:space-between;flex-wrap:wrap;gap:8px;font-size:13px;color:#4b5563;border-top:1px solid #dde2e8;border-bottom:1px solid #dde2e8;padding:10px 0;margin-bottom:26px}',
    '.meta-row strong{color:#1b2430}',
    '.section{margin:0 0 28px;page-break-inside:avoid}',
    'h2{font-weight:700;font-size:16px;color:#1c3d5e;margin:0 0 4px;padding-bottom:9px;border-bottom:3px solid #c99a3a;display:block;width:fit-content}',
    '.section p{margin:12px 0 0;font-size:14.5px;color:#4b5563}',
    '.section ul.bul{margin:12px 0 0;padding:0 18px 0 0;font-size:14.5px;color:#4b5563}',
    '.section ul.bul li{margin-bottom:6px}',
    'table{width:100%;border-collapse:collapse;font-size:13.5px;margin-top:14px}',
    'thead th{background:#1c3d5e;color:#fff;font-weight:700;font-size:13px;text-align:right;padding:10px 12px}',
    'tbody td{padding:10px 12px;border-bottom:1px solid #dde2e8;vertical-align:top}',
    'tbody tr:nth-child(even){background:#f4f6f8}',
    'td.num-col{font-weight:700;color:#1c3d5e;width:28px}',
    '.price-table th:last-child,.price-table td:last-child{text-align:left;white-space:nowrap}',
    '.price-table tfoot td{border-top:1px solid #dde2e8;padding:9px 12px;font-weight:700;color:#4b5563}',
    '.price-table tfoot tr.grand td{border-top:2px solid #1c3d5e;padding:13px 12px;font-weight:800;font-size:15.5px;background:#e7f5ec;color:#1f7a43}',
    '.price-note{margin-top:10px;font-size:12px;color:#8992a0}',
    '.terms-box{background:#eaf3fa;border-right:4px solid #1c3d5e;border-radius:3px;padding:16px 18px;margin-top:14px}',
    '.terms-box .cap{font-weight:700;font-size:14px;color:#1c3d5e;margin:0 0 10px}',
    '.terms-box ul{list-style:none;margin:0;padding:0;font-size:13.5px;color:#4b5563}',
    '.terms-box li{padding-right:14px;position:relative;margin-bottom:7px}',
    '.terms-box li:before{content:"\\2014";position:absolute;right:0;color:#1c3d5e}',
    '.callout{background:#fbf6ec;border-right:4px solid #c99a3a;border-radius:3px;padding:14px 18px;margin-top:14px;font-size:14.5px;color:#1b2430}',
    '.callout p{margin:0 0 8px;color:#1b2430}',
    '.sign-table td{border:1px solid #dde2e8;padding:14px 12px;font-weight:700;font-size:12.5px;color:#1c3d5e}',
    '.sign-table tr:first-child td{background:#f4f6f8}',
    '.foot{margin-top:26px;padding-top:14px;border-top:2px solid #c99a3a;display:flex;justify-content:space-between;flex-wrap:wrap;gap:8px;font-size:12px;color:#8992a0}',
    '.sources{font-size:12px;color:#8992a0;word-break:break-all}',
    '.shot{margin:22px 0 0;page-break-inside:avoid;break-inside:avoid}',
    '.shot .frame{border:1px solid #d5dbe3;border-radius:10px;overflow:hidden;background:#fff;box-shadow:0 14px 30px -18px rgba(20,42,69,.35)}',
    '.shot .bar{height:22px;background:#f1f4f7;border-bottom:1px solid #e3e8ee;direction:ltr;padding:0 10px;line-height:22px;font-size:0}',
    '.shot .bar i{display:inline-block;width:7px;height:7px;border-radius:50%;background:#cfd6df;margin-right:5px;vertical-align:middle}',
    '.shot img{display:block;width:100%;height:auto}',
    '.shot .cap{margin:0 0 10px;padding-right:32px;position:relative}',
    '.shot .no{position:absolute;right:0;top:1px;width:22px;height:22px;border-radius:50%;background:#c99a3a;color:#fff;font-size:12px;font-weight:800;text-align:center;line-height:22px}',
    '.shot .cap b{display:block;font-size:14px;color:#1c3d5e;font-weight:700;line-height:1.4}',
    '.shot .cap small{display:block;font-size:13px;color:#4b5563;line-height:1.55;margin-top:2px}',
    '[contenteditable]{outline:1px dashed rgba(201,154,58,.55);outline-offset:2px;border-radius:2px;cursor:text}',
    '[contenteditable]:hover{background:#fffaf0}[contenteditable]:focus{outline:2px solid #c99a3a;background:#fffdf7}',
    '@media print{body{background:#fff}.sheet{box-shadow:none;border:none;margin:0;max-width:none;padding:0}.gallery .keep{break-inside:avoid;page-break-inside:avoid}.shot{width:60%;margin-left:auto;margin-right:auto}.shot .frame{box-shadow:none}.shot .cap small{font-size:12px}}',
    '@media (max-width:560px){.sheet{padding:20px 18px}h1{font-size:21px}table{font-size:12px}thead th,tbody td{padding:7px}}'
  ].join('\n');

  // Word reads the same HTML but knows only simple CSS
  var WORD_CSS = '\nbody{background:#fff;font-family:Arial,sans-serif}.sheet{border:none;box-shadow:none;margin:0;padding:0;max-width:none}' +
    'h2{display:inline-block}.meta-row div{display:block}.shot .bar{display:none}.shot .cap{padding-right:0}.shot .no{position:static;display:inline-block;margin-left:6px}';

  // doc.images: the pictures the owner attached ({src: data URL, w, h}); a gallery section points at them by index
  function imgSrc(im) { return typeof im === 'string' ? im : (im && im.src) || ''; }
  function gallery(sec, P, edit, images) {
    return arr(sec.gallery).map(function (g, j) {
      var src = imgSrc(arr(images)[Number(g.image)]);
      if (!src) return '';
      var G = P + 'gallery.' + j + '.';
      return '<figure class="shot">' +
        (g.title || g.caption || edit ? '<figcaption class="cap"><span class="no">' + (j + 1) + '</span>' + E(G + 'title', g.title, edit, 'b') +
          (g.caption || edit ? E(G + 'caption', g.caption, edit, 'small') : '') + '</figcaption>' : '') +
        '<div class="frame"><div class="bar"><i></i><i></i><i></i></div><img src="' + esc(src) + '" alt="' + esc(g.title || '') + '"></div></figure>';
    }).join('');
  }

  function docSection(sec, i, edit, vatPct, images) {
    var P = 'sections.' + i + '.', k = sec.kind;
    var h = sec.heading || edit ? E(P + 'heading', sec.heading, edit, 'h2') : '', b = '';
    var paras = arr(sec.paragraphs).map(function (x, j) { return E(P + 'paragraphs.' + j, x, edit, 'p'); }).join('');
    var buls = function (cls) { return '<ul' + (cls ? ' class="' + cls + '"' : '') + '>' + arr(sec.bullets).map(function (x, j) { return E(P + 'bullets.' + j, x, edit, 'li'); }).join('') + '</ul>'; };
    if (k === 'bullets') b = paras + buls('bul');
    else if (k === 'table' && sec.table) {
      var t = sec.table, numbered = !!t.numbered;
      b = paras + '<table><thead><tr>' + (numbered ? '<th style="width:28px">#</th>' : '') + arr(t.headers).map(function (x, j) { return E(P + 'table.headers.' + j, x, edit, 'th'); }).join('') + '</tr></thead><tbody>' +
        arr(t.rows).map(function (r, ri) {
          return '<tr>' + (numbered ? '<td class="num-col">' + (ri + 1) + '</td>' : '') + arr(r).map(function (c, ci) {
            return '<td>' + (ci === 0 && numbered ? '<strong>' + E(P + 'table.rows.' + ri + '.' + ci, c, edit) + '</strong>' : E(P + 'table.rows.' + ri + '.' + ci, c, edit)) + '</td>';
          }).join('') + '</tr>';
        }).join('') + '</tbody></table>';
    } else if (k === 'pricing' && sec.pricing) {
      var p = sec.pricing;
      if (newPricing(p)) {
        var T = priceTotals(p, vatPct);
        b = paras + '<table class="price-table"><thead><tr><th>תיאור</th><th>כמות</th><th>מחיר ליחידה</th><th>סה"כ</th></tr></thead><tbody>' +
          arr(p.rows).map(function (r, ri) {
            var R = P + 'pricing.rows.' + ri + '.';
            return '<tr><td>' + E(R + 'description', r.description, edit) + '</td><td>' + E(R + 'quantity', r.quantity, edit, 'span', '', true) + ' ' + E(R + 'unit', r.unit, edit) + '</td>' +
              '<td>' + E(R + 'unit_price', r.unit_price, edit, 'span', '', true) + ' ₪</td><td>' + nis(T.lines[ri]) + '</td></tr>';
          }).join('') + '</tbody><tfoot>' +
          (T.mode === 'plus_vat' ? '<tr><td colspan="3">סה"כ לפני מע"מ</td><td>' + nis(T.sub) + '</td></tr><tr><td colspan="3">מע"מ ' + T.vatPct + '%</td><td>' + nis(T.vat) + '</td></tr>' : '') +
          '<tr class="grand"><td colspan="3">סה"כ לתשלום' + (T.mode === 'included' ? ' (כולל מע"מ)' : T.mode === 'none' ? '' : ' כולל מע"מ') + '</td><td>' + nis(T.total) + '</td></tr></tfoot></table>' +
          (p.note || edit ? E(P + 'pricing.note', p.note, edit, 'div', 'price-note') : '');
      } else { // results made before VAT was calculated
        b = paras + '<table class="price-table"><thead><tr><th>תיאור</th><th>כמות / שעות</th><th>מחיר</th><th>סה"כ</th></tr></thead><tbody>' +
          arr(p.rows).map(function (r) { return '<tr><td>' + esc(r.description) + '</td><td>' + esc(r.quantity) + '</td><td>' + esc(r.rate) + '</td><td>' + esc(r.total) + '</td></tr>'; }).join('') +
          '</tbody><tfoot><tr class="grand"><td colspan="3">סה"כ לתשלום</td><td>' + esc(p.total) + '</td></tr></tfoot></table>' + (p.note ? '<div class="price-note">' + esc(p.note) + '</div>' : '');
      }
    } else if (k === 'terms') {
      b = '<div class="terms-box">' + (arr(sec.paragraphs)[0] != null ? E(P + 'paragraphs.0', sec.paragraphs[0], edit, 'div', 'cap') : '') + buls() +
        (arr(sec.paragraphs)[1] != null ? '<p style="font-size:12px;color:#8992a0;margin:12px 0 0">' + E(P + 'paragraphs.1', sec.paragraphs[1], edit) + '</p>' : '') + '</div>';
    } else if (k === 'signature') {
      b = '<table class="sign-table"><tr><td colspan="2">' + E(P + 'paragraphs.0', arr(sec.paragraphs)[0] || 'סוג תשלום: העברה בנקאית', edit) + '</td></tr><tr><td>שם חברה</td><td>ח.פ</td></tr><tr><td>תאריך חתימה</td><td>חתימה</td></tr></table>';
    } else if (k === 'callout') {
      b = '<div class="callout">' + paras + '</div>';
    } else if (k === 'gallery') {
      var g = gallery(sec, P, edit, images);
      if (!g) return ''; // no pictures saved with this doc
      // the heading travels with the first picture, so a page never ends on a lone heading
      var cut = g.indexOf('</figure>') + 9;
      return '<div class="section gallery" style="page-break-inside:auto"><div class="keep">' + h + paras + g.slice(0, cut) + '</div>' + g.slice(cut) + '</div>';
    } else b = paras + (arr(sec.bullets).length ? buls('bul') : '');
    return '<div class="section">' + h + b + '</div>';
  }

  // The A.L Systems letterhead (as on the site header). A table, because Word ignores flexbox.
  function letterhead(markUrl) {
    return '<table class="brandbar"><tr>' +
      '<td style="width:62px"><img src="' + esc(markUrl) + '" width="62" height="55" alt="A.L Systems"></td>' +
      '<td class="bt"><b>A.L Systems</b><span>מערכות AI לעסקים</span></td>' +
      '<td class="bc">al-systems.co.il<br>050-9143496</td></tr></table>';
  }

  // doc: {title, subtitle, to, date, sections, sources, footer_note, quote_no?, to_company_no?, vat_pct?}
  // markUrl: absolute URL of assets/studio-mark.png
  function docHtml(doc, markUrl, forWord, edit) {
    var right = (doc.to || edit ? 'לכבוד: <strong>' + E('to', doc.to, edit) + '</strong>' : '') + (doc.to_company_no ? ' · ח.פ ' + esc(doc.to_company_no) : '');
    var left = (doc.quote_no ? 'הצעה מס\' <strong>' + esc(doc.quote_no) + '</strong>' + (doc.date ? ' · ' : '') : '') + (doc.date || edit ? 'תאריך: <strong>' + E('date', doc.date, edit) + '</strong>' : '');
    var meta = right || left ? '<div class="meta-row"><div>' + right + '</div><div>' + left + '</div></div>' : '';
    var src = nonEmpty(doc.sources);
    var body = '<div class="sheet">' + (markUrl ? letterhead(markUrl) : '') +
      E('title', doc.title, edit, 'h1') + (doc.subtitle || edit ? E('subtitle', doc.subtitle, edit, 'p', 'subtitle') : '') + meta +
      arr(doc.sections).map(function (sec, i) { return docSection(sec, i, edit, doc.vat_pct, doc.images); }).join('') +
      (src.length ? '<div class="section"><h2>מקורות</h2><ol class="sources">' + src.map(function (u) { return '<li>' + esc(u) + '</li>'; }).join('') + '</ol></div>' : '') +
      '<div class="foot"><div>' + E('footer_note', doc.footer_note || '', edit) + '</div><div>A.L Systems · al-systems.co.il</div></div></div>';
    return '<!DOCTYPE html><html lang="he" dir="rtl"><head><meta charset="utf-8"><title>' + esc(doc.title) + '</title>' +
      (forWord ? '' : '<link href="https://fonts.googleapis.com/css2?family=Heebo:wght@400;500;700;800&display=swap" rel="stylesheet">') +
      '<style>' + DOC_CSS + (forWord ? WORD_CSS : '') + '</style></head><body>' + body + '</body></html>';
  }

  // plain text of a doc, for "copy"
  function docText(doc) {
    var out = [s(doc.title), s(doc.subtitle), ''];
    if (doc.to) out.splice(2, 0, 'לכבוד: ' + doc.to);
    if (doc.quote_no) out.splice(2, 0, 'הצעה מס\' ' + doc.quote_no);
    arr(doc.sections).forEach(function (sec) {
      if (sec.heading) out.push(s(sec.heading));
      nonEmpty(sec.paragraphs).forEach(function (p) { out.push(p); });
      nonEmpty(sec.bullets).forEach(function (b) { out.push('• ' + b); });
      if (sec.kind === 'gallery') arr(sec.gallery).forEach(function (g, j) { out.push('[תמונה ' + (j + 1) + '] ' + s(g.title) + (g.caption ? ': ' + g.caption : '')); });
      if (sec.kind === 'table' && sec.table) {
        if (nonEmpty(sec.table.headers).length) out.push(arr(sec.table.headers).join(' | '));
        arr(sec.table.rows).forEach(function (r) { out.push(arr(r).join(' | ')); });
      }
      if (sec.kind === 'pricing' && sec.pricing && newPricing(sec.pricing)) {
        var T = priceTotals(sec.pricing, doc.vat_pct);
        arr(sec.pricing.rows).forEach(function (r, i) { out.push(s(r.description) + ' | ' + r.quantity + ' ' + s(r.unit) + ' × ' + nis(r.unit_price) + ' = ' + nis(T.lines[i])); });
        if (T.mode === 'plus_vat') { out.push('לפני מע"מ: ' + nis(T.sub)); out.push('מע"מ ' + T.vatPct + '%: ' + nis(T.vat)); }
        out.push('סה"כ לתשלום: ' + nis(T.total));
      }
      out.push('');
    });
    return out.join('\n').trim();
  }

  // ---------- real Word file (.docx) ----------
  // X: the docx library (window.docx); mark: ArrayBuffer of the A.L mark
  function buildDocx(X, doc, mark) {
    var NAVY = '1C3D5E', GOLD = 'C99A3A', SOFT = '4B5563', FAINT = '8992A0', LINE = 'DDE2E8';
    var F = 'Arial';
    function run(t, o) { o = o || {}; return new X.TextRun({ text: s(t), font: F, rightToLeft: true, size: o.size || 22, bold: !!o.bold, color: o.color || '1B2430' }); }
    function para(t, o) {
      o = o || {};
      return new X.Paragraph({
        bidirectional: true, alignment: o.align || X.AlignmentType.LEFT, spacing: { before: o.before || 0, after: o.after == null ? 120 : o.after },
        children: Array.isArray(t) ? t : [run(t, o)], border: o.border, shading: o.shading, indent: o.indent
      });
    }
    var none = { style: X.BorderStyle.NONE, size: 0, color: 'FFFFFF' };
    var noBorders = { top: none, bottom: none, left: none, right: none, insideHorizontal: none, insideVertical: none };
    function cell(t, o) {
      o = o || {};
      return new X.TableCell({
        children: (Array.isArray(t) ? t : [t]).map(function (x) { return x instanceof X.Paragraph ? x : para(x, { bold: o.bold, color: o.color, size: o.size || 20, after: 0, align: o.align }); }),
        shading: o.fill ? { fill: o.fill, type: X.ShadingType.CLEAR, color: 'auto' } : undefined,
        margins: { top: 90, bottom: 90, left: 120, right: 120 }, columnSpan: o.span, width: o.width,
        borders: o.borders, verticalAlign: X.VerticalAlign ? X.VerticalAlign.CENTER : undefined
      });
    }
    function table(rows, widths) {
      return new X.Table({
        rows: rows, visuallyRightToLeft: true, width: { size: 100, type: X.WidthType.PERCENTAGE },
        columnWidths: widths,
        borders: { top: none, left: none, right: none, bottom: { style: X.BorderStyle.SINGLE, size: 4, color: LINE }, insideHorizontal: { style: X.BorderStyle.SINGLE, size: 4, color: LINE }, insideVertical: none }
      });
    }
    function headRow(hs) { return new X.TableRow({ tableHeader: true, children: hs.map(function (h) { return cell(h, { fill: NAVY, color: 'FFFFFF', bold: true }); }) }); }
    function h2(t) { return para(t, { bold: true, size: 26, color: NAVY, before: 280, after: 140, border: { bottom: { style: X.BorderStyle.SINGLE, size: 18, color: GOLD, space: 4 } } }); }

    var kids = [];
    // letterhead: mark | name + tagline | contact
    kids.push(new X.Table({
      visuallyRightToLeft: true, width: { size: 100, type: X.WidthType.PERCENTAGE }, borders: Object.assign({}, noBorders, { bottom: { style: X.BorderStyle.SINGLE, size: 18, color: GOLD } }),
      rows: [new X.TableRow({ children: [
        new X.TableCell({ width: { size: 12, type: X.WidthType.PERCENTAGE }, borders: noBorders, margins: { bottom: 120 }, children: [new X.Paragraph({ children: mark ? [new X.ImageRun({ data: mark, transformation: { width: 62, height: 55 } })] : [] })] }),
        new X.TableCell({ width: { size: 58, type: X.WidthType.PERCENTAGE }, borders: noBorders, margins: { bottom: 120 }, children: [para('A.L Systems', { bold: true, size: 40, color: '142A45', after: 0 }), para('מערכות AI לעסקים', { bold: true, size: 22, color: '9C7530', after: 0 })] }),
        new X.TableCell({ width: { size: 30, type: X.WidthType.PERCENTAGE }, borders: noBorders, margins: { bottom: 120 }, children: [para('al-systems.co.il', { size: 18, color: FAINT, after: 0, align: X.AlignmentType.RIGHT }), para('050-9143496', { size: 18, color: FAINT, after: 0, align: X.AlignmentType.RIGHT })] })
      ] })]
    }));
    kids.push(para(doc.title, { bold: true, size: 40, color: NAVY, before: 300, after: 80 }));
    if (doc.subtitle) kids.push(para(doc.subtitle, { size: 22, color: SOFT, after: 200 }));
    var metaR = (doc.to ? 'לכבוד: ' + doc.to : '') + (doc.to_company_no ? ' · ח.פ ' + doc.to_company_no : '');
    var metaL = (doc.quote_no ? 'הצעה מס\' ' + doc.quote_no + (doc.date ? ' · ' : '') : '') + (doc.date ? 'תאריך: ' + doc.date : '');
    if (metaR || metaL) {
      var line = { style: X.BorderStyle.SINGLE, size: 4, color: LINE };
      kids.push(new X.Table({
        visuallyRightToLeft: true, width: { size: 100, type: X.WidthType.PERCENTAGE }, borders: Object.assign({}, noBorders, { top: line, bottom: line }),
        rows: [new X.TableRow({ children: [cell(metaR, { bold: true, borders: noBorders }), cell(metaL, { bold: true, align: X.AlignmentType.RIGHT, borders: noBorders })] })]
      }));
    }
    arr(doc.sections).forEach(function (sec) {
      if (sec.heading) kids.push(h2(sec.heading));
      var paras = nonEmpty(sec.paragraphs), buls = nonEmpty(sec.bullets);
      if (sec.kind === 'terms') {
        var tb = [];
        if (paras[0]) tb.push(para(paras[0], { bold: true, color: NAVY, size: 21 }));
        buls.forEach(function (b) { tb.push(para('— ' + b, { color: SOFT, size: 21, after: 60 })); });
        if (paras[1]) tb.push(para(paras[1], { color: FAINT, size: 17, before: 100, after: 0 }));
        kids.push(new X.Table({ visuallyRightToLeft: true, width: { size: 100, type: X.WidthType.PERCENTAGE }, borders: Object.assign({}, noBorders, { right: { style: X.BorderStyle.SINGLE, size: 24, color: NAVY } }),
          rows: [new X.TableRow({ children: [new X.TableCell({ children: tb, shading: { fill: 'EAF3FA', type: X.ShadingType.CLEAR, color: 'auto' }, margins: { top: 160, bottom: 160, left: 220, right: 220 } })] })] }));
        return;
      }
      if (sec.kind === 'callout') {
        kids.push(new X.Table({ visuallyRightToLeft: true, width: { size: 100, type: X.WidthType.PERCENTAGE }, borders: Object.assign({}, noBorders, { right: { style: X.BorderStyle.SINGLE, size: 24, color: GOLD } }),
          rows: [new X.TableRow({ children: [new X.TableCell({ children: paras.map(function (p) { return para(p, { size: 22 }); }), shading: { fill: 'FBF6EC', type: X.ShadingType.CLEAR, color: 'auto' }, margins: { top: 140, bottom: 140, left: 220, right: 220 } })] })] }));
        return;
      }
      if (sec.kind === 'signature') {
        var b2 = { style: X.BorderStyle.SINGLE, size: 4, color: LINE }, all = { top: b2, bottom: b2, left: b2, right: b2 };
        kids.push(new X.Table({ visuallyRightToLeft: true, width: { size: 100, type: X.WidthType.PERCENTAGE },
          rows: [
            new X.TableRow({ children: [cell(paras[0] || 'סוג תשלום: העברה בנקאית', { bold: true, color: NAVY, span: 2, fill: 'F4F6F8', borders: all })] }),
            new X.TableRow({ height: { value: 600, rule: 'atLeast' }, children: [cell('שם חברה', { bold: true, color: NAVY, borders: all }), cell('ח.פ', { bold: true, color: NAVY, borders: all })] }),
            new X.TableRow({ height: { value: 600, rule: 'atLeast' }, children: [cell('תאריך חתימה', { bold: true, color: NAVY, borders: all }), cell('חתימה', { bold: true, color: NAVY, borders: all })] })
          ] }));
        return;
      }
      if (sec.kind === 'gallery') {
        paras.forEach(function (p) { kids.push(para(p, { color: SOFT, size: 22 })); });
        arr(sec.gallery).forEach(function (g, j) {
          var im = arr(doc.images)[Number(g.image)], src = imgSrc(im), b64 = src.split(',')[1];
          if (!b64) return;
          var bin = atob(b64), bytes = new Uint8Array(bin.length);
          for (var q = 0; q < bin.length; q++) bytes[q] = bin.charCodeAt(q);
          var w = 600, h = im && im.w && im.h ? Math.round(600 * im.h / im.w) : 375;
          if (h > 780) { w = Math.round(w * 780 / h); h = 780; } // keep tall shots on one page
          if (g.title) kids.push(para([run((j + 1) + '. ', { bold: true, color: GOLD, size: 22 }), run(g.title, { bold: true, color: NAVY, size: 22 })], { before: 240, after: 20 }));
          if (g.caption) kids.push(para(g.caption, { color: SOFT, size: 20, after: 80 }));
          kids.push(new X.Paragraph({ alignment: X.AlignmentType.CENTER, spacing: { before: 80, after: 160 },
            border: { top: { style: X.BorderStyle.SINGLE, size: 4, color: LINE, space: 2 }, bottom: { style: X.BorderStyle.SINGLE, size: 4, color: LINE, space: 2 }, left: { style: X.BorderStyle.SINGLE, size: 4, color: LINE, space: 2 }, right: { style: X.BorderStyle.SINGLE, size: 4, color: LINE, space: 2 } },
            children: [new X.ImageRun({ data: bytes, transformation: { width: w, height: h } })] }));
        });
        return;
      }
      paras.forEach(function (p) { kids.push(para(p, { color: SOFT, size: 22 })); });
      if (sec.kind === 'bullets' || (sec.kind === 'text' && buls.length)) buls.forEach(function (b) { kids.push(para('• ' + b, { color: SOFT, size: 22, after: 60 })); });
      if (sec.kind === 'table' && sec.table) {
        var t = sec.table, num = !!t.numbered;
        var hs = (num ? ['#'] : []).concat(arr(t.headers).map(s));
        kids.push(table([headRow(hs)].concat(arr(t.rows).map(function (r, i) {
          return new X.TableRow({ children: (num ? [cell(String(i + 1), { bold: true, color: NAVY, fill: i % 2 ? 'F4F6F8' : undefined })] : []).concat(arr(r).map(function (c, j) {
            return cell(s(c), { bold: num && j === 0, fill: i % 2 ? 'F4F6F8' : undefined });
          })) });
        }))));
      }
      if (sec.kind === 'pricing' && sec.pricing) {
        var p = sec.pricing;
        if (newPricing(p)) {
          var T = priceTotals(p, doc.vat_pct), rows = [headRow(['תיאור', 'כמות', 'מחיר ליחידה', 'סה"כ'])];
          arr(p.rows).forEach(function (r, i) { rows.push(new X.TableRow({ children: [cell(s(r.description)), cell(r.quantity + ' ' + s(r.unit)), cell(nis(r.unit_price)), cell(nis(T.lines[i]), { align: X.AlignmentType.RIGHT })] })); });
          if (T.mode === 'plus_vat') {
            rows.push(new X.TableRow({ children: [cell('סה"כ לפני מע"מ', { span: 3, bold: true, color: SOFT }), cell(nis(T.sub), { bold: true, color: SOFT, align: X.AlignmentType.RIGHT })] }));
            rows.push(new X.TableRow({ children: [cell('מע"מ ' + T.vatPct + '%', { span: 3, bold: true, color: SOFT }), cell(nis(T.vat), { bold: true, color: SOFT, align: X.AlignmentType.RIGHT })] }));
          }
          rows.push(new X.TableRow({ children: [cell('סה"כ לתשלום' + (T.mode === 'none' ? '' : ' כולל מע"מ'), { span: 3, bold: true, color: '1F7A43', fill: 'E7F5EC', size: 24 }), cell(nis(T.total), { bold: true, color: '1F7A43', fill: 'E7F5EC', size: 24, align: X.AlignmentType.RIGHT })] }));
          kids.push(table(rows));
        } else {
          kids.push(table([headRow(['תיאור', 'כמות / שעות', 'מחיר', 'סה"כ'])].concat(arr(p.rows).map(function (r) { return new X.TableRow({ children: [cell(s(r.description)), cell(s(r.quantity)), cell(s(r.rate)), cell(s(r.total))] }); }))
            .concat([new X.TableRow({ children: [cell('סה"כ לתשלום', { span: 3, bold: true, color: '1F7A43', fill: 'E7F5EC' }), cell(s(p.total), { bold: true, color: '1F7A43', fill: 'E7F5EC' })] })])));
        }
        if (p.note) kids.push(para(p.note, { size: 17, color: FAINT, before: 100 }));
      }
    });
    var src = nonEmpty(doc.sources);
    if (src.length) { kids.push(h2('מקורות')); src.forEach(function (u, i) { kids.push(para((i + 1) + '. ' + u, { size: 17, color: FAINT, after: 40 })); }); }
    kids.push(para([run(s(doc.footer_note || ''), { size: 17, color: FAINT }), run('    A.L Systems · al-systems.co.il', { size: 17, color: FAINT })],
      { before: 360, border: { top: { style: X.BorderStyle.SINGLE, size: 12, color: GOLD, space: 6 } } }));
    return new X.Document({
      creator: 'A.L Systems', title: s(doc.title),
      styles: { default: { document: { run: { font: F, rightToLeft: true } } } },
      sections: [{ properties: { page: { margin: { top: 900, bottom: 900, left: 1000, right: 1000 } } }, children: kids }]
    });
  }

  var api = { buildDeck: buildDeck, deckPreview: deckPreview, deckVars: deckVars, docHtml: docHtml, docText: docText, buildDocx: buildDocx, readEdits: readEdits, priceTotals: priceTotals };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.ALStudioRender = api;
})(typeof window !== 'undefined' ? window : this);
