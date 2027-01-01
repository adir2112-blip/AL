// Free tools SEO loop (owner 18.12.2026: "a separate engine for the tools").
// Twice a week: takes the tools track of data/growth/targets.json (searches Google answers with
// one of our /tools/*.html pages), picks the tool pages that are not on top yet and were not changed
// in the last 21 days, and asks Claude for content that answers those searches: new explanation
// sections in the article and new FAQ items (also in the FAQPage JSON-LD). The page itself (the tool)
// is never touched. Output: changed files + .tools-loop-summary; the workflow opens ONE PR for review.
// Ledger data/growth/tools-loop.json: proposals and their PRs; a merged PR is logged in actions.json
// (date = go-live) so the growth engine measures it at +14/+28 days and rolls back what got worse.
import fs from "node:fs";
import path from "node:path";
import Anthropic from "@anthropic-ai/sdk";
import { llmClient, llmAvailable } from "../lib/llm.mjs";
import { google } from "googleapis";
import { competitorBrief, briefText } from "./serp.mjs";

const ROOT = path.resolve(import.meta.dirname, "..", "..");
const DIR = path.join(ROOT, "data", "growth");
const LEDGER = path.join(DIR, "tools-loop.json");
const SUMMARY = path.join(ROOT, ".tools-loop-summary");
const REPO = process.env.GITHUB_REPOSITORY || "adir2112-blip/AL";
const MAX_PAGES = 3, MAX_OPEN_PRS = 2, COOLDOWN_DAYS = 21, MIN_ADDED_WORDS = 150, LAG = 3;
const fmt = (d) => new Date(d).toISOString().slice(0, 10);
const TODAY = fmt(Date.now());
const daysAgo = (n) => fmt(Date.now() - n * 864e5);
const readJson = (f, d) => { try { return JSON.parse(fs.readFileSync(f, "utf8")); } catch { return d; } };
const writeJson = (f, v) => fs.writeFileSync(f, JSON.stringify(v, null, 1) + "\n");
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const inline = (s) => esc(s).replace(/&lt;(\/?)strong&gt;/g, "<$1strong>").replace(/&lt;br\s*\/?&gt;/g, "<br>");
const words = (html) => (html.match(/<main[\s\S]*?<\/main>/)?.[0] || html).replace(/<script[\s\S]*?<\/script>/g, " ").replace(/<[^>]+>/g, " ").split(/\s+/).filter(Boolean).length;
const plain = (html) => (html.match(/<main[^>]*>([\s\S]*?)<\/main>/)?.[1] || html)
  .replace(/<script[\s\S]*?<\/script>/g, " ").replace(/<style[\s\S]*?<\/style>/g, " ")
  .replace(/<\/(h2|h3|p|li|summary|tr)>/g, "\n").replace(/<[^>]*>/g, " ").replace(/&quot;/g, '"').replace(/&amp;/g, "&")
  .replace(/[ \t]+/g, " ").replace(/\n\s+/g, "\n").trim();

async function gh(p, opts = {}) {
  if (!process.env.GH_TOKEN) return null;
  const r = await fetch(`https://api.github.com/repos/${REPO}${p}`, { ...opts, headers: { Authorization: `Bearer ${process.env.GH_TOKEN}`, Accept: "application/vnd.github+json", ...(opts.headers || {}) } });
  return r.ok ? r.json() : null;
}

let sc = null;
function gsc() {
  if (sc || !process.env.GOOGLE_SERVICE_ACCOUNT_KEY) return sc;
  const auth = new google.auth.GoogleAuth({ credentials: JSON.parse(process.env.GOOGLE_SERVICE_ACCOUNT_KEY), scopes: ["https://www.googleapis.com/auth/webmasters.readonly"] });
  return (sc = google.searchconsole({ version: "v1", auth }));
}
async function pageQueries(page) {
  const c = gsc(); if (!c) return [];
  try {
    const rows = (await c.searchanalytics.query({ siteUrl: "sc-domain:al-systems.co.il", requestBody: {
      startDate: daysAgo(28 + LAG), endDate: daysAgo(LAG), dimensions: ["query"], rowLimit: 30,
      dimensionFilterGroups: [{ filters: [{ dimension: "page", operator: "equals", expression: "https://al-systems.co.il" + page }] }] } })).data.rows || [];
    return rows.sort((a, b) => b.impressions - a.impressions).map((r) => ({ q: r.keys[0], impr: r.impressions, pos: Math.round(r.position * 10) / 10 }));
  } catch (e) { console.warn("gsc:", e.message); return []; }
}

