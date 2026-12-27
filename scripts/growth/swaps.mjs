// Partnership swaps (owner 27.12.2026, after Dinamic5 asked to be listed in our CRM guide): Israeli vendors
// that fit one of our comparison guides get an offer: "we add you to our guide (honest, after we try it),
// you link to our guide from your blog". Unlike the daily link outreach, every offer waits for Adir's
// approval: status "pending_approval" in data/growth/links.json, shown with ✓/✗ in the dashboard.
// ✓ turns it into "new", and the "link-send" routine sends it from al.systems.service@gmail.com.
// One message per site, ever (shared with links.json). No payment for links, either way.
import fs from "node:fs";
import path from "node:path";
import Anthropic from "@anthropic-ai/sdk";
import { llmClient, llmAvailable } from "../lib/llm.mjs";

const DIR = path.resolve(import.meta.dirname, "..", "..", "data", "growth");
const FILE = path.join(DIR, "links.json");
const SITE = "https://al-systems.co.il";
const PER_RUN = Number(process.env.SWAPS_PER_RUN || 3);
// our guides where a vendor list fits; one guide per run, round-robin
const GUIDES = [
  { page: "/blog/crm-recommended-small-business-comparison.html", topic: "מערכת CRM לעסקים קטנים", vendors: "מערכות CRM ישראליות או עם ממשק בעברית" },
  { page: "/blog/electronic-document-management.html", topic: "ניהול מסמכים דיגיטלי לעסק", vendors: "מערכות ישראליות לניהול מסמכים, ארכיון דיגיטלי וסריקה" },
  { page: "/blog/ai-agent-for-small-business-guide.html", topic: "סוכן AI לעסק קטן", vendors: "חברות ישראליות לבוטים ולסוכני AI לעסקים (צ'אטבוטים, בוט וואטסאפ, מענה קולי)" },
];
const today = () => new Date().toISOString().slice(0, 10);
const readJson = (f, d) => { try { return JSON.parse(fs.readFileSync(f, "utf8")); } catch { return d; } };
const domainOf = (u) => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return ""; } };

async function find(client, g, known) {
  const url = SITE + g.page;
  const prompt = `יש לנו מדריך השוואה: ${url} ("${g.topic}").
מצא עד ${PER_RUN} ${g.vendors} שמתאימות להופיע במדריך, ושיש להן בלוג או עמוד מאמרים באתר (שם קישור למדריך שלנו ישתלב טבעי).
קרא קודם את המדריך שלנו כדי לדעת מי כבר מופיע בו. עדיף חברות ישראליות קטנות-בינוניות; לא ענקיות בינלאומיות (monday, HubSpot, Salesforce וכד').
דלג על הדומיינים האלה (כבר פנינו אליהם): ${[...known].join(", ") || "אין"}

לכל חברה: מצא אימייל שהאתר פרסם (עדיף כתובת שיווק/שיתופי פעולה/info), או טופס צור קשר כללי (לא טופס לידים/הרשמה/דמו). אין דרך פנייה גלויה = לדלג.
כתוב טיוטת מייל קצרה בעברית מאדיר לוי, A.L Systems (4-6 משפטים): שיש לנו מדריך השוואה ("${g.topic}") שאנשים מגיעים אליו מגוגל; שנשמח להוסיף אותם בתיאור הוגן אחרי שנבדוק את המערכת (לבקש חשבון ניסיון); ובתמורה מאמר או פסקה בבלוג שלהם עם קישור למדריך ${url}. בלי חנפנות, בלי הבטחות למיקום, בלי הצעת תשלום.

החזר JSON בלבד:
{"items":[{"url":"דף הבית או הבלוג שלהם","site":"שם החברה","why":"למה מתאימה למדריך, משפט","listed":true/false (כבר מופיעה במדריך שלנו),"contact":"אימייל או כתובת טופס","subject":"נושא","draft":"טיוטה"}]}`;
  const tools = [
    { type: "web_search_20260318", name: "web_search", max_uses: 5 },
    { type: "web_fetch_20260318", name: "web_fetch", max_uses: 8, max_content_tokens: 8000 },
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
  try { return JSON.parse(t.slice(t.indexOf("{"), t.lastIndexOf("}") + 1)).items || []; } catch { console.warn("swaps: no JSON for", g.topic); return []; }
}

export async function runSwaps() {
  const led = readJson(FILE, { updated: null, cursor: 0, items: [] });
  if (!llmAvailable()) { console.log("swaps: no API key"); return; }
  const g = GUIDES[(led.swapCursor || 0) % GUIDES.length];
  const known = new Set(led.items.map((x) => x.domain || domainOf(x.url)).filter(Boolean));
  known.add("al-systems.co.il"); known.add("callio-ai.com"); known.add("stopzkor.co.il");
  const client = llmClient(Anthropic);
  let found = [];
  try { found = await find(client, g, known); } catch (e) { console.warn("swaps", g.topic, e.message); }
  let added = 0;
  for (const f of found.slice(0, PER_RUN)) {
    const d = domainOf(f.url);
    if (!d || known.has(d) || !f.draft || !f.contact) continue;
    known.add(d);
    led.items.push({ id: `${today()}-${d}`, date: today(), product: "al", query: g.topic, page: g.page, url: f.url, site: f.site, kind: "swap",
      why: f.why + (f.listed ? " (כבר מופיעה במדריך)" : ""), contact: f.contact, subject: f.subject, draft: f.draft, domain: d, status: "pending_approval" });
    added++;
  }
  led.swapCursor = ((led.swapCursor || 0) + 1) % GUIDES.length;
  fs.writeFileSync(FILE, JSON.stringify(led, null, 1) + "\n");
  console.log("swaps:", g.topic, "added", added, "pending", led.items.filter((x) => x.status === "pending_approval").length);
}

if (process.argv[1] && import.meta.filename === path.resolve(process.argv[1])) await runSwaps();
