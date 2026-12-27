// Weekly drop detector (owner 27.12.2026): when a product's Google position fell this week, open a Claude
// "בדיקה יזומה" that finds the cause and fixes it. Built NOT to hurt ourselves: Google often needs more than
// 7 days to react, so we only act on a real, sustained drop, never twice on the same product inside 14 days,
// and the run is told never to touch or revert a page we changed in the last 14 days (unless it is broken).
//
// A drop = this week's average position (impression-weighted, the "היום ← מיקום בגוגל" table) is worse by
// MIN_DROP places than BOTH last week AND the 4 weeks before that, with enough impressions in both weeks.
// Usage: node scripts/growth/drops.mjs [--dry]
import fs from "node:fs";

const DRY = process.argv.includes("--dry");
const MIN_DROP = 3, MIN_IMP = { product: 30, tool: 20 }, COOLDOWN_DAYS = 14, MAX_RUNS = 3;
const HIST = "data/growth/history.json", LEDGER = "data/growth/drops.json";
const SB = "https://iwixjlfbifsbxtyppvqb.supabase.co", SB_KEY = "sb_publishable_iY-jr6JMmtFmyrS8QVQ5lA_qOKK9UrF";

// same rows and names as the dashboard table (dashboard.html POS_ROWS), so the result shows under its button
const TOOLS = [["work-hours-calculator", "מחשבון שעות עבודה"], ["vat-calculator", 'מחשבון מע"מ'], ["quote-generator", "מחולל הצעת מחיר"], ["barcode-generator", "מחולל ברקוד"],
  ["digital-business-card", "כרטיס ביקור דיגיטלי"], ["whatsapp-link-generator", "קישור לוואטסאפ"], ["pdf-editor", "עורך PDF"], ["merge-pdf", "איחוד PDF"], ["split-pdf", "פיצול PDF"],
  ["image-to-pdf", "תמונה ל-PDF"], ["pdf-to-image", "PDF לתמונה"], ["index", "עמוד הכלים"]];
const ROWS = [["callio", "Callio", "callio"], ["stopzkor", "StopZkor", "stopzkor"], ["parkingcar", "ParkingCar", "parkingcar"], ["al", "A.L Systems", "al-site"],
  ...TOOLS.map(([f, n]) => ["tool:" + f, n, "al-site"])];
const toolPath = (k) => k.startsWith("tool:") ? "/tools/" + (k.slice(5) === "index" ? "" : k.slice(5) + ".html") : null;

