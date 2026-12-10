/* Adir & Tom, 50/50 partnership ledger (dashboard.html#partnersTom).
   Unlike Ori (per-client deals), this is a running ledger of the shared
   business: expenses (paid by Adir, Tom or the shared till), income (into the
   till or straight to one of them), withdrawals from the till, and
   settlements (a transfer between the two). Everything is shared 50/50.
   Bottom line: who transfers how much to whom so each one ends with exactly
   half of the profit/loss, the till counted half each. A settlement entry
   brings the balance back to zero. Rows live in tom_ledger (owner only).
   Needs window.ALDash = {sb}. */
(function () {
  'use strict';
  var D = window.ALDash, app = document.getElementById('partnersTomApp');
  if (!D || !app) return;
  var sb = D.sb, TABLE = 'tom_ledger';
  var S = { rows: [], editId: null, f: { month: 'all', kind: 'all', party: 'all' } };

  var KINDS = {
    expense:    { he: 'הוצאה',          partyLbl: 'מי שילם',     parties: ['adir', 'tom', 'till'] },
    income:     { he: 'הכנסה',          partyLbl: 'לאן נכנס',    parties: ['till', 'adir', 'tom'] },
    withdrawal: { he: 'משיכה מהקופה',   partyLbl: 'מי משך',      parties: ['adir', 'tom'] },
    settlement: { he: 'קיזוז',          partyLbl: 'מי העביר',    parties: ['adir', 'tom'] }
  };
  var PARTY = { adir: 'אדיר', tom: 'תום', till: 'הקופה המשותפת' };
  var CATS = ['ציוד', 'שיווק', 'רישוי', 'אתר/תוכנה', 'אחר'];

  function $(id) { return document.getElementById(id); }
  function esc(v) { return String(v == null ? '' : v).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function num(v) { var n = parseFloat(String(v == null ? '' : v).replace(/[,₪\s]/g, '')); return isFinite(n) ? n : 0; }
  function r2(n) { return Math.round(n * 100) / 100; }
  function money(n) { return '₪' + r2(n).toLocaleString('he-IL', { minimumFractionDigits: 0, maximumFractionDigits: 2 }); }
  function today() { var d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function monthKey(d) { return String(d || '').slice(0, 7); }
  function monthLabel(k) { var p = k.split('-'); return new Date(+p[0], +p[1] - 1, 1).toLocaleDateString('he-IL', { month: 'long', year: 'numeric' }); }
  function fmtDate(d) { return new Date(d + 'T12:00:00').toLocaleDateString('he-IL'); }
  function partyText(kind, party) {
    if (kind === 'settlement') return party === 'adir' ? 'אדיר → תום' : 'תום → אדיר';
    return PARTY[party] || party;
  }

  // the whole calculation, in one place.
  // Each partner's net = what he put in (expenses he paid + settlements he sent)
  // minus what he took out (income he received + withdrawals + settlements he got).
  // Fair net for each = (till - profit) / 2; owe = net - fair.
  function balance(rows) {
    var b = { exp: { adir: 0, tom: 0, till: 0 }, inc: { adir: 0, tom: 0, till: 0 }, wd: { adir: 0, tom: 0 }, st: { adir: 0, tom: 0 } };
    rows.forEach(function (r) {
      var a = +r.amount || 0;
      if (r.kind === 'expense') b.exp[r.party] += a;
      else if (r.kind === 'income') b.inc[r.party] += a;
      else if (r.kind === 'withdrawal') b.wd[r.party] += a;
      else if (r.kind === 'settlement') b.st[r.party] += a;
    });
    var expenses = b.exp.adir + b.exp.tom + b.exp.till, income = b.inc.adir + b.inc.tom + b.inc.till;
    var profit = income - expenses;
    var till = b.inc.till - b.exp.till - b.wd.adir - b.wd.tom;
    var netA = b.exp.adir + b.st.adir - b.inc.adir - b.wd.adir - b.st.tom;
    var owe = r2(netA - (till - profit) / 2);   // > 0: Tom owes Adir
    return { b: b, expenses: r2(expenses), income: r2(income), profit: r2(profit), till: r2(till), owe: owe };
  }

  // ---------- layout ----------
  app.innerHTML =
    '<div class="pt-grid">' +
      '<form id="tmForm" class="pt-card" autocomplete="off">' +
        '<h3 id="tmFormTitle">תנועה חדשה</h3>' +
        '<div class="tm-kinds" role="radiogroup" aria-label="סוג התנועה">' +
          Object.keys(KINDS).map(function (k) { return '<label class="tm-kind"><input type="radio" name="tmKind" value="' + k + '"> <span>' + KINDS[k].he + '</span></label>'; }).join('') +
        '</div>' +
        '<div class="pt-row3">' +
          '<label>תאריך<input type="date" id="tmDate" required></label>' +
          '<label><span id="tmPartyLbl">מי שילם</span><select id="tmParty"></select></label>' +
          '<label>סכום (₪)<input type="text" inputmode="decimal" id="tmAmount" required placeholder="0"></label>' +
        '</div>' +
        '<div class="tm-row2">' +
          '<label>על מה<input type="text" id="tmDesc" maxlength="200" placeholder="למשל: מחשב, לוגו, אגרת רישוי"></label>' +
          '<label id="tmCatWrap">קטגוריה<select id="tmCat"><option value="">ללא</option>' + CATS.map(function (c) { return '<option>' + c + '</option>'; }).join('') + '</select></label>' +
        '</div>' +
        '<label class="pt-notes">הערות<input type="text" id="tmNotes" maxlength="2000" placeholder="לא חובה"></label>' +
        '<div class="pt-actions"><button type="submit" class="btn btn-gold" id="tmSave">שמירה</button>' +
        '<button type="button" class="btn btn-ghost" id="tmReset">ניקוי</button></div>' +
        '<p id="tmErr" class="dash-error dash-hidden"></p>' +
      '</form>' +
      '<div class="pt-card pt-result" id="tmResult"><p class="dash-empty">טוען...</p></div>' +
    '</div>' +
    '<div class="pt-card">' +
      '<div class="pt-hist-head"><h3>כל התנועות</h3><div class="tm-filters">' +
        '<select id="tmFMonth" aria-label="חודש"></select>' +
        '<select id="tmFKind" aria-label="סוג"><option value="all">כל הסוגים</option>' + Object.keys(KINDS).map(function (k) { return '<option value="' + k + '">' + KINDS[k].he + '</option>'; }).join('') + '</select>' +
        '<select id="tmFParty" aria-label="מי"><option value="all">כולם</option><option value="adir">אדיר</option><option value="tom">תום</option><option value="till">הקופה המשותפת</option></select>' +
      '</div></div>' +
      '<div class="lead-stats" id="tmStats"></div>' +
      '<div id="tmList"><p class="dash-empty">טוען...</p></div>' +
    '</div>';

  function kind() { var k = app.querySelector('input[name=tmKind]:checked'); return k ? k.value : 'expense'; }
  function setKind(k, party) {
    app.querySelector('input[name=tmKind][value="' + k + '"]').checked = true;
    var K = KINDS[k];
    $('tmPartyLbl').textContent = K.partyLbl;
    $('tmParty').innerHTML = K.parties.map(function (p) { return '<option value="' + p + '">' + partyText(k, p) + '</option>'; }).join('');
    if (party && K.parties.indexOf(party) >= 0) $('tmParty').value = party;
    $('tmCatWrap').classList.toggle('dash-hidden', !(k === 'expense' || k === 'income'));
  }
  function err(msg) { var e = $('tmErr'); e.textContent = msg || ''; e.classList.toggle('dash-hidden', !msg); }

  function resetForm() {
    S.editId = null;
    $('tmFormTitle').textContent = 'תנועה חדשה';
    $('tmSave').textContent = 'שמירה';
    $('tmDate').value = today();
    $('tmAmount').value = ''; $('tmDesc').value = ''; $('tmNotes').value = ''; $('tmCat').value = '';
    setKind('expense'); err('');
  }

  // ---------- balance card ----------
  function renderResult() {
    var c = balance(S.rows), b = c.b, line, btn = '';
    if (Math.abs(c.owe) < 0.005) line = 'אתם מאוזנים: אין העברה ביניכם';
    else {
      var from = c.owe > 0 ? 'tom' : 'adir', to = c.owe > 0 ? 'אדיר' : 'תום';
      line = PARTY[from] + ' מעביר ל' + to + ' <b>' + money(Math.abs(c.owe)) + '</b>';
      btn = '<button type="button" class="btn btn-gold tm-settle" data-act="settle" data-from="' + from + '" data-amount="' + Math.abs(c.owe) + '">בוצע קיזוז (' + money(Math.abs(c.owe)) + ')</button>';
    }
    $('tmResult').innerHTML = '<h3>המאזן</h3>' +
      '<table class="pt-calc">' +
      '<tr><td>אדיר הוציא מהכיס</td><td>' + money(b.exp.adir) + '</td></tr>' +
      '<tr><td>תום הוציא מהכיס</td><td>' + money(b.exp.tom) + '</td></tr>' +
      (b.exp.till ? '<tr><td>הוצאות מהקופה המשותפת</td><td>' + money(b.exp.till) + '</td></tr>' : '') +
      '<tr><td>סה"כ הוצאות</td><td>− ' + money(c.expenses) + '</td></tr>' +
      '<tr><td>סה"כ הכנסות</td><td>' + money(c.income) + '</td></tr>' +
      '<tr class="pt-tot"><td>' + (c.profit < 0 ? 'הפסד עד עכשיו' : 'רווח עד עכשיו') + '</td><td>' + money(c.profit) + '</td></tr>' +
      '<tr><td>' + (c.profit < 0 ? 'כל אחד נושא ב' : 'לכל אחד') + '</td><td>' + money(Math.abs(c.profit) / 2) + '</td></tr>' +
      '</table>' +
      '<div class="pt-who"><div><span>בקופה המשותפת</span><b>' + money(c.till) + '</b><small>חצי לכל אחד: ' + money(c.till / 2) + '</small></div>' +
      '<div><span>קיזוזים שבוצעו</span><b>' + money(b.st.adir + b.st.tom) + '</b><small>אדיר→תום ' + money(b.st.adir) + ' · תום→אדיר ' + money(b.st.tom) + '</small></div></div>' +
      '<p class="pt-transfer">' + line + '</p>' + btn +
      (c.till < 0 ? '<p class="pt-warn">יתרת הקופה שלילית: נרשמו ממנה יותר הוצאות ומשיכות מההכנסות שנכנסו אליה.</p>' : '');
  }

  // ---------- history ----------
  function renderList() {
    var months = {}; S.rows.forEach(function (r) { months[monthKey(r.entry_date)] = 1; });
    var keys = Object.keys(months).sort().reverse(), f = S.f;
    if (f.month !== 'all' && !months[f.month]) f.month = 'all';
    $('tmFMonth').innerHTML = '<option value="all">כל החודשים</option>' + keys.map(function (k) { return '<option value="' + k + '"' + (k === f.month ? ' selected' : '') + '>' + monthLabel(k) + '</option>'; }).join('');
    var rows = S.rows.filter(function (r) {
      return (f.month === 'all' || monthKey(r.entry_date) === f.month) && (f.kind === 'all' || r.kind === f.kind) && (f.party === 'all' || r.party === f.party);
    });
    var t = { exp: 0, inc: 0, ea: 0, et: 0 };
    rows.forEach(function (r) { var a = +r.amount; if (r.kind === 'expense') { t.exp += a; if (r.party === 'adir') t.ea += a; if (r.party === 'tom') t.et += a; } if (r.kind === 'income') t.inc += a; });
    $('tmStats').innerHTML =
      '<div><b>' + money(t.exp) + '</b><span>הוצאות בתצוגה</span></div>' +
      '<div><b>' + money(t.ea) + '</b><span>מזה אדיר</span></div>' +
      '<div><b>' + money(t.et) + '</b><span>מזה תום</span></div>' +
      '<div><b>' + money(t.inc) + '</b><span>הכנסות בתצוגה</span></div>';
    if (!rows.length) { $('tmList').innerHTML = '<p class="dash-empty">' + (S.rows.length ? 'אין תנועות שמתאימות לסינון.' : 'עוד אין תנועות. רושמים את ההוצאה הראשונה בטופס למעלה.') + '</p>'; return; }
    $('tmList').innerHTML = '<div class="pt-table-wrap"><table class="pt-table"><thead><tr><th>תאריך</th><th>סוג</th><th>על מה</th><th>מי</th><th>סכום</th><th></th></tr></thead><tbody>' +
      rows.map(function (r) {
        var sign = r.kind === 'income' ? '+' : (r.kind === 'expense' ? '−' : '');
        return '<tr>' +
          '<td>' + fmtDate(r.entry_date) + '</td>' +
          '<td><span class="tm-tag tm-' + r.kind + '">' + KINDS[r.kind].he + '</span></td>' +
          '<td><b>' + esc(r.description || '') + '</b>' + (r.category ? '<small>' + esc(r.category) + '</small>' : '') + (r.notes ? '<small>' + esc(r.notes) + '</small>' : '') + '</td>' +
          '<td>' + esc(partyText(r.kind, r.party)) + '</td>' +
          '<td><b>' + sign + money(+r.amount) + '</b></td>' +
          '<td class="pt-row-act"><button type="button" data-act="edit" data-id="' + r.id + '">עריכה</button><button type="button" data-act="del" data-id="' + r.id + '">מחיקה</button></td>' +
          '</tr>';
      }).join('') + '</tbody></table></div>';
  }
  function render() { renderResult(); renderList(); }
  function alertList(msg) { $('tmList').insertAdjacentHTML('afterbegin', '<p class="dash-error">' + esc(msg) + '</p>'); }

  // ---------- events ----------
  app.addEventListener('change', function (e) {
    if (e.target.name === 'tmKind') setKind(e.target.value);
    else if (e.target.id === 'tmFMonth') { S.f.month = e.target.value; renderList(); }
    else if (e.target.id === 'tmFKind') { S.f.kind = e.target.value; renderList(); }
    else if (e.target.id === 'tmFParty') { S.f.party = e.target.value; renderList(); }
  });
  app.addEventListener('click', function (e) {
    var b = e.target.closest('[data-act]');
    if (b) act(b.dataset.act, b);
  });
  $('tmReset').addEventListener('click', resetForm);

  $('tmForm').addEventListener('submit', async function (e) {
    e.preventDefault(); err('');
    var k = kind();
    var row = {
      entry_date: $('tmDate').value || today(),
      kind: k,
      party: $('tmParty').value,
      amount: r2(num($('tmAmount').value)),
      description: $('tmDesc').value.trim() || null,
      category: (k === 'expense' || k === 'income') ? ($('tmCat').value || null) : null,
      notes: $('tmNotes').value.trim() || null
    };
    if (!(row.amount > 0)) return err('חסר סכום');
    if ((k === 'expense' || k === 'income') && !row.description) return err('חסר על מה');
    var btn = $('tmSave'); btn.disabled = true;
    var q = S.editId ? sb.from(TABLE).update(row).eq('id', S.editId) : sb.from(TABLE).insert(row);
    var res = await q; btn.disabled = false;
    if (res.error) return err('השמירה נכשלה: ' + res.error.message);
    resetForm(); load();
  });

  async function act(what, btn) {
    if (what === 'settle') {
      if (!btn.dataset.sure) { btn.dataset.sure = '1'; var t0 = btn.textContent; btn.textContent = 'ההעברה בוצעה? לחיצה נוספת לאישור'; setTimeout(function () { delete btn.dataset.sure; btn.textContent = t0; }, 5000); return; }
      btn.disabled = true;
      var s = await sb.from(TABLE).insert({ entry_date: today(), kind: 'settlement', party: btn.dataset.from, amount: r2(+btn.dataset.amount), description: 'קיזוז' });
      if (s.error) { btn.disabled = false; return alertList('הרישום נכשל: ' + s.error.message); }
      return load();
    }
    var id = +btn.dataset.id, r = S.rows.filter(function (x) { return x.id === id; })[0]; if (!r) return;
    if (what === 'edit') {
      S.editId = id;
      $('tmFormTitle').textContent = 'עריכת תנועה';
      $('tmSave').textContent = 'שמירת השינויים';
      setKind(r.kind, r.party);
      $('tmDate').value = r.entry_date; $('tmAmount').value = r.amount; $('tmDesc').value = r.description || '';
      $('tmCat').value = r.category || ''; $('tmNotes').value = r.notes || '';
      $('tmForm').scrollIntoView({ behavior: 'smooth', block: 'start' });
    } else if (what === 'del') {
      if (!btn.dataset.sure) { btn.dataset.sure = '1'; btn.textContent = 'בטוח? למחוק'; setTimeout(function () { delete btn.dataset.sure; btn.textContent = 'מחיקה'; }, 4000); return; }
      var d = await sb.from(TABLE).delete().eq('id', id);
      if (d.error) return alertList('המחיקה נכשלה: ' + d.error.message);
      if (S.editId === id) resetForm();
      load();
    }
  }

  async function load() {
    var res = await sb.from(TABLE).select('*').order('entry_date', { ascending: false }).order('id', { ascending: false }).limit(5000);
    if (res.error) { $('tmList').innerHTML = '<p class="dash-error">טעינה נכשלה: ' + esc(res.error.message) + '</p>'; $('tmResult').innerHTML = ''; return; }
    S.rows = res.data || []; render();
  }

  resetForm();
  window.ALTom = { load: load, balance: balance };
  // the dashboard may call load() before this file has run: load once logged in
  sb.auth.getSession().then(function (r) { if (r.data && r.data.session) load(); });
  sb.auth.onAuthStateChange(function (ev) { if (ev === 'SIGNED_IN') setTimeout(load, 0); });
})();
