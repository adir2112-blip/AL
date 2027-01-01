// Growth engine, step 1b: "where are we in Google" for the dashboard (data/growth/rank.json).
// For every product and every system inside it: the main search, its place in Google now, a week ago
// and 4 weeks ago, and what is being done to climb (from the action logs + today's plan).
// Same 7-day windows for every number on the page. Runs daily from growth-daily.yml after snapshot.mjs.
import { google } from "googleapis";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { SITES } from "./snapshot.mjs";

const ROOT = path.resolve(import.meta.dirname, "..", "..");
const DIR = path.join(ROOT, "data", "growth");
const LAG = 3; // Search Console days are final after ~3 days
const fmt = (d) => d.toISOString().slice(0, 10);
const addDays = (s, n) => { const d = new Date(s + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return fmt(d); };
const r1 = (n) => Math.round(n * 10) / 10;
const readJson = (f, def) => { try { return JSON.parse(fs.readFileSync(f, "utf8")); } catch { return def; } };

export const NAMES = { al: "A.L Systems", callio: "Callio", stopzkor: "StopZkor", parkingcar: "ParkingCar" };
export const HOSTS = { al: "https://al-systems.co.il", callio: "https://callio-ai.com", stopzkor: "https://stopzkor.co.il", parkingcar: "https://parkingcar-9mp.pages.dev" };

// Systems inside each product. A search belongs to the first system whose pattern matches it.
// Searches that match nothing are listed under "חיפושים נוספים" so nothing is hidden.
export const SYSTEMS = {
  al: [
    { name: "סוכן AI לעסק", re: /סוכן|ai agent|בינה מלאכותית|\bai\b.*עסק|עסק.*\bai\b|צ.?אט ?בוט/i },
    { name: "מערכת CRM", re: /crm|ניהול לקוחות|סי אר אם/i },
    { name: "ניהול מסמכים", re: /מסמכ|ארכיון|סריקת/i },
    { name: "סידור עבודה ושעות", re: /סידור עבודה|משמרות|שעות עבודה|שעות נוספות|נוכחות/i },
    { name: "דשבורדים ודוחות", re: /דשבורד|dashboard|דוחות|bi\b/i },
    { name: "אוטומציה ובוטים", re: /אוטומצי|בוט|וואטסאפ|whatsapp|זאפייר|make\.com/i },
    { name: "ניתוח והקלטת שיחות", re: /שיחות|שיחה|סנטימנט|הקלט/i },
    { name: "כלים חינמיים (PDF, מע\"מ, ברקוד)", re: /pdf|מע.?מ|מעמ|ברקוד|qr|כרטיס ביקור|הצעת מחיר|חתימה|קישור לוואטסאפ/i },
    { name: "השם A.L Systems", re: /a\.?\s?l\.?\s?system|al-systems|אל סיסטמס|^al$|^a\.l$/i },
  ],
  callio: [
    { name: "תמלול שיחות והקלטות", re: /תמלול|תמליל|transcri|להמיר הקלטה|הקלטה לטקסט/i },
    { name: "ניתוח שיחות ובקרת איכות", re: /ניתוח|בקרת איכות|בקרה|סנטימנט|ai.*שיח|שיח.*ai/i },
    { name: "הקלטת שיחות", re: /הקלט/i },
    { name: "מכירות, מוקד והדרכת נציגים", re: /תסריט|מכיר|מוקד|הדרכ|נציג|קליטת עובד|שירות לקוחות/i },
    { name: "השם Callio", re: /callio|קליו|קאליו/i },
  ],
  stopzkor: [
    { name: "הקלטת שיחות בסמסונג", re: /סמסונג|samsung|גלקסי|galaxy|one ?ui/i },
    { name: "הקלטת שיחות באייפון", re: /אייפון|iphone|ios/i },
    { name: "הקלטת שיחות (כללי)", re: /הקלט|מקליט|record/i },
    { name: "סיכומי שיחות ותזכורות", re: /סיכום|תזכור|לזכור|שכח|תרשום/i },
    { name: "האם מותר להקליט (חוק)", re: /מותר|חוק|ידיעת|האזנת סתר/i },
    { name: "השם StopZkor", re: /stop ?zkor|סטופ ?זכור|סטופזכור/i },
  ],
  parkingcar: [
    { name: "השכרת חנייה (בעלי חניות)", re: /להשכיר|השכרת|משכיר|הכנסה מחני/i },
    { name: "חנייה לפי שעה / חנייה פנויה", re: /לפי שעה|פנוי|למצוא חני|חניה ב|חנייה ב|חניה ליד|חנייה ליד/i },
    { name: "חניון משותף ושכנים", re: /חניון משותף|שכנ|ועד בית|בניין|מתחם/i },
    { name: "חנייה (כללי)", re: /חני|parking/i },
    { name: "השם ParkingCar", re: /parking ?car|פארקינג ?קאר/i },
  ],
};

// The money searches per product (owner plan 21.12.2026, hub callio-027): the engine judges them by
// clicks from Google, not by average place (Callio's place "climbed" 62 -> 28 with no more impressions).
// Every search Google shows us for belongs to the first group whose pattern matches it, so variants
// ("תמלול הקלטה לטקסט", "תמלול הקלטות בעברית") count for their money search.
export const MONEY = {
  callio: [
    { name: "תמלול הקלטות", re: /(תמלול|תמליל|לתמלל).*הקלט|הקלט.*(תמלול|תמליל|לתמלל|לטקסט|לכתב)/i },
    { name: "תמלול שיחות", re: /(תמלול|תמליל|לתמלל).*שיח|שיח.*(תמלול|תמליל|לתמלל|לטקסט)/i },
    { name: "תמלול אודיו לטקסט", re: /אודיו|audio|קובץ קול|קבצי קול|שמע לטקסט|קול לטקסט|דיבור לטקסט|speech to text|(תמלול|תמליל|לתמלל).*(קול|שמע|mp3|וואטסאפ|הודע)/i },
    { name: "ניתוח שיחות מכירה", re: /ניתוח.*(שיח|מכיר)|(שיח|מכיר).*ניתוח|ai.*שיח|שיח.*ai/i },
  ],
};

// Clicks and impressions of each money group: per window (from the query rows we already have) and per
// week for 12 weeks (one extra query by date + query). Rare searches Google hides are not in the rows.
async function moneyOf(sc, site, groups, data, end) {
  const groupOf = (q) => groups.findIndex((g) => g.re.test(q));
  const sumWin = (rows) => {
    const out = groups.map(() => ({ c: 0, i: 0, posW: 0, top: null, topI: 0 }));
    for (const [q, x] of Object.entries(rows || {})) {
      const k = groupOf(q); if (k < 0) continue;
      const o = out[k]; o.c += x.c; o.i += x.i; o.posW += x.pos * x.i;
      if (x.i > o.topI) { o.topI = x.i; o.top = q; }
    }
    return out.map((o) => ({ c: o.c, i: o.i, pos: o.i ? r1(o.posW / o.i) : null, top: o.top }));
  };
  const win = Object.fromEntries(Object.entries(data).map(([k, rows]) => [k, sumWin(rows)]));
  let weekly = groups.map(() => []);
  try {
    const from = addDays(end, -(WEEKS * 7 - 1));
    const res = await sc.searchanalytics.query({ siteUrl: site, requestBody: { startDate: from, endDate: end, dimensions: ["date", "query"], rowLimit: 25000 } });
    const byDay = groups.map(() => ({}));
    for (const r of res.data.rows || []) {
      const k = groupOf(r.keys[1]); if (k < 0) continue;
      const d = (byDay[k][r.keys[0]] ||= { c: 0, i: 0 }); d.c += r.clicks; d.i += r.impressions;
    }
    weekly = byDay.map((bd) => {
      const weeks = [];
      for (let w = WEEKS - 1; w >= 0; w--) {
        const to = addDays(end, -7 * w), wf = addDays(to, -6); let c = 0, i = 0;
        for (let d = 0; d < 7; d++) { const x = bd[addDays(wf, d)]; if (x) { c += x.c; i += x.i; } }
        weeks.push({ from: wf, to, c, i });
      }
      return weeks;
    });
  } catch (e) { console.warn("money weekly:", e.message); }
  const groupsOut = groups.map((g, k) => ({ name: g.name, now: win.now[k], week: win.week[k], month: win.month[k], weekly: weekly[k] }));
  const tot = (k) => groupsOut.reduce((t, g) => ({ c: t.c + g[k].c, i: t.i + g[k].i }), { c: 0, i: 0 });
  const c28 = groupsOut.reduce((t, g) => t + g.weekly.slice(-4).reduce((a, w) => a + w.c, 0), 0);
  const c28prev = groupsOut.reduce((t, g) => t + g.weekly.slice(-8, -4).reduce((a, w) => a + w.c, 0), 0);
  return { groups: groupsOut, totals: { now: tot("now"), week: tot("week"), month: tot("month") }, clicks28: c28, clicks28_prev: c28prev };
}

// What the next step usually is, by where the main search stands. Used only when no action
// is planned or running for that system, so every row always says what happens next.
function defaultNext(pos, impressions) {
  if (pos == null) return "לא מופיעים בגוגל על החיפוש הזה. צריך עמוד ייעודי שעונה בדיוק עליו, עם קישור אליו מעמוד הבית ומהעמודים הקרובים.";
  if (pos <= 3) return "במקומות הראשונים. שומרים על העמוד, ומשפרים כותרת ותיאור כדי שיותר אנשים ילחצו.";
  if (pos <= 10) return "בעמוד הראשון של גוגל. משפרים כותרת ותיאור כדי לקבל קליקים, ומוסיפים שאלות ותשובות כדי לעלות לשלושת הראשונים.";
  if (pos <= 20) return "בעמוד השני, קרוב לעמוד הראשון. מחזקים את העמוד: עוד תוכן שעונה בדיוק על החיפוש וקישורים פנימיים אליו.";
  if (pos <= 50) return "בעמודים 3-5. מרחיבים את העמוד משמעותית (השוואה, טבלה, דוגמאות) ומוסיפים קישורים אליו מעמודים אחרים באתר.";
  return impressions >= 50
    ? "רחוקים (עמוד " + Math.ceil(pos / 10) + "), אבל גוגל כבר מראה אותנו הרבה. צריך סמכות: קישורים מאתרים אחרים ותוכן עמוק יותר בעמוד."
    : "רחוקים (עמוד " + Math.ceil(pos / 10) + "). צריך עמוד ממוקד יותר על החיפוש הזה וקישורים אליו.";
}

const PLACE_MIN_IMPR = 3; // a place based on 1-2 impressions jumps around; show it but do not call it a move

// Totals without dimensions: per-search rows leave out rare (anonymized) searches, so they undercount.
async function siteTotal(sc, site, from, to) {
  const res = await sc.searchanalytics.query({ siteUrl: site, requestBody: { startDate: from, endDate: to } });
  const r = (res.data.rows || [])[0];
  return { c: r ? r.clicks : 0, i: r ? r.impressions : 0 };
}

// Weekly totals for the trend chart: one query by date, grouped into 7-day weeks ending at `end`.
const WEEKS = 12;
async function weeklySeries(sc, site, end) {
  const from = addDays(end, -(WEEKS * 7 - 1));
  const res = await sc.searchanalytics.query({ siteUrl: site, requestBody: { startDate: from, endDate: end, dimensions: ["date"], rowLimit: 500 } });
  const byDay = {};
  for (const r of res.data.rows || []) byDay[r.keys[0]] = r;
  const weeks = [];
  for (let w = WEEKS - 1; w >= 0; w--) {
    const to = addDays(end, -7 * w), wf = addDays(to, -6);
    let c = 0, i = 0, pw = 0;
    for (let d = 0; d < 7; d++) { const r = byDay[addDays(wf, d)]; if (r) { c += r.clicks; i += r.impressions; pw += r.position * r.impressions; } }
    weeks.push({ from: wf, to, c, i, pos: i ? r1(pw / i) : null });
  }
  return weeks;
}

async function queryPage(sc, site, from, to) {
  const res = await sc.searchanalytics.query({ siteUrl: site, requestBody: { startDate: from, endDate: to, dimensions: ["query", "page"], rowLimit: 5000 } });
  const byQ = {};
  for (const r of res.data.rows || []) {
    const [q, page] = r.keys;
    const x = (byQ[q] ||= { i: 0, c: 0, posW: 0, pages: {} });
    x.i += r.impressions; x.c += r.clicks; x.posW += r.position * r.impressions;
    x.pages[page] = (x.pages[page] || 0) + r.impressions;
  }
  const out = {};
  for (const [q, x] of Object.entries(byQ)) {
    const page = Object.entries(x.pages).sort((a, b) => b[1] - a[1])[0][0];
    out[q] = { i: x.i, c: x.c, pos: r1(x.posW / x.i), page };
  }
  return out;
}

const pathOf = (u) => { try { const p = new URL(u).pathname; return p || "/"; } catch { return u || ""; } };
const short = (s, n = 170) => { s = String(s || "").replace(/\s+/g, " ").trim(); return s.length > n ? s.slice(0, n - 1).trim() + "…" : s; };

// Every action we know about, flattened: growth engine log, AL self-improvement loop, today's plan.
function loadActions() {
  const out = [];
  for (const a of readJson(path.join(DIR, "actions.json"), [])) {
    out.push({ product: a.product, page: a.page || "", text: a.what || "", date: a.date, state: "done", query: "" });
  }
  const loop = readJson(path.join(ROOT, "data", "seo-actions.json"), {});
  const KIND = { ctr: "שיפור כותרת ותיאור בגוגל", strengthen: "חיזוק העמוד בתוכן", newpost: "פוסט חדש", internal_links: "קישורים פנימיים" };
  for (const a of loop.actions || []) {
    if (a.status === "rejected" || a.status === "reverted") continue;
    const what = (KIND[a.kind] || "שיפור העמוד") + (a.query ? " עבור החיפוש \"" + a.query + "\"" : "");
    out.push({ product: "al", page: pathOf(a.page), text: what, date: a.proposedAt, state: a.status === "live" ? "done" : "waiting", query: a.query || "" });
  }
  const plan = readJson(path.join(DIR, "plan.json"), {});
  for (const a of (plan.plan && plan.plan.actions) || []) {
    out.push({ product: a.product, page: a.page || "", text: a.what || "", date: plan.date, state: a.owner_task ? "owner" : "planned", query: "" });
  }
  return out;
}

function actionsFor(product, sys, actions) {
  const pages = new Set(sys.pages);
  // An action with a page belongs to the system that ranks with that page (or whose search it targets);
  // only actions without a page are matched by their wording.
  const hits = actions.filter((a) => a.product === product && (
    a.query ? sys.re.test(a.query) : a.page ? pages.has(a.page) : sys.re.test(a.text)));
  hits.sort((a, b) => String(b.date).localeCompare(String(a.date)));
  const seen = new Set();
  return hits.filter((a) => { const k = a.text; if (seen.has(k)) return false; seen.add(k); return true; })
    .slice(0, 2).map((a) => ({ date: a.date, state: a.state, text: short(a.text) }));
}

export async function buildRank(sc, today = fmt(new Date())) {
  const end = addDays(today, -LAG);
  const win = {
    now: [addDays(end, -6), end],
    week: [addDays(end, -13), addDays(end, -7)],
    month: [addDays(end, -34), addDays(end, -28)],
  };
  const actions = loadActions();
  const products = {}, movers = [];
  for (const [p, site] of Object.entries(SITES)) {
    const data = {}, totals = {}; let weekly = [];
    try {
      for (const [k, [from, to]] of Object.entries(win)) { data[k] = await queryPage(sc, site, from, to); totals[k] = await siteTotal(sc, site, from, to); }
      try { weekly = await weeklySeries(sc, site, end); } catch (e) { weekly = []; }
    } catch (e) {
      products[p] = { name: NAMES[p], error: "אין גישה לנתוני גוגל: " + short(e.message || e, 100) };
      continue;
    }
    const allQ = new Set([...Object.keys(data.now), ...Object.keys(data.week), ...Object.keys(data.month)]);
    const sysOf = (q) => SYSTEMS[p].find((s) => s.re.test(q));
    const systems = SYSTEMS[p].map((s) => ({ name: s.name, re: s.re, qs: [] }));
    const other = [];
    for (const q of allQ) {
      const s = sysOf(q);
      const row = { q, now: data.now[q] || null, week: data.week[q] || null, month: data.month[q] || null };
      row.total = (row.now?.i || 0) + (row.week?.i || 0) + (row.month?.i || 0);
      if (s) systems.find((x) => x.name === s.name).qs.push(row); else other.push(row);

      // movers: place now vs 4 weeks ago (fall back to a week ago), both with enough impressions
      const base = row.month && row.month.i >= PLACE_MIN_IMPR ? ["month", row.month] : row.week && row.week.i >= PLACE_MIN_IMPR ? ["week", row.week] : null;
      if (base && row.now && row.now.i >= PLACE_MIN_IMPR) {
        const diff = r1(base[1].pos - row.now.pos); // positive = climbed
        if (Math.abs(diff) >= 3) movers.push({ product: p, q, from: base[1].pos, to: row.now.pos, since: base[0], diff, page: row.now.page ? pathOf(row.now.page) : "", impressions: row.now.i });
      }
    }
    const pick = (x) => x ? { pos: x.pos, i: x.i, c: x.c } : null;
    let money = null;
    if (MONEY[p]) { try { money = await moneyOf(sc, site, MONEY[p], data, end); } catch (e) { console.warn("money", p, e.message); } }
    products[p] = {
      name: NAMES[p], host: HOSTS[p],
      totals, weekly, ...(money ? { money } : {}),
      systems: systems.map((s) => {
        s.qs.sort((a, b) => b.total - a.total);
        const m = s.qs[0];
        const sum = (k) => s.qs.reduce((t, r) => ({ c: t.c + (r[k]?.c || 0), i: t.i + (r[k]?.i || 0) }), { c: 0, i: 0 });
        const pages = [...new Set(s.qs.map((r) => (r.now || r.week || r.month).page).filter(Boolean).map(pathOf))];
        const out = {
          name: s.name,
          main: m ? m.q : null,
          page: m ? pathOf((m.now || m.week || m.month).page) : null,
          now: m ? pick(m.now) : null, week: m ? pick(m.week) : null, month: m ? pick(m.month) : null,
          searches: s.qs.length, totals: { now: sum("now"), week: sum("week") },
          also: s.qs.slice(1, 4).map((r) => ({ q: r.q, pos: r.now ? r.now.pos : null })),
        };
        const acts = actionsFor(p, { re: s.re, pages }, actions);
        const planned = acts.find((a) => a.state === "planned" || a.state === "owner");
        out.actions = acts;
        out.next = planned ? null : defaultNext(out.now ? out.now.pos : null, s.qs.reduce((t, r) => t + (r.now?.i || 0), 0));
        return out;
      }),
      other: other.sort((a, b) => b.total - a.total).slice(0, 6).map((r) => ({ q: r.q, pos: r.now ? r.now.pos : null, was: r.month ? r.month.pos : r.week ? r.week.pos : null, i: r.now ? r.now.i : 0 })),
    };
  }
  movers.sort((a, b) => Math.abs(b.diff) * Math.log2(1 + b.impressions) - Math.abs(a.diff) * Math.log2(1 + a.impressions));
  return {
    generated: new Date().toISOString(), windows: win,
    products,
    up: movers.filter((m) => m.diff > 0).slice(0, 6),
    down: movers.filter((m) => m.diff < 0).slice(0, 6),
  };
}

async function main() {
  const keyJson = process.env.GOOGLE_SERVICE_ACCOUNT_KEY;
  if (!keyJson) { console.warn("No GOOGLE_SERVICE_ACCOUNT_KEY: skipping rank.json"); return; }
  const auth = new google.auth.GoogleAuth({ credentials: JSON.parse(keyJson), scopes: ["https://www.googleapis.com/auth/webmasters.readonly"] });
  const sc = google.searchconsole({ version: "v1", auth });
  const r = await buildRank(sc);
  fs.mkdirSync(DIR, { recursive: true });
  fs.writeFileSync(path.join(DIR, "rank.json"), JSON.stringify(r, null, 1) + "\n");
  for (const [p, x] of Object.entries(r.products)) console.log(p, x.error || (x.systems.length + " systems, " + x.totals.now.i + " impressions" + (x.money ? ", money clicks 28d " + x.money.clicks28 + " (before " + x.money.clicks28_prev + ")" : "")));
  console.log("up", r.up.length, "down", r.down.length);
}

if (import.meta.url === pathToFileURL(process.argv[1] || "").href) main().catch((e) => { console.error(e); process.exit(1); });
