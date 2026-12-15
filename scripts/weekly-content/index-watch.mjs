// Daily index watch: asks Google (URL Inspection API) whether every page in
// sitemap.xml is in the index, and flags pages that Google dropped.
//
// Why: blog/customer-sentiment-analysis-calls.html fell out of the index on
// ~11.11.2026 ("Crawled - currently not indexed") and nobody noticed for a
// month, because the daily snapshot only looks at positions.
//
// What it does each run:
//   1. Inspects every sitemap URL (47 pages; the API allows 2,000/day).
//   2. Flags a page when Google says it is not indexed, or when it got 0
//      impressions in the last 14 settled days after having some before.
//   3. On a NEW problem: pings IndexNow and re-submits the sitemap to Google
//      (both allowed; the "Request indexing" button has no allowed API, so
//      that click is done by hand from the WhatsApp alert).
//   4. A page still not indexed after 7 days is marked `escalate`, and the
//      weekly seo-loop strengthens it (that is a content problem, not a bug).
//
// Writes data/index-watch.json (public, no secrets) and .index-watch-summary
// (read by the workflow to build the WhatsApp message).

import { google } from "googleapis";
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..", "..");
const SITE_URL = "sc-domain:al-systems.co.il";
const HOST = "https://al-systems.co.il";
const OUT = path.join(ROOT, "data", "index-watch.json");
const SUMMARY = path.join(ROOT, ".index-watch-summary");
const INDEXNOW_KEY = "0e63b840779b2ecc339919e1310a3cb4";
const GRACE_DAYS = 14;   // a brand-new page gets two weeks before we call it a problem
const ESCALATE_DAYS = 7; // still not indexed after a week of re-submits: strengthen the content
const DAY = 86400000;

const today = new Date().toISOString().slice(0, 10);
const daysAgo = (n) => new Date(Date.now() - n * DAY).toISOString().slice(0, 10);
const daysBetween = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / DAY);
const rel = (u) => (u.replace(HOST, "").replace(/^\//, "") || "/");

function readJson(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, "utf8")); } catch { return fallback; }
}

function sitemapUrls() {
  const xml = fs.readFileSync(path.join(ROOT, "sitemap.xml"), "utf8");
  return [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].trim());
}

// Hebrew label for Google's coverage state, for the dashboard and WhatsApp.
function heCoverage(state) {
  const map = {
    "Submitted and indexed": "באינדקס",
    "Indexed, not submitted in sitemap": "באינדקס",
    "Crawled - currently not indexed": "נסרק - לא נכלל באינדקס",
    "Discovered - currently not indexed": "התגלה - עוד לא נסרק",
    "URL is unknown to Google": "גוגל לא מכיר את הדף",
    "Duplicate, Google chose different canonical than user": "גוגל בחר דף אחר כמקור",
    "Duplicate without user-selected canonical": "כפילות",
    "Excluded by ‘noindex’ tag": "חסום ב-noindex",
    "Page with redirect": "הפניה",
    "Not found (404)": "לא נמצא (404)",
    "Soft 404": "404 רך",
    "Blocked by robots.txt": "חסום ב-robots.txt",
  };
  return map[state] || state || "לא ידוע";
}