// 1. sync: which proposals were merged (-> actions.json) or closed
async function sync(ledger) {
  const actions = readJson(path.join(DIR, "actions.json"), []);
  let changed = false;
  for (const x of ledger.proposals) {
    if (x.status !== "open" || !x.branch) continue;
    const prs = await gh(`/pulls?state=all&head=${REPO.split("/")[0]}:${encodeURIComponent(x.branch)}`);
    const pr = prs && prs[0]; if (!pr) continue;
    if (pr.merged_at) {
      x.status = "live"; x.live = pr.merged_at.slice(0, 10); x.pr = pr.number;
      for (const pg of x.pages) {
        const id = `${x.live}-al-tools_strengthen-${pg.page.replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "")}`;
        if (actions.some((a) => a.id === id)) continue;
        actions.push({ id, date: x.live, type: "strengthen_page", product: "al", track: "tools", page: pg.page, metric: "page",
          what: `חיזוק עמוד כלי לחיפושים ${pg.queries.map((q) => `״${q}״`).join(", ")}: ${pg.added.join(" · ")}`, pr: pr.number, by: "tools-loop", rollback: "להחזיר את ה-PR (revert)" });
        changed = true;
      }
    } else if (pr.state === "closed") { x.status = "closed"; x.closed = pr.closed_at.slice(0, 10); }
  }
  if (changed) writeJson(path.join(DIR, "actions.json"), actions);
}

// 2. choose tool pages: tools-track targets not on top, grouped by page, not changed lately
function choose(ledger) {
  const t = readJson(path.join(DIR, "targets.json"), { products: {} });
  const list = (t.products || {}).tools || [];
  const actions = readJson(path.join(DIR, "actions.json"), []);
  const recent = new Set([
    ...actions.filter((a) => a.page && a.date >= daysAgo(COOLDOWN_DAYS)).map((a) => a.page),
    ...ledger.proposals.filter((x) => x.status === "open" || (x.date >= daysAgo(COOLDOWN_DAYS) && x.status !== "closed")).flatMap((x) => x.pages.map((p) => p.page)),
  ]);
  const byPage = {};
  for (const x of list) {
    const pos = x.last?.pos;
    if (!/^\/tools\/[a-z0-9-]+\.html$/.test(x.page) || recent.has(x.page) || (pos != null && pos <= 3)) continue;
    if (!fs.existsSync(path.join(ROOT, x.page.slice(1)))) continue;
    const g = (byPage[x.page] ||= { page: x.page, targets: [], impr: 0, best: 999 });
    g.targets.push({ q: x.query, pos, impr: x.last?.impr || 0, level: x.level || 0 });
    g.impr += x.last?.impr || 0; g.best = Math.min(g.best, pos ?? 999);
  }
  // most demand first; a page close to page 1 (pos <= 20) gets a boost
  return Object.values(byPage).sort((a, b) => (b.impr * (b.best <= 20 ? 2 : 1)) - (a.impr * (a.best <= 20 ? 2 : 1))).slice(0, MAX_PAGES);
}

