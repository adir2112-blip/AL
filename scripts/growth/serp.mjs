// Competitor brief (owner 18.12.2026, improvement 1): before the engine writes content for a search,
// Claude looks at the pages that rank for it in Israel (web search + reading the top pages) and returns
// what they cover, how deep, and what is missing on OUR page. The writing step then adds exactly that.
// Uses the Claude API server tools (web_search / web_fetch), not Google scraping. The search index is
// not Google's, so the result is "pages that answer this search", close to but not the same as Google's top 10.
// Cached per query for 14 days in data/growth/serp-cache.json, so a query costs at most ~2 briefs a month.
import fs from "node:fs";
import path from "node:path";
import Anthropic from "@anthropic-ai/sdk";

const CACHE = path.resolve(import.meta.dirname, "..", "..", "data", "growth", "serp-cache.json");
const TTL_DAYS = 14;
const today = () => new Date().toISOString().slice(0, 10);
const readCache = () => { try { return JSON.parse(fs.readFileSync(CACHE, "utf8")); } catch { return {}; } };

function parseJson(text) {
  const s = text.indexOf("{"), e = text.lastIndexOf("}");
  if (s === -1 || e <= s) throw new Error("no JSON in reply");
  return JSON.parse(text.slice(s, e + 1));
}

// query: the Hebrew search; ourUrl: our page for it; ourText: plain text of our page (optional)
export async function competitorBrief(query, ourUrl, ourText = "") {
  const key = query.trim().toLowerCase();
  const cache = readCache();
  const hit = cache[key];
  if (hit && (new Date(today()) - new Date(hit.date)) / 864e5 < TTL_DAYS) return hit.brief;
  if (!process.env.ANTHROPIC_API_KEY) return null;

  const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
  const prompt = `חפש בעברית, כמו גולש בישראל, את החיפוש: "${query}".
קרא את 3 עד 5 העמודים החזקים ביותר שעונים עליו (לא פורומים ולא פרסומות), והשווה אותם לעמוד שלנו: ${ourUrl}
${ourText ? `\nהטקסט של העמוד שלנו:\n${ourText.slice(0, 6000)}\n` : ""}
המטרה: להבין מה גוגל מצפה לראות בעמוד שעונה על החיפוש הזה, ומה חסר אצלנו.

החזר JSON בלבד:
{"intent":"מה הגולש באמת רוצה, במשפט","top":[{"url":"...","title":"...","covers":["נושא","נושא"],"words":מספר משוער,"strength":"מה הופך אותו לחזק"}],
"must_have":["נושא או רכיב שמופיע ברוב העמודים המובילים"],"missing_on_ours":["מה מהם חסר אצלנו, ספציפי"],
"angle":"זווית אחת שאף עמוד מוביל לא נותן ואנחנו יכולים לתת","length_hint":מספר מילים מומלץ}`;

  const tools = [
    { type: "web_search_20260318", name: "web_search", max_uses: 3, user_location: { type: "approximate", country: "IL" } },
    { type: "web_fetch_20260318", name: "web_fetch", max_uses: 5, max_content_tokens: 12000 },
  ];
  const messages = [{ role: "user", content: prompt }];
  let container, msg;
  for (let i = 0; i < 4; i++) {
    msg = await client.messages.create({ model: "claude-opus-5-5", max_tokens: 16000, tools, messages, ...(container ? { container } : {}) });
    if (msg.container?.id) container = msg.container.id;
    if (msg.stop_reason !== "pause_turn") break;
    messages.push({ role: "assistant", content: msg.content });
  }
  if (msg.stop_reason === "refusal") return null;
  const text = msg.content.filter((b) => b.type === "text").map((b) => b.text).join("");
  let brief;
  try { brief = parseJson(text); } catch (e) { console.warn("serp brief:", e.message); return null; }
  brief.query = query; brief.date = today();
  brief.searches = msg.usage?.server_tool_use?.web_search_requests ?? null;
  cache[key] = { date: today(), brief };
  // keep the cache small: drop entries older than 60 days
  for (const [k, v] of Object.entries(cache)) if ((new Date(today()) - new Date(v.date)) / 864e5 > 60) delete cache[k];
  fs.writeFileSync(CACHE, JSON.stringify(cache, null, 1) + "\n");
  return brief;
}

// The brief as text for a writing prompt
export function briefText(b) {
  if (!b) return "";
  return `## מה יש בעמודים שמופיעים לפנינו בחיפוש "${b.query}" (נבדק ${b.date})
- מה הגולש רוצה: ${b.intent || ""}
- העמודים המובילים: ${(b.top || []).map((t) => `${t.title || t.url} (~${t.words || "?"} מילים; ${(t.covers || []).join(", ")})`).join(" | ")}
- חובה שיהיה (מופיע ברובם): ${(b.must_have || []).join("; ")}
- חסר אצלנו: ${(b.missing_on_ours || []).join("; ")}
- זווית שאין לאף אחד: ${b.angle || ""}
- אורך מומלץ: ~${b.length_hint || "?"} מילים
כתוב קודם את מה שחסר אצלנו מהרשימה, ואז את הזווית הייחודית. אל תעתיק ניסוחים מהמתחרים.`;
}

// node scripts/growth/serp.mjs "<query>" "<our url>"  -> prints one brief (test run, no cache write skip)
if (process.argv[1] && import.meta.filename === path.resolve(process.argv[1])) {
  const b = await competitorBrief(process.argv[2], process.argv[3] || "https://al-systems.co.il/");
  console.log(JSON.stringify(b, null, 1));
  console.log(briefText(b));
}
