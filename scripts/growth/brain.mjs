// Growth engine, step 2: decide and learn. Runs daily after snapshot.mjs.
//  1. Scoreboard: last 7 complete days vs the 7 before, and vs the frozen baseline (4.12.2026).
//  2. Evaluates every action in data/growth/actions.json at +14 and +28 days (before/after, same length).
//  3. Checkpoint (owner rule): from CHECKPOINT_DATE, once, a full before/after report with a verdict and
//     a rollback list for whatever got worse.
//  4. Asks Claude for today's 1-3 highest-impact actions from a fixed playbook, using the numbers,
//     the page-level opportunities and the lessons from past actions.
// Writes data/growth/{plan.json, actions.json, baseline.json, checkpoint-*.json} and .growth-message.txt
// (the WhatsApp text). Never edits the site itself: automated changes go through their own PR bots.
import { google } from "googleapis";
import Anthropic from "@anthropic-ai/sdk";
import fs from "node:fs";
import path from "node:path";
import { SITES, loadHistory } from "./snapshot.mjs";

const ROOT = path.resolve(import.meta.dirname, "..", "..");
const DIR = path.join(ROOT, "data", "growth");
const CHECKPOINT_DATE = "2026-12-18";
const BASELINE_DATE = "2026-12-04";
const PRODUCTS = { al: "A.L Systems", callio: "Callio", stopzkor: "StopZkor" };
const LAG = 3; // Search Console days are final after ~3 days

