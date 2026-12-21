// Growth engine: per-product targets (owner rule 12.12.2026).
// Every product has up to 12 main Google searches ("targets"; owner 18.12: work wide, was 4). Each day:
//   - trend: average position over the last 7 final days vs the 7 before -> green / red / flat
//   - every 14 days a target must have climbed at least 1 place since its last check, or it escalates
//     to a stronger kind of action: strengthen_page -> new_page -> cross_link -> outreach
//   - a target in places 1-3 is "top" and only watched.
// Targets are picked from Search Console (most impressions, no brand names) and never dropped by the
// engine; the owner can edit data/growth/targets.json (pinned: true keeps a query, remove to drop it).
import fs from "node:fs";
import path from "node:path";
import { google } from "googleapis";
import { SYSTEMS } from "./rank.mjs";

const r1 = (n) => Math.round(n * 10) / 10;
const fmt = (d) => d.toISOString().slice(0, 10);
const addDays = (s, n) => { const d = new Date(s + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return fmt(d); };
const days = (a, b) => Math.round((new Date(b) - new Date(a)) / 864e5);

export const LEVELS = ["strengthen_page", "new_page", "cross_link", "outreach"];
export const LEVEL_HE = { strengthen_page: "חיזוק העמוד", new_page: "עמוד ייעודי חדש", cross_link: "קישורים פנימיים מכל האתרים", outreach: "קישורים מאתרים אחרים" };
const PER_PRODUCT = 12, PER_PAGE = 3, STEP_DAYS = 14, MIN_IMPR = 3;
// Extra tracks that live on a product's site but are promoted on their own (owner 18.12.2026):
// "tools" = the free tools on al-systems.co.il (/tools/*.html). Their searches never take an AL slot.
export const TRACKS = { tools: { site: "al", name: "כלים חינמיים", prefix: "/tools/" } };
const TOOL_GROUP = (SYSTEMS.al || []).find((g) => g.name.startsWith("כלים חינמיים"));
// owner focus (data/growth/focus.json): a listed product only gets targets on its money pages
const FOCUS = (() => { try { return JSON.parse(fs.readFileSync(path.resolve(import.meta.dirname, "..", "..", "data", "growth", "focus.json"), "utf8")); } catch { return {}; } })();
// hand-kept "one page per search" map (data/growth/page-owners.json): the target page for these searches
const OWNERS = (() => { try { return JSON.parse(fs.readFileSync(path.resolve(import.meta.dirname, "..", "..", "data", "growth", "page-owners.json"), "utf8")); } catch { return {}; } })();
const ownerOf = (p, q) => OWNERS[TRACKS[p]?.site || p]?.[String(q).toLowerCase().trim()] || null;
const normPg = (pg) => pg.replace(/\/$/, "").replace(/\.html$/, "") || "/";
const focusOk = (p, pg) => !Array.isArray(FOCUS[p]?.pages) || FOCUS[p].pages.map(normPg).includes(normPg(pg));
const isToolPage = (pg) => /^\/tools\/[a-z0-9-]+\.html$/.test(pg);
// customer-intent groups per product (same as the dashboard), without the brand-name group
const intentOf = (p, q) => {
  // tools: any search Google answers with a tool page (the page filter in pickNew decides)
  if (p === "tools") return TOOL_GROUP || { name: "כלים חינמיים" };
  return (SYSTEMS[p] || []).filter((g) => !g.name.startsWith("השם")).find((g) => g.re.test(q));
};
const BRAND = /callio|קליו|stop ?zkor|סטופ ?זכור|סטופזכור|parking ?car|פרקינג|a\.?l ?systems|al-systems|אדיר|controller|קונטרולר/i;

let sc = null;
function gsc() {
  if (sc || !process.env.GOOGLE_SERVICE_ACCOUNT_KEY) return sc;
  const auth = new google.auth.GoogleAuth({ credentials: JSON.parse(process.env.GOOGLE_SERVICE_ACCOUNT_KEY), scopes: ["https://www.googleapis.com/auth/webmasters.readonly"] });
  return (sc = google.searchconsole({ version: "v1", auth }));
}
async function query(site, body) {
  const c = gsc(); if (!c) return null;
  try { return (await c.searchanalytics.query({ siteUrl: site, requestBody: body })).data.rows || []; } catch (e) { console.warn("targets gsc:", e.message); return null; }
}
async function posOf(site, q, from, to) {
  const rows = await query(site, { startDate: from, endDate: to, dimensions: ["query"], rowLimit: 5, dimensionFilterGroups: [{ filters: [{ dimension: "query", operator: "equals", expression: q }] }] });
  const r = rows && rows[0];
  return r ? { pos: r1(r.position), impr: r.impressions, clicks: r.clicks } : { pos: null, impr: 0, clicks: 0 };
}
const norm = (s) => s.toLowerCase().replace(/[^\p{L}\p{N} ]/gu, " ").replace(/\s+/g, " ").trim();
const similar = (a, b) => { const A = norm(a), B = norm(b); return A === B || A.includes(B) || B.includes(A); };

async function pickNew(p, site, have, n, today, lag) {
  const to = addDays(today, -lag), from = addDays(to, -27);
  const rows = await query(site, { startDate: from, endDate: to, dimensions: ["query", "page"], rowLimit: 2000 });
  if (!rows) return [];
  const byQ = {};
  for (const r of rows) {
    const [q, page] = r.keys; const x = (byQ[q] ||= { q, impr: 0, pages: {} });
    x.impr += r.impressions; x.pages[page] = (x.pages[page] || 0) + r.impressions;
  }
  const out = [];
  const sorted = Object.values(byQ).sort((a, b) => b.impr - a.impr).filter((x) => x.impr >= MIN_IMPR && !BRAND.test(x.q) && norm(x.q).length >= 4 && intentOf(p, x.q));
  // first pass: one target per intent group (spread), second pass: fill up by impressions
  for (const pass of [1, 2]) for (const x of sorted) {
    if (out.length >= n) break;
    if ([...have, ...out].some((t) => similar(t.query, x.q))) continue;
    if (pass === 1 && [...have, ...out].some((t) => intentOf(p, t.query) === intentOf(p, x.q))) continue;
    const ranked = Object.entries(x.pages).sort((a, b) => b[1] - a[1]).map(([pg]) => pg.replace(/^https?:\/\/[^/]+/, "") || "/");
    // tools track: only searches Google answers with one of our tool pages; AL track: never a tool page
    const page = p === "tools" ? ranked.find(isToolPage) : ranked[0];
    if (!page || (p === "al" && isToolPage(page)) || !focusOk(p, page)) continue;
    // spread: at most PER_PAGE searches per page, so the work covers many pages, not one page's variants
    if ([...have, ...out].filter((t) => t.page === (p === "al" || p === "tools" ? livePage(page) : page)).length >= PER_PAGE) continue;
    out.push({ query: x.q, page: ownerOf(p, x.q) || (p === "al" || p === "tools" ? livePage(page) : page) });
  }
  return out;
}

// AL pages merged into another page are meta-refresh stubs: the target belongs to the page they point to
function livePage(page) {
  try {
    const f = path.resolve(import.meta.dirname, "..", "..", page.replace(/^\//, "") || "index.html");
    const m = fs.readFileSync(f, "utf8").match(/http-equiv=["']refresh["'][^>]+url=([^"'>]+)/i);
    if (!m) return page;
    return new URL(m[1].trim(), "https://al-systems.co.il" + page).pathname;
  } catch { return page; }
}

// Returns { targets, status: {product: {...}}, escalations: [...] } and writes targets.json
export async function runTargets({ dir, sites, products, today, lag }) {
  const file = path.join(dir, "targets.json");
  let t; try { t = JSON.parse(fs.readFileSync(file, "utf8")); } catch { t = { started: today, products: {} }; }
  if (!gsc()) return { targets: t, status: {}, escalations: [] };
  const end = addDays(today, -lag), start = addDays(end, -6), pEnd = addDays(start, -1), pStart = addDays(pEnd, -6);
  const status = {}, escalations = [];
  const keys = [...Object.keys(products), ...Object.keys(TRACKS).filter((k) => products[TRACKS[k].site])];
  for (const p of keys) {
    const site = sites[TRACKS[p]?.site || p]; if (!site) continue;
    // targets that are not a customer search for this product are dropped, unless the owner pinned them
    const perPage = {};
    for (const x of t.products[p] || []) { const o = ownerOf(p, x.query); if (o && o !== x.page) { x.page_was = x.page; x.page = o; } }
    const list = (t.products[p] = (t.products[p] || []).filter((x) => x.pinned || intentOf(p, x.query))
      // owner 18.12: spread the work. Keep the oldest PER_PAGE targets of a page and only focus pages (pinned always stay)
      .filter((x) => x.pinned || (focusOk(p, x.page) && (perPage[x.page] = (perPage[x.page] || 0) + 1) <= PER_PAGE)));
    if (list.length < PER_PRODUCT) {
      for (const n of await pickNew(p, site, list, PER_PRODUCT - list.length, today, lag)) list.push({ ...n, added: today, level: 0, level_since: null, level_pos: null, start_pos: null, best_pos: null, hist: [] });
    }
    let green = 0, red = 0, flat = 0, top = 0, nodata = 0;
    for (const x of list) {
      const now = await posOf(site, x.query, start, end), prev = await posOf(site, x.query, pStart, pEnd);
      const delta = now.pos != null && prev.pos != null ? r1(prev.pos - now.pos) : null; // + = climbed
      let trend = now.pos == null ? "nodata" : delta == null ? "new" : delta >= 0.5 ? "up" : delta <= -0.5 ? "down" : "flat";
      if (now.pos != null && now.pos <= 3) trend = trend === "down" ? "down" : "top";
      x.last = { date: today, pos: now.pos, impr: now.impr, clicks: now.clicks, prev_pos: prev.pos, delta, trend };
      if (x.start_pos == null && now.pos != null) x.start_pos = now.pos;
      if (now.pos != null && (x.best_pos == null || now.pos < x.best_pos)) x.best_pos = now.pos;
      if (!x.level_since && now.pos != null) { x.level_since = today; x.level_pos = now.pos; }
      x.hist = [...(x.hist || []).filter((h) => h.d !== today), { d: today, pos: now.pos, impr: now.impr }].slice(-90);
      ({ up: () => green++, new: () => green++, top: () => top++, down: () => red++, flat: () => flat++, nodata: () => nodata++ })[trend]();
      // the 14-day rule
      if (x.level_since && days(x.level_since, today) >= STEP_DAYS && now.pos != null) {
        const climbed = x.level_pos != null && now.pos <= x.level_pos - 1;
        x.checks = [...(x.checks || []), { d: today, from: x.level_pos, to: now.pos, level: LEVELS[x.level], ok: climbed || now.pos <= 3 }].slice(-20);
        if (climbed || now.pos <= 3) { x.level_since = today; x.level_pos = now.pos; }
        else {
          x.level = Math.min(x.level + 1, LEVELS.length - 1);
          x.level_since = today; x.level_pos = now.pos;
          escalations.push({ product: p, query: x.query, page: x.page, pos: now.pos, type: LEVELS[x.level] });
        }
      }
    }
    const withPos = list.filter((x) => x.last?.pos != null);
    status[p] = { targets: list.length, green, red, flat, top, nodata,
      avg_pos: withPos.length ? r1(withPos.reduce((a, x) => a + x.last.pos, 0) / withPos.length) : null,
      avg_prev: withPos.filter((x) => x.last.prev_pos != null).length ? r1(withPos.filter((x) => x.last.prev_pos != null).reduce((a, x) => a + x.last.prev_pos, 0) / withPos.filter((x) => x.last.prev_pos != null).length) : null,
      color: red > green ? "red" : green + top > 0 && red === 0 ? "green" : green > red ? "green" : "flat" };
  }
  t.updated = today;
  fs.writeFileSync(file, JSON.stringify(t, null, 1) + "\n");
  return { targets: t, status, escalations };
}

// Escalation -> a suggestion the rest of the engine understands (suggestions.json / loop-priority.json)
export function escalationAction(e, productName) {
  // a track's work is done on its site's product (tools -> the AL site and its automatic pipeline)
  const track = TRACKS[e.product];
  if (track) return { ...escalationAction({ ...e, product: track.site }, productName), track: e.product };
  const auto = e.product === "al" && e.type !== "outreach";
  const what = {
    strengthen_page: `לחזק את ${e.page} לחיפוש ״${e.query}״: להרחיב את התשובה, לענות על השאלות של החיפוש ולהוסיף קישורים פנימיים אליו`,
    new_page: `עמוד ייעודי חדש ב-${productName} לחיפוש ״${e.query}״ (העמוד ${e.page} לא זז מעבר למקום ${e.pos} גם אחרי חיזוק)`,
    cross_link: `קישורים לעמוד ${e.page} (״${e.query}״) מהעמודים החזקים בכל האתרים שלנו (AL, Callio, StopZkor, ParkingCar)`,
    outreach: `קישור מאתר חיצוני לעמוד ${e.page} (״${e.query}״): פנייה לאתר או קהילה רלוונטיים, עם טיוטה מוכנה`,
  }[e.type];
  return { type: e.type, product: e.product, page: e.page, what, why: `יעד ״${e.query}״ במקום ${e.pos} לא השתפר ב-14 יום: הסלמה ל${LEVEL_HE[e.type]}`, owner_task: !auto, escalation: true };
}

export const ARROW = { up: "🟢", new: "🟢", top: "🏆", down: "🔴", flat: "⚪", nodata: "…" };

// node scripts/growth/targets.mjs  -> refresh targets only (no AI, no WhatsApp); used by the "targets_only" run
if (process.argv[1] && import.meta.filename === path.resolve(process.argv[1])) {
  const { SITES } = await import("./snapshot.mjs");
  const PRODUCTS = { al: "A.L Systems", callio: "Callio", stopzkor: "StopZkor", parkingcar: "ParkingCar" };
  const dir = path.resolve(import.meta.dirname, "..", "..", "data", "growth");
  const r = await runTargets({ dir, sites: SITES, products: PRODUCTS, today: fmt(new Date()), lag: 3 });
  console.log(JSON.stringify(r.status, null, 1));
  for (const [p, l] of Object.entries(r.targets.products || {})) for (const x of l) console.log(p, "|", x.query, "|", x.page, "|", x.last?.prev_pos, "->", x.last?.pos, x.last?.trend);
}