// 3. ask Claude for the additions
async function draft(page, html, targets, queries, otherTools) {
  // improvement 1: look at the pages that rank before writing (main target = most impressions)
  const main = [...targets].sort((a, b) => b.impr - a.impr)[0];
  let brief = null; try { brief = await competitorBrief(main.q, "https://al-systems.co.il" + page, plain(html)); } catch (e) { console.warn("brief:", e.message); }
  const anthropic = llmClient(Anthropic);
  const title = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/)?.[1]?.replace(/<[^>]+>/g, "").trim() || page;
  const prompt = `אתה מחזק עמוד של כלי חינמי באתר A.L Systems (al-systems.co.il). הכלי עצמו עובד; אתה מוסיף רק טקסט הסבר ושאלות נפוצות, כדי שהעמוד יעלה בגוגל בחיפושים שבהם הוא כבר מופיע.

## העמוד: ${title} (${page})
${plain(html).slice(0, 12000)}

## היעדים (חיפושים שהמנוע עוקב אחריהם, מיקום ממוצע ב-7 ימים)
${targets.map((t) => `- "${t.q}" · מקום ${t.pos ?? "לא ידוע"} · ${t.impr} הופעות`).join("\n")}

## כל החיפושים שבהם גוגל מציג את העמוד (28 ימים)
${queries.slice(0, 25).map((q) => `- "${q.q}" · ${q.impr} הופעות · מקום ${q.pos}`).join("\n") || "(אין נתונים)"}

${briefText(brief)}

## מה לכתוב
- 1 עד 3 סעיפים חדשים (כותרת H2 ופסקה של 70-140 מילים כל אחד) שעונים ישירות על חיפוש מהרשימה שהעמוד עוד לא עונה עליו היטב. כותרת הסעיף כוללת את ניסוח החיפוש או ניסוח קרוב. דוגמת חישוב או צעדים מעשיים עדיפים על הסבר כללי.
- 2 עד 4 שאלות נפוצות חדשות (תשובה של 1-3 משפטים), כל אחת סביב חיפוש מהרשימה.
- אסור לחזור על מה שכבר כתוב בעמוד, אסור לשנות או לנסח מחדש תוכן קיים.
- רק עובדות שאתה בטוח בהן. מע״מ בישראל 18% מ-1.1.2025. בדיני עבודה כתוב רק כללים ידועים, בלי מספרים שאינך בטוח בהם. כל חישוב בדוגמה חייב להיות נכון.
- בלי נתונים, לקוחות, ציטוטים או מחירים מומצאים. בלי שיווק של A.L Systems בטקסט.
- אל תגלוש לנושא של כלי אחר באתר: ${otherTools.join(", ")}.
- עברית טבעית וישירה. מותר להדגיש מילה עם <strong>...</strong>, בלי HTML אחר. בתוך טקסט בעברית כתוב גרשיים כ-״ (מע״מ), לא כ-".
- אם אין תוספת שבאמת עוזרת לגולש: decision "none".

החזר JSON בלבד, בלי טקסט לפניו או אחריו:
{"decision":"add"|"none","reason":"משפט אחד: מה הוספת ולמה","sections":[{"heading":"...","paragraph":"..."}],"faq":[{"question":"...","answer":"..."}]}`;
  const msg = await anthropic.messages.create({ model: "claude-opus-5-5", max_tokens: 5000, messages: [{ role: "user", content: prompt }] });
  const text = msg.content.filter((b) => b.type === "text").map((b) => b.text).join("");
  const json = text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1);
  return JSON.parse(json);
}

// 4. put the additions into the page: sections at the end of the article, FAQ items + JSON-LD
function apply(html, out) {
  const nl = html.includes("\r\n") ? "\r\n" : "\n";
  const sections = (out.sections || []).filter((s) => s.heading && s.paragraph).slice(0, 3);
  const faq = (out.faq || []).filter((f) => f.question && f.answer).slice(0, 4);
  const art = html.indexOf('<div class="article-body');
  if (sections.length && art !== -1) {
    const disc = html.indexOf('<p class="tl-disclaimer"', art);
    const close = html.indexOf(`${nl}      </div>${nl}    </div>${nl}  </section>`, art);
    let at = disc !== -1 && (close === -1 || disc < close) ? html.lastIndexOf(nl, disc) + nl.length : close !== -1 ? close + nl.length : -1;
    if (at !== -1) {
      const block = sections.map((s) => `${nl}        <h2>${esc(s.heading)}</h2>${nl}        <p>${inline(s.paragraph)}</p>${nl}`).join("");
      html = html.slice(0, at) + block.replace(/^(\r?\n)/, "") + nl + html.slice(at);
    }
  }
  const list = html.indexOf('<div class="faq-list');
  if (faq.length && list !== -1) {
    const end = html.indexOf("</section>", list);
    const last = html.lastIndexOf("</details>", end);
    if (last > list) {
      const items = faq.map((f) => `${nl}        <details class="faq-item">${nl}          <summary>${esc(f.question)}${nl}            <span class="faq-icon"><svg viewBox="0 0 24 24" fill="none" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14M5 12h14"/></svg></span>${nl}          </summary>${nl}          <p class="faq-answer">${inline(f.answer)}</p>${nl}        </details>`).join("");
      html = html.slice(0, last + 10) + items + html.slice(last + 10);
      const me = html.indexOf('"mainEntity": [');
      if (me !== -1) {
        const at = me + '"mainEntity": ['.length;
        const ld = faq.map((f) => `${nl}    {${nl}      "@type": "Question",${nl}      "name": ${JSON.stringify(f.question)},${nl}      "acceptedAnswer": { "@type": "Answer", "text": ${JSON.stringify(f.answer.replace(/<[^>]+>/g, ""))} }${nl}    },`).join("");
        html = html.slice(0, at) + ld + html.slice(at);
      }
    }
  }
  return { html, sections, faq };
}

