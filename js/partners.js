/* Profit split between the partners (dashboard.html#partners).
   A client pays; each partner may have paid expenses from his own pocket.
   Profit = payment - all expenses, split 50/50; each partner also gets back
   what he paid. The payment always reaches Adir, so the bottom line is
   "Adir transfers X to Ori". Every deal is saved (partner_settlements) with
   a history and per-month totals.
   Needs window.ALDash = {sb}. */
(function () {
  'use strict';
  var D = window.ALDash, app = document.getElementById('partnersApp');
  if (!D || !app) return;
  var sb = D.sb;
  var S = { rows: [], month: 'all', editId: null, open: {} };
  var START_ROWS = 3;

  function $(id) { return document.getElementById(id); }
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function num(v) { var n = parseFloat(String(v == null ? '' : v).replace(/[,₪\s]/g, '')); return isFinite(n) ? n : 0; }
  function r2(n) { return Math.round(n * 100) / 100; }
  function money(n) { return '₪' + r2(n).toLocaleString('he-IL', { minimumFractionDigits: 0, maximumFractionDigits: 2 }); }
  function today() { var d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function monthKey(d) { return String(d || '').slice(0, 7); }
  function monthLabel(k) { var p = k.split('-'); return new Date(+p[0], +p[1] - 1, 1).toLocaleDateString('he-IL', { month: 'long', year: 'numeric' }); }
  function sum(list) { return r2((list || []).reduce(function (a, e) { return a + num(e.amount); }, 0)); }

  // the whole calculation, in one place
  function split(amount, adirExp, oriExp) {
    var a = sum(adirExp), o = sum(oriExp), profit = r2(amount - a - o), half = r2(profit / 2);
    return { adirExp: a, oriExp: o, expenses: r2(a + o), profit: profit, half: half,
             toOri: r2(half + o), adirKeeps: r2(amount - (half + o)) };
  }

  // ---------- layout ----------
  app.innerHTML =
    '<div class="pt-grid">' +
      '<form id="ptForm" class="pt-card" autocomplete="off">' +
        '<h3 id="ptFormTitle">עסקה חדשה</h3>' +
        '<div class="pt-row3">' +
          '<label>תאריך<input type="date" id="ptDate" required></label>' +
          '<label>שם הלקוח/ה<input type="text" id="ptClient" maxlength="160" required placeholder="למשל: סטודיו מיכל"></label>' +
          '<label>כמה הלקוח/ה שילמ/ה (₪)<input type="text" inputmode="decimal" id="ptAmount" required placeholder="0"></label>' +
        '</div>' +
        '<div class="pt-exp-cols">' +
          '<div class="pt-exp"><h4>הוצאות של אדיר מהכיס</h4><div id="ptAdirRows"></div><button type="button" class="pt-add" data-who="Adir">+ עוד שורה</button><p class="pt-sub">סה"כ: <b id="ptAdirSum">₪0</b></p></div>' +
          '<div class="pt-exp"><h4>הוצאות של אורי מהכיס</h4><div id="ptOriRows"></div><button type="button" class="pt-add" data-who="Ori">+ עוד שורה</button><p class="pt-sub">סה"כ: <b id="ptOriSum">₪0</b></p></div>' +
        '</div>' +
        '<label class="pt-notes">הערות<input type="text" id="ptNotes" maxlength="2000" placeholder="לא חובה"></label>' +
        '<div class="pt-paid"><label class="pt-check"><input type="checkbox" id="ptPaid"> בוצעה העברה בנקאית לאורי</label>' +
        '<label id="ptPaidAtWrap" class="dash-hidden">בתאריך<input type="date" id="ptPaidAt"></label></div>' +
        '<div class="pt-actions"><button type="submit" class="btn btn-gold" id="ptSave">שמירת העסקה</button>' +
        '<button type="button" class="btn btn-ghost" id="ptReset">ניקוי</button></div>' +
        '<p id="ptErr" class="dash-error dash-hidden"></p>' +
      '</form>' +
      '<div class="pt-card pt-result" id="ptResult"></div>' +
    '</div>' +
    '<div class="pt-card">' +
      '<div class="pt-hist-head"><h3>היסטוריה</h3><select id="ptMonth" aria-label="חודש"></select></div>' +
      '<div class="lead-stats" id="ptStats"></div>' +
      '<div id="ptList"><p class="dash-empty">טוען...</p></div>' +
    '</div>';

  function rowHtml(e) {
    e = e || {};
    return '<div class="pt-exp-row"><input type="text" class="pt-desc" maxlength="200" placeholder="על מה" value="' + esc(e.desc) + '">' +
      '<input type="text" inputmode="decimal" class="pt-amt" placeholder="₪" value="' + (e.amount != null && e.amount !== '' ? esc(e.amount) : '') + '">' +
      '<button type="button" class="pt-del" title="מחיקת השורה" aria-label="מחיקת השורה">×</button></div>';
  }
  function fillRows(who, list) {
    var box = $('pt' + who + 'Rows'), n = Math.max(START_ROWS, (list || []).length), h = '';
    for (var i = 0; i < n; i++) h += rowHtml((list || [])[i]);
    box.innerHTML = h;
  }
  function readRows(who) {
    return Array.prototype.map.call($('pt' + who + 'Rows').querySelectorAll('.pt-exp-row'), function (r) {
      return { desc: r.querySelector('.pt-desc').value.trim(), amount: r.querySelector('.pt-amt').value.trim() };
    }).filter(function (e) { return e.desc || e.amount; })
      .map(function (e) { return { desc: e.desc, amount: r2(num(e.amount)) }; });
  }

  function resultHtml(c, amount) {
    var line;
    if (c.toOri > 0) line = 'אדיר מעביר לאורי <b>' + money(c.toOri) + '</b>';
    else if (c.toOri < 0) line = 'אורי מעביר לאדיר <b>' + money(-c.toOri) + '</b>';
    else line = 'אין העברה בין השותפים';
    return '<h3>החלוקה</h3>' +
      '<table class="pt-calc">' +
      '<tr><td>הלקוח/ה שילמ/ה</td><td>' + money(amount) + '</td></tr>' +
      '<tr><td>הוצאות אדיר</td><td>− ' + money(c.adirExp) + '</td></tr>' +
      '<tr><td>הוצאות אורי</td><td>− ' + money(c.oriExp) + '</td></tr>' +
      '<tr class="pt-tot"><td>רווח נקי</td><td>' + money(c.profit) + '</td></tr>' +
      '<tr><td>חצי לכל אחד</td><td>' + money(c.half) + '</td></tr>' +
      '</table>' +
      '<div class="pt-who"><div><span>אורי מקבל</span><b>' + money(c.toOri) + '</b><small>חצי מהרווח + החזר הוצאות</small></div>' +
      '<div><span>אדיר נשאר עם</span><b>' + money(c.adirKeeps) + '</b><small>חצי מהרווח + החזר הוצאות</small></div></div>' +
      '<p class="pt-transfer">' + line + '</p>' +
      (c.profit < 0 ? '<p class="pt-warn">ההוצאות גדולות מהתשלום: הרווח שלילי, וכל אחד נושא בחצי מההפסד.</p>' : '');
  }

  function recalc() {
    var amount = num($('ptAmount').value), a = readRows('Adir'), o = readRows('Ori'), c = split(amount, a, o);
    $('ptAdirSum').textContent = money(c.adirExp);
    $('ptOriSum').textContent = money(c.oriExp);
    $('ptResult').innerHTML = resultHtml(c, amount);
  }

  function resetForm() {
    S.editId = null;
    $('ptFormTitle').textContent = 'עסקה חדשה';
    $('ptSave').textContent = 'שמירת העסקה';
    $('ptDate').value = today();
    $('ptClient').value = ''; $('ptAmount').value = ''; $('ptNotes').value = '';
    setPaid(false, null);
    fillRows('Adir'); fillRows('Ori');
    err(''); recalc();
  }
  function setPaid(on, date) {
    $('ptPaid').checked = !!on;
    $('ptPaidAt').value = on ? (date || today()) : '';
    $('ptPaidAtWrap').classList.toggle('dash-hidden', !on);
  }
  function err(msg) { var e = $('ptErr'); e.textContent = msg || ''; e.classList.toggle('dash-hidden', !msg); }

  app.addEventListener('input', function (e) { if (e.target.closest('#ptForm')) recalc(); });
  app.addEventListener('click', function (e) {
    var add = e.target.closest('.pt-add');
    if (add) { $('pt' + add.dataset.who + 'Rows').insertAdjacentHTML('beforeend', rowHtml()); return; }
    var del = e.target.closest('.pt-del');
    if (del) { del.parentNode.remove(); recalc(); return; }
    var b = e.target.closest('[data-act]');
    if (b) act(b.dataset.act, +b.dataset.id, b);
  });
  $('ptReset').addEventListener('click', resetForm);
  $('ptPaid').addEventListener('change', function () { setPaid(this.checked, $('ptPaidAt').value); });
  $('ptMonth').addEventListener('change', function () { S.month = this.value; renderList(); });

  $('ptForm').addEventListener('submit', async function (e) {
    e.preventDefault(); err('');
    var row = {
      deal_date: $('ptDate').value || today(),
      client: $('ptClient').value.trim(),
      amount: r2(num($('ptAmount').value)),
      adir_expenses: readRows('Adir'),
      ori_expenses: readRows('Ori'),
      notes: $('ptNotes').value.trim() || null,
      paid_to_ori: $('ptPaid').checked,
      paid_at: $('ptPaid').checked ? ($('ptPaidAt').value || today()) : null
    };
    if (!row.client) return err('חסר שם הלקוח/ה');
    if (!(row.amount > 0)) return err('חסר הסכום שהלקוח/ה שילמ/ה');
    var btn = $('ptSave'); btn.disabled = true;
    var q = S.editId ? sb.from('partner_settlements').update(row).eq('id', S.editId) : sb.from('partner_settlements').insert(row);
    var res = await q; btn.disabled = false;
    if (res.error) return err('השמירה נכשלה: ' + res.error.message);
    resetForm(); load();
  });

  async function act(what, id, btn) {
    var r = S.rows.filter(function (x) { return x.id === id; })[0]; if (!r) return;
    if (what === 'edit') {
      S.editId = id;
      $('ptFormTitle').textContent = 'עריכת עסקה: ' + r.client;
      $('ptSave').textContent = 'שמירת השינויים';
      $('ptDate').value = r.deal_date; $('ptClient').value = r.client; $('ptAmount').value = r.amount; $('ptNotes').value = r.notes || '';
      setPaid(r.paid_to_ori, r.paid_at);
      fillRows('Adir', r.adir_expenses); fillRows('Ori', r.ori_expenses); recalc();
      $('ptForm').scrollIntoView({ behavior: 'smooth', block: 'start' });
    } else if (what === 'del') {
      if (!btn.dataset.sure) { btn.dataset.sure = '1'; btn.textContent = 'בטוח? למחוק'; setTimeout(function () { delete btn.dataset.sure; btn.textContent = 'מחיקה'; }, 4000); return; }
      var d = await sb.from('partner_settlements').delete().eq('id', id);
      if (d.error) return alertList('המחיקה נכשלה: ' + d.error.message);
      if (S.editId === id) resetForm();
      load();
    } else if (what === 'exp') {
      S.open[id] = !S.open[id]; renderList();
    } else if (what === 'paid') {
      var patch = { paid_to_ori: btn.checked, paid_at: btn.checked ? today() : null };
      var u = await sb.from('partner_settlements').update(patch).eq('id', id);
      if (u.error) { btn.checked = !btn.checked; return alertList('העדכון נכשל: ' + u.error.message); }
      r.paid_to_ori = patch.paid_to_ori; r.paid_at = patch.paid_at; renderList();
      if (S.editId === id) setPaid(r.paid_to_ori, r.paid_at);
    }
  }
  function alertList(msg) { $('ptList').insertAdjacentHTML('afterbegin', '<p class="dash-error">' + esc(msg) + '</p>'); }

  // ---------- history ----------
  function renderList() {
    var months = {}; S.rows.forEach(function (r) { months[monthKey(r.deal_date)] = 1; });
    var keys = Object.keys(months).sort().reverse();
    if (S.month !== 'all' && !months[S.month]) S.month = 'all';
    $('ptMonth').innerHTML = '<option value="all">כל החודשים</option>' + keys.map(function (k) { return '<option value="' + k + '"' + (k === S.month ? ' selected' : '') + '>' + monthLabel(k) + '</option>'; }).join('');
    var rows = S.rows.filter(function (r) { return S.month === 'all' || monthKey(r.deal_date) === S.month; });
    var t = { amount: 0, exp: 0, profit: 0, toOri: 0, open: 0 };
    rows.forEach(function (r) { var c = split(+r.amount, r.adir_expenses, r.ori_expenses); t.amount += +r.amount; t.exp += c.expenses; t.profit += c.profit; t.toOri += c.toOri; if (!r.paid_to_ori) t.open += c.toOri; });
    $('ptStats').innerHTML =
      '<div><b>' + money(t.amount) + '</b><span>הכנסות</span></div>' +
      '<div><b>' + money(t.exp) + '</b><span>הוצאות</span></div>' +
      '<div><b>' + money(t.profit) + '</b><span>רווח נקי (חצי: ' + money(t.profit / 2) + ')</span></div>' +
      '<div><b>' + money(t.open) + '</b><span>עוד לא הועבר לאורי</span></div>';
    if (!rows.length) { $('ptList').innerHTML = '<p class="dash-empty">עוד אין עסקאות. ממלאים את הטופס למעלה ושומרים.</p>'; return; }
    $('ptList').innerHTML = '<div class="pt-table-wrap"><table class="pt-table"><thead><tr><th>תאריך</th><th>לקוח/ה</th><th>שולם</th><th>הוצאות אדיר</th><th>הוצאות אורי</th><th>רווח נקי</th><th>לאורי</th><th>העברה בנקאית לאורי</th><th></th></tr></thead><tbody>' +
      rows.map(function (r) {
        var c = split(+r.amount, r.adir_expenses, r.ori_expenses);
        var open = !!S.open[r.id];
        var expCell = function (l, total) {
          if (!(l || []).length) return '<td>' + money(total) + '</td>';
          return '<td><button type="button" class="pt-exp-btn' + (open ? ' on' : '') + '" data-act="exp" data-id="' + r.id + '" aria-expanded="' + open + '" title="פירוט ההוצאות">' + money(total) + ' <span>' + (open ? '▴' : '▾') + '</span></button></td>';
        };
        var items = function (title, l, total) {
          return '<div class="pt-det-col"><h5>' + title + '</h5>' + ((l || []).length
            ? '<ul>' + l.map(function (e) { return '<li><span>' + esc(e.desc || 'ללא תיאור') + '</span><b>' + money(e.amount) + '</b></li>'; }).join('') + '</ul><p>סה"כ: <b>' + money(total) + '</b></p>'
            : '<p class="pt-none">אין הוצאות</p>') + '</div>';
        };
        return '<tr>' +
          '<td>' + new Date(r.deal_date + 'T12:00:00').toLocaleDateString('he-IL') + '</td>' +
          '<td><b>' + esc(r.client) + '</b>' + (r.notes ? '<small>' + esc(r.notes) + '</small>' : '') + '</td>' +
          '<td>' + money(+r.amount) + '</td>' +
          expCell(r.adir_expenses, c.adirExp) +
          expCell(r.ori_expenses, c.oriExp) +
          '<td>' + money(c.profit) + '</td>' +
          '<td><b>' + money(c.toOri) + '</b></td>' +
          '<td class="pt-paid-cell"><label><input type="checkbox" data-act="paid" data-id="' + r.id + '"' + (r.paid_to_ori ? ' checked' : '') + ' aria-label="בוצעה העברה בנקאית לאורי"> ' +
            (r.paid_to_ori ? '<span class="pt-ok">הועבר' + (r.paid_at ? ' ' + new Date(r.paid_at + 'T12:00:00').toLocaleDateString('he-IL') : '') + '</span>' : '<span class="pt-open">ממתין</span>') + '</label></td>' +
          '<td class="pt-row-act"><button type="button" data-act="edit" data-id="' + r.id + '">עריכה</button><button type="button" data-act="del" data-id="' + r.id + '">מחיקה</button></td>' +
          '</tr>' +
          (open ? '<tr class="pt-detail"><td colspan="9"><div class="pt-det">' + items('הוצאות אדיר', r.adir_expenses, c.adirExp) + items('הוצאות אורי', r.ori_expenses, c.oriExp) + '</div></td></tr>' : '');
      }).join('') + '</tbody></table></div>';
  }

  async function load() {
    var res = await sb.from('partner_settlements').select('*').order('deal_date', { ascending: false }).order('id', { ascending: false }).limit(1000);
    if (res.error) { $('ptList').innerHTML = '<p class="dash-error">טעינה נכשלה: ' + esc(res.error.message) + '</p>'; return; }
    S.rows = res.data || []; renderList();
  }

  resetForm();
  window.ALPartners = { load: load, split: split };
  // the dashboard may call load() before this file has run: load once logged in
  sb.auth.getSession().then(function (r) { if (r.data && r.data.session) load(); });
  sb.auth.onAuthStateChange(function (ev) { if (ev === 'SIGNED_IN') setTimeout(load, 0); });
})();
