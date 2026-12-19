// Growth engine, step 1: collect the daily scoreboard for all products into data/growth/history.json.
//   Search Console: AL, Callio, StopZkor, ParkingCar (clicks, impressions, position per day; data lags ~3 days)
//   AL database:    leads, free-tool usage, social views (needs GROWTH_KEY; skipped without it)
// Runs daily from .github/workflows/growth-daily.yml. Re-fetches the last 10 days each run, so late
// Search Console data fills in; the first run backfills 90 days for the baseline.
import { google } from "googleapis";
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const ROOT = path.resolve(import.meta.dirname, "..", "..");
const FILE = path.join(ROOT, "data", "growth", "history.json");
const SB = "https://iwixjlfbifsbxtyppvqb.supabase.co";
const SB_KEY = "sb_publishable_iY-jr6JMmtFmyrS8QVQ5lA_qOKK9UrF";
export const SITES = {
  al: "sc-domain:al-systems.co.il",
  callio: "https://callio-ai.com/",
  stopzkor: "https://stopzkor.co.il/",
  parkingcar: "https://parkingcar-9mp.pages.dev/",
};

const fmt = (d) => d.toISOString().slice(0, 10);
const daysAgo = (n) => { const d = new Date(); d.setUTCDate(d.getUTCDate() - n); return fmt(d); };

export function loadHistory() {
  try { return JSON.parse(fs.readFileSync(FILE, "utf8")); } catch { return { days: {}, notes: {} }; }
}

async function gscDaily(sc, site, from, to) {
  const res = await sc.searchanalytics.query({ siteUrl: site, requestBody: { startDate: from, endDate: to, dimensions: ["date"], rowLimit: 500 } });
  const out = {};
  for (const r of res.data.rows || []) out[r.keys[0]] = { clicks: r.clicks, impressions: r.impressions, position: Math.round(r.position * 10) / 10 };
  return out;
}

async function dbMetrics(from) {
  const key = process.env.GROWTH_KEY;
  if (!key) return null;
  const r = await fetch(SB + "/rest/v1/rpc/growth_db_metrics", {
    method: "POST",
    headers: { "Content-Type": "application/json", apikey: SB_KEY, Authorization: "Bearer " + SB_KEY },
    body: JSON.stringify({ p_key: key, p_from: from }),
  });
  if (!r.ok) throw new Error("growth_db_metrics " + r.status + " " + (await r.text()).slice(0, 200));
  return r.json();
}

async function main() {
  const h = loadHistory();
  const first = Object.keys(h.days).length === 0;
  const from = daysAgo(first ? 92 : 10), to = daysAgo(1);
  const day = (d) => (h.days[d] ||= {});

  const keyJson = process.env.GOOGLE_SERVICE_ACCOUNT_KEY;
  if (keyJson) {
    const auth = new google.auth.GoogleAuth({ credentials: JSON.parse(keyJson), scopes: ["https://www.googleapis.com/auth/webmasters.readonly"] });
    const sc = google.searchconsole({ version: "v1", auth });
    for (const [name, site] of Object.entries(SITES)) {
      try {
        const rows = await gscDaily(sc, site, from, to);
        for (const [d, v] of Object.entries(rows)) day(d)[name] = v;
        h.notes[name] = "ok";
        console.log(`${name}: ${Object.keys(rows).length} days`);
      } catch (e) {
        h.notes[name] = "no access: " + (e.message || e).slice(0, 120);
        console.warn(`${name}: ${h.notes[name]}`);
      }
    }
    // the free tools (al-systems.co.il/tools/...) on their own, for the "where are we in Google" table (19.12.2026);
    // first run backfills 92 days
    try {
      const back = Object.values(h.days).some((v) => v.al_tools) ? from : daysAgo(92);
      const res = await sc.searchanalytics.query({ siteUrl: SITES.al, requestBody: { startDate: back, endDate: to, dimensions: ["date"], rowLimit: 500,
        dimensionFilterGroups: [{ filters: [{ dimension: "page", operator: "contains", expression: "/tools/" }] }] } });
      for (const r of res.data.rows || []) day(r.keys[0]).al_tools = { clicks: r.clicks, impressions: r.impressions, position: Math.round(r.position * 10) / 10 };
      console.log(`al_tools: ${(res.data.rows || []).length} days`);
    } catch (e) { console.warn("al_tools:", (e.message || e).slice(0, 120)); }
    // and every tool page on its own (one row per tool in that table)
    try {
      const back = Object.values(h.days).some((v) => v.al_tool_pages) ? from : daysAgo(92);
      const res = await sc.searchanalytics.query({ siteUrl: SITES.al, requestBody: { startDate: back, endDate: to, dimensions: ["date", "page"], rowLimit: 25000,
        dimensionFilterGroups: [{ filters: [{ dimension: "page", operator: "contains", expression: "/tools/" }] }] } });
      const seen = new Set();
      for (const r of res.data.rows || []) {
        const [d, url] = r.keys, pg = new URL(url).pathname.replace(/index\.html$/, "");
        const day0 = day(d); if (!seen.has(d)) { day0.al_tool_pages = {}; seen.add(d); }
        const cur = day0.al_tool_pages[pg];
        if (cur) { const imp = cur.impressions + r.impressions; cur.position = imp ? Math.round(((cur.position * cur.impressions) + r.position * r.impressions) / imp * 10) / 10 : cur.position; cur.impressions = imp; cur.clicks += r.clicks; }
        else day0.al_tool_pages[pg] = { clicks: r.clicks, impressions: r.impressions, position: Math.round(r.position * 10) / 10 };
      }
      console.log(`al_tool_pages: ${(res.data.rows || []).length} rows`);
    } catch (e) { console.warn("al_tool_pages:", (e.message || e).slice(0, 120)); }
  } else console.warn("No GOOGLE_SERVICE_ACCOUNT_KEY: skipping Search Console");

  try {
    const m = await dbMetrics(from);
    if (m) {
      for (const [d, n] of Object.entries(m.leads || {})) day(d).leads = n;
      for (const [d, a] of Object.entries(m.tools || {})) day(d).tools = a;
      // social: total views today; the daily gain is today's total minus yesterday's
      day(fmt(new Date())).social_total = m.social_views_total || {};
      h.notes.db = "ok";
    } else h.notes.db = "GROWTH_KEY not set";
  } catch (e) {
    h.notes.db = "error: " + (e.message || e).slice(0, 120);
    console.warn(h.notes.db);
  }

  // keep days sorted, ~400 days max
  const keys = Object.keys(h.days).sort().slice(-400);
  h.days = Object.fromEntries(keys.map((k) => [k, h.days[k]]));
  h.updated = new Date().toISOString();
  fs.mkdirSync(path.dirname(FILE), { recursive: true });
  fs.writeFileSync(FILE, JSON.stringify(h, null, 1) + "\n");
  console.log("history days:", keys.length, "notes:", JSON.stringify(h.notes));
}

if (import.meta.url === pathToFileURL(process.argv[1] || "").href) main().catch((e) => { console.error(e); process.exit(1); });