function touchSitemap(rel) {
  const f = path.join(ROOT, "sitemap.xml");
  let xml = fs.readFileSync(f, "utf8");
  const loc = xml.indexOf(`<loc>https://al-systems.co.il/${rel}</loc>`); if (loc === -1) return false;
  const end = xml.indexOf("</url>", loc);
  xml = xml.slice(0, loc) + xml.slice(loc, end).replace(/<lastmod>[^<]*<\/lastmod>/, `<lastmod>${TODAY}</lastmod>`) + xml.slice(end);
  fs.writeFileSync(f, xml); return true;
}

async function main() {
  const ledger = readJson(LEDGER, { proposals: [] });
  await sync(ledger);
  const summary = { act: false };
  const open = ledger.proposals.filter((x) => x.status === "open").length;
  if (open >= MAX_OPEN_PRS) { console.log(`${open} tools PRs wait for review: not adding more`); summary.reason = "waiting"; }
  else {
    const picked = choose(ledger);
    console.log("picked:", picked.map((p) => p.page).join(", ") || "none");
    const otherTools = fs.readdirSync(path.join(ROOT, "tools")).filter((f) => f.endsWith(".html") && !["index.html", "card.html"].includes(f));
    const done = [], files = ["sitemap.xml"];
    for (const p of picked) {
      const file = path.join(ROOT, p.page.slice(1));
      const html = fs.readFileSync(file, "utf8");
      let out; try { out = await draft(p.page, html, p.targets, await pageQueries(p.page), otherTools.filter((f) => "/tools/" + f !== p.page)); } catch (e) { console.warn(p.page, "draft failed:", e.message); continue; }
      if (out.decision !== "add") { console.log(p.page, "declined:", out.reason); continue; }
      const r = apply(html, out);
      const added = words(r.html) - words(html);
      if (added < MIN_ADDED_WORDS) { console.log(p.page, `only ${added} words`); continue; }
      fs.writeFileSync(file, r.html);
      touchSitemap(p.page.slice(1));
      files.push(p.page.slice(1));
      done.push({ page: p.page, queries: p.targets.map((t) => t.q), positions: p.targets.map((t) => t.pos), added: [...r.sections.map((s) => s.heading), ...r.faq.map((f) => "שאלה: " + f.question)], words: added, reason: out.reason });
    }
    if (done.length) {
      const branch = `tools-loop/${TODAY}`;
      ledger.proposals.push({ date: TODAY, branch, status: "open", pages: done });
      Object.assign(summary, { act: true, branch, files, pages: done });
    }
  }
  writeJson(LEDGER, ledger);
  fs.writeFileSync(SUMMARY, JSON.stringify(summary));
  // PR text for the workflow
  if (summary.act) fs.writeFileSync(path.join(ROOT, ".tools-loop-body"), [
    "מנוע הכלים: חיזוק עמודי כלים לחיפושים שבהם הם כבר מופיעים בגוגל.", "",
    ...summary.pages.flatMap((d) => [`**${d.page}** (+${d.words} מילים)`, `יעדים: ${d.queries.map((q, i) => `״${q}״ (מקום ${d.positions[i] ?? "?"})`).join(", ")}`, `נוסף: ${d.added.join(" · ")}`, d.reason, ""]),
    "הכלי עצמו לא השתנה, רק טקסט ושאלות נפוצות. אחרי המיזוג השינוי נרשם ביומן הצמיחה ונמדד אחרי 14 ו-28 יום; מה שהזיק חוזר אחורה.",
  ].join("\n"));
}

if (process.argv[1] && import.meta.filename === path.resolve(process.argv[1])) await main();
export { apply, choose };