const fmt = (d) => d.toISOString().slice(0, 10);
const addDays = (s, n) => { const d = new Date(s + "T00:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return fmt(d); };
const today = fmt(new Date());
const readJson = (f, def) => { try { return JSON.parse(fs.readFileSync(path.join(DIR, f), "utf8")); } catch { return def; } };
const writeJson = (f, v) => fs.writeFileSync(path.join(DIR, f), JSON.stringify(v, null, 1) + "\n");
const r1 = (n) => Math.round(n * 10) / 10;

// ---------- sums over a date range (inclusive) ----------
function sumRange(h, from, to) {
  const out = {};
  for (const p of Object.keys(PRODUCTS)) out[p] = { clicks: 0, impressions: 0, posW: 0, days: 0 };
  out.leads = 0; out.tool_use = 0; out.tool_download = 0; out.promo_click = 0;
  for (let d = from; d <= to; d = addDays(d, 1)) {
    const x = h.days[d]; if (!x) continue;
    for (const p of Object.keys(PRODUCTS)) if (x[p]) {
      out[p].clicks += x[p].clicks; out[p].impressions += x[p].impressions;
      out[p].posW += x[p].position * x[p].impressions; out[p].days++;
    }
    out.leads += x.leads || 0;
    if (x.tools) { out.tool_use += x.tools.use || 0; out.tool_download += (x.tools.download || 0) + (x.tools.copy || 0); out.promo_click += x.tools.promo_click || 0; }
  }
  for (const p of Object.keys(PRODUCTS)) out[p].position = out[p].impressions ? r1(out[p].posW / out[p].impressions) : null, delete out[p].posW;
  return out;
}
function socialGain(h, from, to) {
  // views gained between the closest snapshots around the range
  const snaps = Object.entries(h.days).filter(([, x]) => x.social_total).sort(([a], [b]) => a.localeCompare(b));
  const at = (d) => (snaps.filter(([k]) => k <= d).pop() || [])[1]?.social_total;
  const a = at(from) || {}, b = at(to) || {};
  const out = {}; for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) out[k] = (b[k] || 0) - (a[k] || 0);
  return out;
}
const pct = (a, b) => (b ? Math.round(((a - b) / b) * 100) : a ? 100 : 0);

// ---------- Search Console: page-level opportunities and per-page evaluation ----------
let sc = null;
function gsc() {
  if (sc || !process.env.GOOGLE_SERVICE_ACCOUNT_KEY) return sc;
  const auth = new google.auth.GoogleAuth({ credentials: JSON.parse(process.env.GOOGLE_SERVICE_ACCOUNT_KEY), scopes: ["https://www.googleapis.com/auth/webmasters.readonly"] });
  return (sc = google.searchconsole({ version: "v1", auth }));
}
async function pageQueryRows(site, from, to, page) {
  const c = gsc(); if (!c) return [];
  const body = { startDate: from, endDate: to, dimensions: ["page", "query"], rowLimit: 1000 };
  if (page) body.dimensionFilterGroups = [{ filters: [{ dimension: "page", operator: "equals", expression: page }] }];
  try { return (await c.searchanalytics.query({ siteUrl: site, requestBody: body })).data.rows || []; } catch { return []; }
}
async function opportunities() {
  const to = addDays(today, -LAG), from = addDays(to, -27), out = [];
  for (const [p, site] of Object.entries(SITES)) {
    const rows = await pageQueryRows(site, from, to);
    const byPage = {};
    for (const r of rows) {
      const [page, q] = r.keys; const x = (byPage[page] ||= { page, impressions: 0, clicks: 0, top: [] });
      x.impressions += r.impressions; x.clicks += r.clicks; x.top.push({ q, i: r.impressions, pos: r1(r.position) });
    }
    for (const x of Object.values(byPage)) {
      x.top.sort((a, b) => b.i - a.i); x.top = x.top.slice(0, 4);
      out.push({ product: p, page: x.page.replace(/^https?:\/\/[^/]+/, ""), impressions: x.impressions, clicks: x.clicks, best: x.top });
    }
  }
  return out.sort((a, b) => b.impressions - a.impressions).slice(0, 25);
}

// ---------- what each page says right now (so the plan never proposes what is already there) ----------
const ORIGIN = { al: "https://al-systems.co.il", callio: "https://callio-ai.com", stopzkor: "https://stopzkor.co.il" };
const decode = (t) => t.replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&nbsp;/g, " ").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n));
const textOf = (h) => decode(h.replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();
async function pageFacts(product, page) {
  if (!ORIGIN[product] || !page) return null;
  try {
    const ctl = AbortSignal.timeout(10000);
    const r = await fetch(ORIGIN[product] + page, { signal: ctl, redirect: "follow", headers: { "User-Agent": "Mozilla/5.0 (compatible; growth-engine)" } });
    if (!r.ok) return { status: r.status };
    const html = await r.text();
    const pick = (re) => { const m = html.match(re); return m ? textOf(m[1]).slice(0, 200) : ""; };
    const body = html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<header[\s\S]*?<\/header>|<footer[\s\S]*?<\/footer>|<nav[\s\S]*?<\/nav>/gi, " ");
    const h2 = [...body.matchAll(/<h2[^>]*>([\s\S]*?)<\/h2>/gi)].map((m) => textOf(m[1]).slice(0, 80)).filter(Boolean).slice(0, 12);
    return {
      title: pick(/<title[^>]*>([\s\S]*?)<\/title>/i),
      description: pick(/<meta\s+name=["']description["']\s+content=["']([^"']*)["']/i) || pick(/<meta\s+content=["']([^"']*)["']\s+name=["']description["']/i),
      h1: pick(/<h1[^>]*>([\s\S]*?)<\/h1>/i),
      h2,
      words: textOf(body).split(" ").length,
      noindex: /<meta[^>]+name=["']robots["'][^>]+noindex/i.test(html) || undefined,
      redirect_to: (html.match(/<meta[^>]+http-equiv=["']refresh["'][^>]+content=["']\s*\d+\s*;\s*url=([^"']+)["']/i) || [])[1] || undefined,
      canonical: (() => { const c = (html.match(/<link[^>]+rel=["']canonical["'][^>]+href=["']([^"']+)["']/i) || [])[1]; return c && !c.endsWith(page) ? c : undefined; })(),
    };
  } catch (e) { return { error: String(e.name || e) }; }
}
async function withFacts(list) {
  const out = [];
  for (const x of list) out.push({ ...x, now: await pageFacts(x.product, x.page) });
  return out;
}
// the free tools that already exist on the AL site (titles from the repo, which is checked out here)
function existingTools() {
  const dir = path.join(ROOT, "tools");
  try {
    return fs.readdirSync(dir).filter((f) => f.endsWith(".html") && !["index.html", "card.html"].includes(f)).map((f) => {
      const t = (fs.readFileSync(path.join(dir, f), "utf8").match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || "";
      return `/tools/${f}: ${textOf(t)}`;
    });
  } catch { return []; }
}

// ---------- action ledger ----------
async function measure(action, from, to) {
  const h = loadHistory();
  if (action.page && SITES[action.product]) {
    const url = (action.product === "al" ? "https://al-systems.co.il" : SITES[action.product].replace(/\/$/, "")) + action.page;
    const rows = await pageQueryRows(SITES[action.product], from, to, url);
    const s = rows.reduce((a, r) => ({ clicks: a.clicks + r.clicks, impressions: a.impressions + r.impressions, posW: a.posW + r.position * r.impressions }), { clicks: 0, impressions: 0, posW: 0 });
    return { clicks: s.clicks, impressions: s.impressions, position: s.impressions ? r1(s.posW / s.impressions) : null, scope: "page" };
  }
  const s = sumRange(h, from, to);
  if (action.metric === "leads") return { leads: s.leads, scope: "leads" };
  if (action.metric === "tools") return { tool_use: s.tool_use, tool_download: s.tool_download, promo_click: s.promo_click, scope: "tools" };
  return { ...(s[action.product] || {}), scope: "site" };
}
function verdict(before, after) {
  // more impressions or clicks without a big position loss = better
  const gain = (after.clicks ?? after.leads ?? after.tool_use ?? 0) - (before.clicks ?? before.leads ?? before.tool_use ?? 0);
  const impr = (after.impressions || 0) - (before.impressions || 0);
  const posDrop = after.position && before.position ? after.position - before.position : 0; // + = worse
  if (gain > 0 || (impr > 0 && posDrop < 5)) return "better";
  if (gain < 0 || impr < -Math.max(5, (before.impressions || 0) * 0.2) || posDrop > 5) return "worse";
  return "flat";
}
async function evaluateActions(actions) {
  const done = [];
  for (const a of actions) {
    for (const n of [14, 28]) {
      const k = "check" + n; if (a[k] || addDays(a.date, n + LAG) > today) continue;
      const after = await measure(a, a.date, addDays(a.date, n - 1));
      const before = await measure(a, addDays(a.date, -n), addDays(a.date, -1));
      a[k] = { at: today, before, after, verdict: verdict(before, after) };
      done.push({ a, n });
    }
  }
  return done;
}

// ---------- the daily plan ----------
const PLAYBOOK = `
- strengthen_page: עמוד עם הרבה הופעות במקום 8-30: להרחיב, לענות טוב יותר על החיפושים שלו, קישורים פנימיים אליו. (אוטומטי: PR)
- ctr_fix: עמוד במקום 1-10 עם הרבה הופעות ומעט קליקים: כותרת ותיאור חדשים. (אוטומטי: PR דרך seo-loop)
- weekly_post: פוסט על החיפוש הכי מבוקש השבוע שעוד לא כוסה. (אוטומטי: בוט הבלוג)
- new_free_tool: כלי חינמי חדש ב-AL לפי נפח חיפוש מוכח, שמפנה ל-StopZkor/Callio. (אוטומטי: PR)
- cross_link: קישור בין האתרים (AL↔Callio↔StopZkor) מעמוד חזק לעמוד שצריך חיזוק. (אוטומטי: PR)
- youtube_howto: סרטון קצר "איך עושים X" לכלי או למוצר, עם קישור. (הסטודיו, אישור של אדיר)
- play_listing: שיפור/ניסוי בדף של StopZkor בגוגל פליי (כותרת, תיאור, צילומי מסך, בקשת דירוג). (משימה לאדיר, עם טקסט מוכן)
- outreach: פנייה לאתר/עיתון/קהילה ישראלית לקישור או אזכור. (משימה לאדיר, עם טיוטה מוכנה)
- fb_scan: סריקת קבוצות פייסבוק לפוסטים של לקוחות פוטנציאליים. (משימה: אדיר כותב "תסרוק קבוצות")`;

const PLAN_TOOL = {
  name: "daily_plan",
  description: "Today's growth actions.",
  input_schema: {
    type: "object",
    properties: {
      summary: { type: "string", description: "2-3 short Hebrew sentences: what moved this week and why it matters." },
      actions: {
        type: "array", maxItems: 3,
        items: {
          type: "object",
          properties: {
            type: { type: "string", enum: ["strengthen_page", "ctr_fix", "weekly_post", "new_free_tool", "cross_link", "youtube_howto", "play_listing", "outreach", "fb_scan"] },
            product: { type: "string", enum: Object.keys(PRODUCTS) },
            page: { type: "string", description: "path on the product's site, if the action is about one page" },
            what: { type: "string", description: "Hebrew, one concrete sentence: exactly what to do" },
            why: { type: "string", description: "Hebrew, the numbers behind it" },
            owner_task: { type: "boolean", description: "true if Adir must do it himself" },
          },
          required: ["type", "product", "what", "why", "owner_task"],
        },
      },
    },
    required: ["summary", "actions"],
  },
};

async function plan(score, opps, lessons, recent, past, tools) {
  if (!process.env.ANTHROPIC_API_KEY) return null;
  const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
  const prompt = `אתה מנהל הצמיחה של שלושה מוצרים של אדיר לוי: A.L Systems (al-systems.co.il, מערכות לעסקים + כלים חינמיים), Callio (callio-ai.com, ניתוח שיחות למוקדים), StopZkor (stopzkor.co.il + אפליקציית אנדרואיד להקלטת ותמלול שיחות).
המטרה: יותר לידים, הרשמות והתקנות, ולא רק כניסות. בחר עד 3 פעולות להיום עם ההשפעה הגדולה ביותר.

## לוח תוצאות (7 ימים אחרונים מול 7 קודמים מול בסיס 4.12)
${JSON.stringify(score, null, 1)}

## עמודים עם הכי הרבה הופעות ב-28 יום (הזדמנויות)
לכל עמוד, בשדה now: מה כתוב בו היום באתר החי (כותרת, תיאור, H1, כותרות הפרקים, מספר מילים).
${JSON.stringify(opps, null, 1)}

## הכלים החינמיים שכבר קיימים באתר AL (לא להציע אותם שוב)
${tools.length ? tools.map((t) => `- ${t}`).join("\n") : "(לא ידוע)"}

## כל מה שכבר נעשה ב-60 הימים האחרונים בעמודים האלה (לפי עמוד)
${past.length ? past.map((a) => `- ${a.date} ${a.type || ""} ${a.product} ${a.page}: ${a.what}`).join("\n") : "(אין)"}

## לקחים מפעולות קודמות (נמדדו אחרי 14/28 יום)
${lessons.length ? lessons.map((l) => `- ${l}`).join("\n") : "(עוד אין)"}

## פעולות ב-14 הימים האחרונים (לא לחזור עליהן)
${recent.length ? recent.map((a) => `- ${a.date} ${a.type} ${a.product} ${a.page || ""}: ${a.what}`).join("\n") : "(אין)"}

## תפריט הפעולות
${PLAYBOOK}

## כללים
- סמכות (קישורים ואזכורים) היא המנוף העיקרי; עדיף לחזק עמוד קיים מאשר לכתוב עוד פוסט על אותו נושא (קניבליזציה).
- רק חיפושים של לקוחות פוטנציאליים (בעלי עסקים/מנהלים/משתמשי אנדרואיד שרוצים להקליט שיחות).
- כל פעולה חייבת להיות מבוססת על מספר מהנתונים למעלה. בלי להמציא.
- לכל היותר משימה אחת לאדיר ביום, וקצרה.
- StopZkor: בלי שום אזכור של וואטסאפ.
- גם כשחסרים נתונים, תמיד יש 1-3 פעולות לפי מה שכן ידוע (למשל העמודים עם הכי הרבה הופעות).
- לפני ctr_fix: קרא את הכותרת והתיאור שבשדה now. אל תציע כותרת שכבר קיימת או כמעט זהה לה; אם הכותרת הנוכחית כבר מכסה את החיפושים, בחר פעולה אחרת.
- לפני strengthen_page: קרא את כותרות הפרקים (h2) שבשדה now. אל תציע להוסיף פרק שכבר קיים בעמוד.
- עמוד שעבר שינוי ב-14 הימים האחרונים (ברשימת מה שכבר נעשה): לא לגעת בו שוב עד שהשינוי נמדד, אחרת אי אפשר לדעת מה עזר.
- עמוד שבשדה now יש לו status או error: אל תציע עליו פעולה בלי לציין שהוא לא נטען.
- עמוד שבשדה now יש לו redirect_to או canonical לעמוד אחר: הוא כבר מאוחד לעמוד ההוא. לא להציע עליו הפניה או חיזוק; אם צריך, לחזק את עמוד היעד.

החזר JSON בלבד, בלי טקסט לפני או אחרי, במבנה הזה:
${JSON.stringify(PLAN_TOOL.input_schema.properties.actions.items.properties)}
כלומר: {"summary": "...", "actions": [{"type": "...", "product": "...", "page": "...", "what": "...", "why": "...", "owner_task": false}]}`;
  const msg = await anthropic.messages.create({ model: "claude-opus-5-5", max_tokens: 8000, messages: [{ role: "user", content: prompt + "\nבתוך טקסט בעברית כתוב גרשיים כ-״ (למשל מע״מ), לא כ-\"." }] });
  const text = msg.content.filter((b) => b.type === "text").map((b) => b.text).join("");
  let out = null;
  const raw = text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1);
  for (const candidate of [raw, raw.replace(/([א-ת])"([א-ת])/g, "$1״$2")]) {
    try { out = JSON.parse(candidate); break; } catch { /* try the repaired text */ }
  }
  if (!out) { console.warn("plan: bad JSON (stop=" + msg.stop_reason + ")", text.slice(-600)); return null; }
  const types = PLAN_TOOL.input_schema.properties.actions.items.properties.type.enum;
  out.actions = (Array.isArray(out.actions) ? out.actions : [])
    .filter((a) => a && types.includes(a.type) && PRODUCTS[a.product] && a.what)
    .slice(0, 3);
  return out;
}

// ---------- checkpoint report (owner rule) ----------
function checkpoint(h, baseline, actions) {
  const end = addDays(today, -LAG), start = addDays(end, -13);
  const now = sumRange(h, start, end);
  const rows = Object.keys(PRODUCTS).map((p) => {
    const b = baseline.per14[p], n = now[p];
    const v = verdict(b, n);
    return { product: p, before: b, now: n, verdict: v };
  });
  const worse = actions.filter((a) => a.check14?.verdict === "worse");
  return { date: today, window: [start, end], baselineWindow: baseline.window14, products: rows, leads: { before: baseline.leads14, now: now.leads }, rollback: worse.map((a) => ({ id: a.id, what: a.what, pr: a.pr || null, before: a.check14.before, after: a.check14.after })) };
}

async function main() {
  fs.mkdirSync(DIR, { recursive: true });
  const h = loadHistory();
  const end = addDays(today, -LAG), start = addDays(end, -6);
  const week = sumRange(h, start, end), prev = sumRange(h, addDays(start, -7), addDays(start, -1));

  // frozen baseline: the 14 and 28 days before 4.12 (Search Console lag included)
  let baseline = readJson("baseline.json", null);
  if (!baseline) {
    const bEnd = addDays(BASELINE_DATE, -LAG);
    const b14 = sumRange(h, addDays(bEnd, -13), bEnd), b28 = sumRange(h, addDays(bEnd, -27), bEnd);
    baseline = { date: BASELINE_DATE, window14: [addDays(bEnd, -13), bEnd], per14: {}, per28: {}, leads14: b14.leads };
    for (const p of Object.keys(PRODUCTS)) { baseline.per14[p] = b14[p]; baseline.per28[p] = b28[p]; }
    writeJson("baseline.json", baseline);
  }

  const score = { window: [start, end], products: {}, leads: { week: week.leads, prev: prev.leads }, tools: { use: week.tool_use, downloads: week.tool_download, stopzkor_clicks: week.promo_click }, social_views: socialGain(h, start, end), notes: h.notes };
  for (const p of Object.keys(PRODUCTS)) {
    const w = week[p], q = prev[p], b = baseline.per14[p];
    score.products[p] = { clicks: w.clicks, clicks_prev: q.clicks, impressions: w.impressions, impressions_prev: q.impressions, impressions_change_pct: pct(w.impressions, q.impressions), position: w.position, baseline_weekly_impressions: b ? Math.round(b.impressions / 2) : null, baseline_weekly_clicks: b ? r1(b.clicks / 2) : null };
  }

  const actions = readJson("actions.json", []);
  const evaluated = await evaluateActions(actions);
  writeJson("actions.json", actions);
  const lessons = actions.filter((a) => a.check14 || a.check28).slice(-20).map((a) => {
    const c = a.check28 || a.check14;
    return `${a.type} ${a.product} ${a.page || ""} (${a.what}): ${c.verdict} — לפני ${JSON.stringify(c.before)}, אחרי ${JSON.stringify(c.after)}`;
  });
  const recent = actions.filter((a) => a.date >= addDays(today, -14));

  let cp = null;
  if (today >= CHECKPOINT_DATE && !fs.existsSync(path.join(DIR, `checkpoint-${CHECKPOINT_DATE}.json`))) {
    cp = checkpoint(h, baseline, actions);
    writeJson(`checkpoint-${CHECKPOINT_DATE}.json`, cp);
  }

  const opps = await withFacts(await opportunities());
  const oppPages = new Set(opps.map((o) => o.product + o.page));
  const past = actions.filter((a) => a.page && a.date >= addDays(today, -60) && oppPages.has(a.product + a.page));
  let p = null;
  try { p = await plan(score, opps, lessons, recent, past, existingTools()); } catch (e) { console.warn("plan failed:", e.message); }
  writeJson("plan.json", { date: today, score, opportunities: opps.slice(0, 12), plan: p, evaluated: evaluated.map(({ a, n }) => ({ id: a.id, days: n, verdict: a["check" + n].verdict, what: a.what })) });

  // WhatsApp text (no ⚠️ — owner rule)
  const L = [];
  const arrow = (a, b) => (a > b ? "↑" : a < b ? "↓" : "=");
  L.push(`📈 מנוע הצמיחה, ${today.split("-").reverse().join(".")}`);
  L.push(`שבוע ${start.slice(5).split("-").reverse().join(".")}–${end.slice(5).split("-").reverse().join(".")} מול השבוע שלפניו:`);
  for (const [k, n] of Object.entries(PRODUCTS)) {
    const s = score.products[k];
    L.push(`• ${n}: ${s.clicks} קליקים ${arrow(s.clicks, s.clicks_prev)} (היו ${s.clicks_prev}), ${s.impressions} הופעות ${arrow(s.impressions, s.impressions_prev)}`);
  }
  L.push(`• לידים באתר AL: ${week.leads} (היו ${prev.leads}) · כלים: ${week.tool_use} שימושים, ${week.tool_download} הורדות`);
  if (p) {
    L.push("", p.summary, "", "היום:");
    p.actions.forEach((a, i) => L.push(`${i + 1}. ${a.owner_task ? "👤 שלך: " : "🤖 שלי: "}${a.what}`));
  }
  if (evaluated.length) {
    L.push("", "בדיקת פעולות קודמות:");
    for (const { a, n } of evaluated) L.push(`• ${a.what} (${n} יום): ${{ better: "עזר", worse: "הזיק", flat: "בלי שינוי" }[a["check" + n].verdict]}`);
  }
  if (cp) {
    L.push("", `🔎 בדיקת השבועיים (${CHECKPOINT_DATE}) מול המצב לפני 4.12:`);
    for (const r of cp.products) L.push(`• ${PRODUCTS[r.product]}: ${r.before.clicks}→${r.now.clicks} קליקים, ${r.before.impressions}→${r.now.impressions} הופעות: ${{ better: "השתפר", worse: "הידרדר", flat: "יציב" }[r.verdict]}`);
    L.push(cp.rollback.length ? `לחזרה אחורה (${cp.rollback.length}): ${cp.rollback.map((x) => x.what).join(" | ")}` : "אין שינוי שהזיק, אין מה להחזיר.");
  }
  L.push("", "הפירוט בדשבורד, לשונית צמיחה.");
  fs.writeFileSync(path.join(ROOT, ".growth-message.txt"), L.join("\n"));
  console.log(L.join("\n"));
}

main().catch((e) => { console.error(e); process.exit(1); });