async function main() {
  const prev = readJson(OUT, { pages: [] });
  const prevBy = new Map((prev.pages || []).map((p) => [p.page, p]));
  const firstRun = !prev.date;
  const urls = sitemapUrls();

  const keyJson = process.env.GOOGLE_SERVICE_ACCOUNT_KEY;
  if (!keyJson) {
    console.warn("No GOOGLE_SERVICE_ACCOUNT_KEY - skipping index watch.");
    fs.writeFileSync(SUMMARY, JSON.stringify({ alert: false, reason: "missing credentials" }) + "\n");
    return;
  }
  const auth = new google.auth.GoogleAuth({
    credentials: JSON.parse(keyJson),
    scopes: ["https://www.googleapis.com/auth/webmasters"],
  });
  const sc = google.searchconsole({ version: "v1", auth });

  // Impressions per page: last 14 settled days vs the 28 before them, plus the
  // page's top query over 90 days (handed to seo-loop if we escalate).
  const pageRows = async (start, end, dims) => {
    const res = await sc.searchanalytics.query({ siteUrl: SITE_URL, requestBody: { startDate: start, endDate: end, dimensions: dims, rowLimit: 5000 } });
    return res.data.rows || [];
  };
  const recent = new Map(), before = new Map(), topQuery = new Map();
  try {
    for (const r of await pageRows(daysAgo(16), daysAgo(3), ["page"])) recent.set(r.keys[0], r.impressions);
    for (const r of await pageRows(daysAgo(44), daysAgo(17), ["page"])) before.set(r.keys[0], r.impressions);
    for (const r of (await pageRows(daysAgo(93), daysAgo(3), ["page", "query"])).sort((a, b) => b.impressions - a.impressions)) {
      if (!topQuery.has(r.keys[0])) topQuery.set(r.keys[0], { query: r.keys[1], position: Math.round(r.position * 10) / 10 });
    }
  } catch (e) {
    console.warn("Search analytics failed (impression check skipped):", e.message);
  }

  const pages = [];
  for (const url of urls) {
    const old = prevBy.get(url);
    const entry = {
      page: url,
      firstSeen: old?.firstSeen || (firstRun ? "2000-01-01" : today),
      checked: today,
    };
    try {
      const res = await sc.urlInspection.index.inspect({ requestBody: { inspectionUrl: url, siteUrl: SITE_URL, languageCode: "en-US" } });
      const r = res.data.inspectionResult?.indexStatusResult || {};
      entry.verdict = r.verdict || null;          // PASS = indexed
      entry.coverage = r.coverageState || null;
      entry.coverageHe = heCoverage(r.coverageState);
      entry.lastCrawl = r.lastCrawlTime ? r.lastCrawlTime.slice(0, 10) : null;
    } catch (e) {
      // One failed inspection must not wipe yesterday's state for the page.
      console.warn(`Inspect failed for ${url}: ${e.message}`);
      if (old) pages.push({ ...old, checked: old.checked, error: e.message.slice(0, 120) });
      continue;
    }
    entry.impr14 = recent.get(url) || 0;
    entry.imprBefore = before.get(url) || 0;
    const tq = topQuery.get(url);
    if (tq) entry.topQuery = tq;

    const young = daysBetween(entry.firstSeen, today) < GRACE_DAYS;
    let problem = null;
    if (entry.verdict !== "PASS" && !young) problem = "not_indexed";
    else if (entry.verdict === "PASS" && entry.impr14 === 0 && entry.imprBefore >= 5) problem = "no_impressions";
    entry.problem = problem;
    if (problem) {
      entry.since = old?.problem ? old.since : today;
      entry.days = daysBetween(entry.since, today);
      entry.resubmitted = old?.problem ? old.resubmitted : null;
      entry.escalate = problem === "not_indexed" && entry.days >= ESCALATE_DAYS;
    }
    pages.push(entry);
  }

  const problems = pages.filter((p) => p.problem);
  const fresh = problems.filter((p) => !prevBy.get(p.page)?.problem);
  const fixed = pages.filter((p) => !p.problem && prevBy.get(p.page)?.problem);
  const newlyEscalated = problems.filter((p) => p.escalate && !prevBy.get(p.page)?.escalate);

  // Automatic first aid for new problems: IndexNow + sitemap re-submit.
  if (fresh.length) {
    try {
      const res = await fetch("https://api.indexnow.org/indexnow", {
        method: "POST",
        headers: { "Content-Type": "application/json; charset=utf-8" },
        body: JSON.stringify({ host: "al-systems.co.il", key: INDEXNOW_KEY, keyLocation: `${HOST}/${INDEXNOW_KEY}.txt`, urlList: fresh.map((p) => p.page) }),
      });
      console.log("IndexNow:", res.status);
    } catch (e) { console.warn("IndexNow failed:", e.message); }
    let sitemapOk = false;
    try {
      await sc.sitemaps.submit({ siteUrl: SITE_URL, feedpath: `${HOST}/sitemap.xml` });
      sitemapOk = true;
      console.log("Sitemap re-submitted to Google");
    } catch (e) { console.warn("Sitemap submit failed (service account may need Full permission):", e.message); }
    for (const p of fresh) p.resubmitted = { date: today, sitemap: sitemapOk, indexnow: true };
  }

  fs.writeFileSync(OUT, JSON.stringify({ date: today, checked: pages.length, indexed: pages.filter((p) => p.verdict === "PASS").length, pages }, null, 1) + "\n");

  const line = (p) => `• ${rel(p.page)} - ${p.problem === "no_impressions" ? "באינדקס אבל 0 הופעות ב-14 יום" : p.coverageHe}${p.lastCrawl ? ` (נסרק ${p.lastCrawl})` : ""}`;
  const parts = [];
  if (fresh.length) parts.push(`דפים שיצאו מגוגל (${fresh.length}). שלחתי sitemap ו-IndexNow, צריך גם "בקשה לאינדקס" ב-Search Console:\n${fresh.map(line).join("\n")}`);
  if (newlyEscalated.length) parts.push(`עדיין לא באינדקס אחרי ${ESCALATE_DAYS} ימים - הבוט השבועי יחזק את התוכן:\n${newlyEscalated.map(line).join("\n")}`);
  if (fixed.length) parts.push(`חזרו לגוגל:\n${fixed.map((p) => `• ${rel(p.page)}`).join("\n")}`);
  const summary = { alert: parts.length > 0, message: parts.join("\n\n"), problems: problems.length, indexed: pages.filter((p) => p.verdict === "PASS").length, checked: pages.length };
  fs.writeFileSync(SUMMARY, JSON.stringify(summary) + "\n");
  console.log(`Index watch: ${summary.indexed}/${summary.checked} indexed, ${problems.length} problems, ${fresh.length} new, ${fixed.length} fixed`);
  for (const p of problems) console.log("  ", line(p), p.escalate ? "[escalate]" : "");
}

main().catch((e) => { console.error(e); process.exit(1); });
