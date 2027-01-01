// Link opportunities (owner 18.12.2026, improvement 5): links from other sites are what moves a page
// from page 3 to page 1, and so far this was fully manual. Every day (owner 18.12: "ברמה היומית"), for
// the main target searches of every product, Claude searches the web for Israeli pages where a link to OUR page truly fits: lists of
// recommended tools/apps, roundups that list competitors, resource pages, directories, guides that
// answer the search without a tool. For each it drafts a short, honest Hebrew outreach message.
// Sending: owner 18.12 approved a daily routine without per-message approval: the scheduled Claude
// session "link-send" (C:\ClaudeHub\ops) sends at most 3 a day from al.systems.service@gmail.com
// (owner rule), one message per site, ever (data/growth/links.json), and logs it in the routine table.
// The same run checks earlier "sent" opportunities: if the page now links to us -> "linked".
import fs from "node:fs";
import path from "node:path";
import Anthropic from "@anthropic-ai/sdk";
import { llmClient, llmAvailable } from "../lib/llm.mjs";

const DIR = path.resolve(import.meta.dirname, "..", "..", "data", "growth");
const FILE = path.join(DIR, "links.json");
const SITE = { al: "https://al-systems.co.il", tools: "https://al-systems.co.il", callio: "https://callio-ai.com", stopzkor: "https://stopzkor.co.il", parkingcar: "https://parkingcar-9mp.pages.dev" };
const OUR_DOMAINS = ["al-systems.co.il", "callio-ai.com", "stopzkor.co.il", "parkingcar"];
const PER_RUN = Number(process.env.LINKS_PER_RUN || 3); // target searches per daily run, round-robin across products
const today = () => new Date().toISOString().slice(0, 10);
const readJson = (f, d) => { try { return JSON.parse(fs.readFileSync(f, "utf8")); } catch { return d; } };
const domainOf = (u) => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return ""; } };

async function find(client, product, target, knownDomains) {
  const url = SITE[product] + target.page;
  const prompt = `אנחנו רוצים קישורים אמיתיים מאתרים ישראליים לעמוד שלנו: ${url}
העמוד עונה על החיפוש "${target.query}" (מקום ${target.last?.pos ?? "?"} בגוגל).

חפש ברשת (בעברית) עמודים שבהם קישור לעמוד שלנו באמת מתאים ומועיל לקוראים שלהם:
- רשימות של כלים / אפליקציות / שירותים מומלצים בנושא (במיוחד כאלה שכבר מונות מתחרים)
- עמודי משאבים, מדריכים ובלוגים שעונים על החיפוש בלי כלי, אינדקסים ומדריכי עסקים
- עמודי "קישורים שימושיים" / "כלים לסטודנטים" / "מידע לעסקים" של מוסדות: מכללות, בתי ספר, ספריות, עמותות,
  רשויות מקומיות, מרכזי מעוף ומרכזי עסקים, לשכות ואיגודים, משרדי רואי חשבון ויועצי שכר (למחשבונים ולכלים)
- לא: רשתות חברתיות, פורומים עם חשבון חובה, אתרי מתחרים ישירים, אתרי ספאם או "פרסם מאמר בתשלום"
דלג על הדומיינים האלה (כבר פנינו או אצלנו): ${[...knownDomains, ...OUR_DOMAINS].join(", ") || "אין"}

לכל הזדמנות (עד 4, רק טובות באמת): קרא את העמוד, ומצא דרך פנייה גלויה באתר: אימייל שהאתר פרסם (עדיף), או טופס צור קשר כללי.
לא טופס הרשמה / לידים / הזמנת שירות (למשל "השאירו פרטים ונחזור" של מכללה): פנייה כזו נכנסת כליד מזויף, אז contact ריק.
כתוב טיוטת פנייה קצרה בעברית (3-5 משפטים) מ-A.L Systems: מה ראינו בעמוד שלהם, למה העמוד שלנו מוסיף לקוראים שלהם (ספציפי), בקשה פשוטה. בלי חנפנות, בלי הבטחות, בלי הצעת תשלום.

החזר JSON בלבד:
{"items":[{"url":"...","site":"...","kind":"list|resource|guide|directory|other","why":"למה זה מתאים, משפט","contact":"אימייל או כתובת טופס, או ריק","subject":"נושא המייל","draft":"טיוטת הפנייה"}]}`;
  const tools = [
    { type: "web_search_20260318", name: "web_search", max_uses: 4 },
    { type: "web_fetch_20260318", name: "web_fetch", max_uses: 6, max_content_tokens: 8000 },
  ];
  const messages = [{ role: "user", content: prompt }];
  let container, msg;
  for (let i = 0; i < 4; i++) {
    msg = await client.messages.create({ model: "claude-opus-5-5", max_tokens: 16000, tools, messages, ...(container ? { container } : {}) });
    if (msg.container?.id) container = msg.container.id;
    if (msg.stop_reason !== "pause_turn") break;
    messages.push({ role: "assistant", content: msg.content });
  }
  if (msg.stop_reason === "refusal") return [];
  const t = msg.content.filter((b) => b.type === "text").map((b) => b.text).join("");
  try { return JSON.parse(t.slice(t.indexOf("{"), t.lastIndexOf("}") + 1)).items || []; } catch { console.warn("links: no JSON for", target.query); return []; }
}