const ilDay = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Jerusalem" });
const dayAdd = (s, n) => { const d = new Date(s + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

export function measure(h, k, end, a, b) {
  let imp = 0, sum = 0;
  for (let i = a; i <= b; i++) {
    const d = h.days[dayAdd(end, -i)] || {}, tp = toolPath(k), v = tp ? (d.al_tool_pages || {})[tp] : d[k];
    if (v && v.impressions) { imp += v.impressions; sum += v.position * v.impressions; }
  }
  return { imp, pos: imp ? Math.round(sum / imp * 10) / 10 : null };
}

export function findDrops(h, end, ledger, today) {
  const out = [];
  for (const [k, name, project] of ROWS) {
    const cur = measure(h, k, end, 0, 6), prev = measure(h, k, end, 7, 13), base = measure(h, k, end, 7, 34);
    const min = k.startsWith("tool:") ? MIN_IMP.tool : MIN_IMP.product;
    const row = { key: k, name, project, cur, prev, base };
    if (cur.pos == null || prev.pos == null || base.pos == null) continue;
    if (cur.imp < min || prev.imp < min) continue;                       // too thin to call
    if (cur.pos - prev.pos < MIN_DROP || cur.pos - base.pos < MIN_DROP) continue; // not a real drop, or a rebound from one good week
    const last = (ledger.runs || []).filter((r) => r.key === k).map((r) => r.date).sort().pop();
    if (last && dayAdd(last, COOLDOWN_DAYS) > today) { out.push({ ...row, skip: "cooldown " + last }); continue; }
    out.push(row);
  }
  return out;
}

function runText(r, end) {
  const tp = toolPath(r.key);
  return "בדיקה יזומה (גלאי ירידות): מה גרם לירידה במיקום בגוגל של " + r.name + (tp ? " (הכלי " + tp + " באתר AL)" : ".") +
    " השבוע עד " + end + ": מקום " + r.cur.pos + " (" + r.cur.imp + " הופעות), שבוע קודם " + r.prev.pos + ", 4 שבועות לפני " + r.base.pos + "." +
    " 1) בSearch Console להשוות שבוע מול שבוע לפי חיפוש ולפי דף. אם שום חיפוש קיים לא ירד והממוצע ירד רק כי נכנסו חיפושים/דפים חדשים עמוק, זו ירידה מדומה: לא לשנות כלום ולדווח." +
    " 2) תקלה טכנית (דף לא עולה, noindex, canonical, הפניה, יצא מהאינדקס): לתקן מיד." +
    " 3) לבדוק ב-data/growth/actions.json: דף ששינינו ב-14 הימים האחרונים לא נוגעים ולא מחזירים (גוגל צריך יותר משבוע), חוץ מתקלה טכנית. שינוי ישן יותר שהדף ירד מאז שעלה: להחזיר." +
    " 4) מתחרה עקף: לחזק את הדף שירד לפי כוונת החיפוש, בלי תוכן דליל." +
    " עד 2 שינויים, כל שינוי לרשום ב-data/growth/actions.json כדי שיימדד ב-14 וב-28 יום, ולדווח בשורה מה נמצא ומה תוקן.";
}

async function addRun(project, text) {
  const key = (process.env.GROWTH_KEY || "").trim();
  if (!key) throw new Error("GROWTH_KEY missing");
  const r = await fetch(SB + "/rest/v1/rpc/ops_action_add", { method: "POST",
    headers: { "Content-Type": "application/json", apikey: SB_KEY, Authorization: "Bearer " + SB_KEY },
    body: JSON.stringify({ p_key: key, p_project: project, p_text: text }) });
  if (!r.ok) throw new Error("ops_action_add " + r.status + " " + (await r.text()).slice(0, 200));
  return r.json();
}

async function main() {
  const h = JSON.parse(fs.readFileSync(HIST, "utf8"));
  const ledger = fs.existsSync(LEDGER) ? JSON.parse(fs.readFileSync(LEDGER, "utf8")) : { runs: [], checks: [] };
  const today = ilDay(), end = dayAdd(today, -3);   // Search Console settles ~3 days late
  const found = findDrops(h, end, ledger, today);
  const act = found.filter((r) => !r.skip).sort((a, b) => (b.cur.pos - b.prev.pos) - (a.cur.pos - a.prev.pos)).slice(0, MAX_RUNS);
  for (const r of act) {
    const text = runText(r, end);
    let id = 0;
    if (!DRY) { try { id = await addRun(r.project, text); } catch (e) { console.error("could not open the check:", e.message); id = null; } }
    ledger.runs.push({ date: today, key: r.key, name: r.name, action: id, cur: r.cur, prev: r.prev, base: r.base });
    console.log((DRY ? "[dry] " : "") + "opened check", id, r.name, r.prev.pos, "->", r.cur.pos);
  }
  ledger.checks = [...(ledger.checks || []), { date: today, end, drops: found.map((r) => ({ key: r.key, cur: r.cur.pos, prev: r.prev.pos, base: r.base.pos, skip: r.skip || null })) }].slice(-26);
  if (!DRY) fs.writeFileSync(LEDGER, JSON.stringify(ledger, null, 2) + "\n");
  console.log("week to", end, "· drops:", found.length, "· opened:", act.length);
}

if ((process.argv[1] || "").endsWith("drops.mjs")) main().catch((e) => { console.error(e); process.exit(1); });
