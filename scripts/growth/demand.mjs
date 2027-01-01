// Demand finder (owner 18.12.2026, improvement 4): searches people make that we do NOT appear for.
// Today targets come only from Search Console, i.e. searches we already show up for. This step looks
// outward: Google autocomplete expansions of each product's seed topics (what people type most, in
// the order Google suggests them), minus every search we already get impressions for. The result,
// data/growth/demand.json, lists per product the biggest searches we are missing; the brain reads it
// and may turn one into a new page / new tool. Autocomplete gives ORDER, not volume: score = how high
// and how often a search is suggested. Real monthly volumes need an active Google Ads account or a paid
// keyword API (not connected; owner decision).
import fs from "node:fs";
import path from "node:path";
import { google } from "googleapis";
import Anthropic from "@anthropic-ai/sdk";
import { llmClient, llmAvailable } from "../lib/llm.mjs";
import { SITES } from "./snapshot.mjs";

const DIR = path.resolve(import.meta.dirname, "..", "..", "data", "growth");
const SEEDS = {
  al: ["מערכת crm", "ניהול מסמכים", "סוכן ai לעסק", "אוטומציה לעסק", "דשבורד לעסק", "בוט וואטסאפ לעסק", "מערכת לניהול עסק"],
  tools: ["מחשבון", "המרת pdf", "המרת תמונה", "הקטנת", "מחולל", "חתימה על", "דחיסת", "יצירת"],
  callio: ["תמלול הקלטות", "תמלול שיחות", "ניתוח שיחות", "הקלטה לטקסט", "תמלול אודיו"],
  stopzkor: ["הקלטת שיחות", "מקליט שיחות", "סיכום שיחות", "אפליקציה להקלטת"],
  parkingcar: ["השכרת חניה", "חניה פרטית", "חניה לפי שעה", "להשכיר חניה"],
};
const SITE_OF = { tools: "al" };
const ABOUT = {
  al: "A.L Systems: בונה לעסקים קטנים מערכות CRM, ניהול מסמכים, סוכני AI, אוטומציות, בוטים ודשבורדים",
  tools: "כלים חינמיים לעסקים באתר A.L Systems (PDF, מע״מ, שעות עבודה, הצעת מחיר, ברקוד, כרטיס ביקור). כלי חדש מתאים אם בעל עסק או עובד משרד צריך אותו בעבודה",
  callio: "Callio: תמלול וניתוח שיחות והקלטות בעברית לעסקים",
  stopzkor: "StopZkor: אפליקציית אנדרואיד שמקליטה שיחות, מתמללת, מסכמת ומזכירה התחייבויות (אייפון בפיתוח)",
  parkingcar: "ParkingCar: השכרת חניות פרטיות לפי שעה בין שכנים (אשקלון, לפני השקה)",
};
// keep only searches a customer of this product makes (autocomplete brings noise like "מחולל ממים")
async function relevant(p, rows) {
  if (!llmAvailable() || !rows.length) return rows;
  const client = llmClient(Anthropic);
  const prompt = `המוצר: ${ABOUT[p]}
לפניך חיפושים בגוגל שאנחנו לא מופיעים בהם. סמן רק את אלה שלקוח פוטנציאלי של המוצר מחפש, ושעמוד אצלנו יכול לענות עליהם בכנות (לא מוצר שאין לנו, לא נושא אחר).
לכל חיפוש מתאים כתוב רעיון קצר: איזה עמוד או כלי חדש, או איזה עמוד קיים לחזק.
${rows.map((r, i) => `${i}. ${r.q}`).join("\n")}
החזר JSON בלבד: {"keep":[{"i":מספר,"idea":"..."}]}`;
  try {
    const msg = await client.messages.create({ model: "claude-opus-5-5", max_tokens: 4000, messages: [{ role: "user", content: prompt }] });
    const t = msg.content.filter((b) => b.type === "text").map((b) => b.text).join("");
    const j = JSON.parse(t.slice(t.indexOf("{"), t.lastIndexOf("}") + 1));
    return (j.keep || []).filter((k) => rows[k.i]).map((k) => ({ ...rows[k.i], idea: k.idea }));
  } catch (e) { console.warn("relevance", p, e.message); return rows; }
}
const LETTERS = "אבגהכלמעשת".split(""); // most common first letters of a next word; keeps a run ~310 requests
const MAX_REQ = 450;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const norm = (s) => s.toLowerCase().replace(/["״'׳]/g, "").replace(/\s+/g, " ").trim();
const fmt = (d) => d.toISOString().slice(0, 10);
const daysAgo = (n) => { const d = new Date(); d.setUTCDate(d.getUTCDate() - n); return fmt(d); };

let req = 0;
async function suggest(q) {
  if (req >= MAX_REQ) return [];
  req++;
  try {
    const r = await fetch("https://suggestqueries.google.com/complete/search?client=firefox&hl=he&gl=il&q=" + encodeURIComponent(q), { signal: AbortSignal.timeout(10000) });
    if (!r.ok) return [];
    const j = JSON.parse(new TextDecoder("utf-8").decode(await r.arrayBuffer()));
    return (j[1] || []).map(String);
  } catch { return []; } finally { await sleep(250); }
}

async function ourQueries(site) {
  if (!process.env.GOOGLE_SERVICE_ACCOUNT_KEY) return null;
  const auth = new google.auth.GoogleAuth({ credentials: JSON.parse(process.env.GOOGLE_SERVICE_ACCOUNT_KEY), scopes: ["https://www.googleapis.com/auth/webmasters.readonly"] });
  const sc = google.searchconsole({ version: "v1", auth });
  try {
    const rows = (await sc.searchanalytics.query({ siteUrl: site, requestBody: { startDate: daysAgo(93), endDate: daysAgo(3), dimensions: ["query"], rowLimit: 5000 } })).data.rows || [];
    return new Map(rows.map((r) => [norm(r.keys[0]), { impr: r.impressions, pos: Math.round(r.position * 10) / 10 }]));
  } catch (e) { console.warn("gsc", site, e.message); return null; }
}

export async function runDemand() {
  const out = { date: fmt(new Date()), note: "סדר לפי ההשלמה האוטומטית של גוגל (לא נפח חיפוש). ציון גבוה = מוצע גבוה ובהרבה וריאציות.", products: {} };
  const gscCache = {};
  for (const [p, seeds] of Object.entries(SEEDS)) {
    const score = {};
    const add = (list, weight) => list.forEach((s, i) => { const k = norm(s); (score[k] ||= { q: s, score: 0, seeds: new Set() }).score += weight * (10 - i); });
    for (const seed of seeds) {
      add(await suggest(seed), 3);
      for (const L of LETTERS) add(await suggest(seed + " " + L), 1);
    }
    const siteKey = SITE_OF[p] || p;
    gscCache[siteKey] ||= await ourQueries(SITES[siteKey]);
    const ours = gscCache[siteKey];
    const rows = Object.values(score).map((x) => ({ q: x.q, score: x.score, ours: ours ? ours.get(norm(x.q)) || null : null }));
    out.products[p] = {
      missing: (await relevant(p, rows.filter((r) => !r.ours).sort((a, b) => b.score - a.score).slice(0, 50))).slice(0, 20),
      weak: rows.filter((r) => r.ours && r.ours.pos > 20).sort((a, b) => b.score - a.score).slice(0, 15),
    };
    console.log(p, "suggestions:", rows.length, "missing top:", out.products[p].missing.slice(0, 5).map((r) => r.q).join(" | "));
  }
  out.requests = req;
  fs.writeFileSync(path.join(DIR, "demand.json"), JSON.stringify(out, null, 1) + "\n");
  return out;
}

if (process.argv[1] && import.meta.filename === path.resolve(process.argv[1])) await runDemand();