// was a link added? (sent / approved items only)
async function checkLinked(x) {
  try {
    const r = await fetch(x.url, { redirect: "follow", signal: AbortSignal.timeout(15000), headers: { "User-Agent": "Mozilla/5.0 (link check)" } });
    if (!r.ok) return false;
    const html = await r.text();
    return OUR_DOMAINS.some((d) => html.includes(d));
  } catch { return false; }
}

export async function runLinks() {
  const led = readJson(FILE, { updated: null, cursor: 0, items: [] });
  for (const x of led.items) if (x.status === "sent" && (await checkLinked(x))) { x.status = "linked"; x.linked = today(); }
  if (!llmAvailable()) { fs.writeFileSync(FILE, JSON.stringify(led, null, 1) + "\n"); return led; }
  const t = readJson(path.join(DIR, "targets.json"), { products: {} });
  // the searches closest to page 1 first (pos 4-40), one list per product, round-robin
  // tools (1.1.2027): free tools sit at 60-75 and got no link outreach at all (work-hours calculator 62-72), so they get a wider window
  const lists = Object.entries(t.products || {}).map(([p, l]) => l.filter((x) => x.last?.pos != null && x.last.pos > 3 && x.last.pos <= (p === "tools" ? 80 : 60)).sort((a, b) => a.last.pos - b.last.pos).map((x) => ({ p, x })));
  const queue = [];
  for (let i = 0; queue.length < 60 && lists.some((l) => l[i]); i++) for (const l of lists) if (l[i]) queue.push(l[i]);
  if (!queue.length) { fs.writeFileSync(FILE, JSON.stringify(led, null, 1) + "\n"); return led; }
  const client = llmClient(Anthropic);
  const known = new Set(led.items.map((x) => domainOf(x.url)));
  let added = 0;
  for (let k = 0; k < PER_RUN; k++) {
    const { p, x } = queue[(led.cursor + k) % queue.length];
    let found = [];
    try { found = await find(client, p, x, known); } catch (e) { console.warn("links", x.query, e.message); }
    for (const f of found) {
      const d = domainOf(f.url);
      if (!d || known.has(d) || OUR_DOMAINS.some((o) => d.includes(o)) || !f.draft) continue;
      known.add(d);
      led.items.push({ id: `${today()}-${d}`, date: today(), product: p, query: x.query, page: x.page, ...f, domain: d, status: "new" });
      added++;
    }
  }
  led.cursor = (led.cursor + PER_RUN) % Math.max(queue.length, 1);
  led.updated = today();
  fs.writeFileSync(FILE, JSON.stringify(led, null, 1) + "\n");
  console.log("links: added", added, "total", led.items.length, "linked", led.items.filter((x) => x.status === "linked").length);
  return { ...led, added };
}

if (process.argv[1] && import.meta.filename === path.resolve(process.argv[1])) await runLinks();
