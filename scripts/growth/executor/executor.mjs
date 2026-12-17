// Growth engine, stage 2: carries out the engine's automatic actions on the OTHER products' sites
// (Callio, StopZkor, ParkingCar), so not only the AL site moves. Runs on the owner's PC once a day
// (Task Scheduler, run.ps1). For each product it takes the most important open automatic suggestion
// from data/growth/suggestions.json (escalations first), lets Claude Code make the change in a fresh
// clone of that product's repo and open ONE pull request. Nothing is merged: the owner approves.
// After a growth PR on ParkingCar is merged, the site is deployed from here (Cloudflare Pages via wrangler,
// already logged in on this PC). Callio (Vercel) and StopZkor (GitHub Action -> Netlify) deploy by themselves.
//   node executor.mjs            normal daily run
//   node executor.mjs --dry      show what would be done, change nothing
import fs from "node:fs";
import path from "node:path";
import { execSync, spawnSync } from "node:child_process";

const WORK = "C:/growth-exec";
const AL = path.join(WORK, "al"); // its own clone of the AL repo, so it never touches a working copy in use
const STATE = path.join(WORK, "state.json");
const LOG = path.join(WORK, "log.txt");
const DRY = process.argv.includes("--dry");
const ONLY = (process.argv.find((a) => a.startsWith("--only=")) || "").slice(7); // e.g. --only=callio
const TODAY = new Date().toISOString().slice(0, 10);
const AUTO = ["strengthen_page", "new_page", "cross_link", "ctr_fix"];
const BOT = "https://whatsapp-bot-production-120a.up.railway.app/api/send";
const PHONE = "972509143496";

const REPOS = {
  callio: { repo: "adir2112-blip/callio", dir: "callio", site: "https://callio-ai.com", where: "אתר Next.js: עמודים ב-src/app, פוסטים בבלוג ב-src/lib/blog-posts.ts או בקבצי התוכן שלו. מתפרסם לבד ב-Vercel אחרי מיזוג.", name: "Callio",
    rules: "Callio: ניתוח ותמלול שיחות למוקדים ולצוותי מכירות, B2B. ידע ייעודי לארגון (נהלים) מוגדר על ידינו לכל ארגון, לא העלאה עצמית של הלקוח." },
  stopzkor: { repo: "azriasolutions-coder/stopzkor", dir: "stopzkor", site: "https://stopzkor.co.il", where: "אתר סטטי בתיקייה landing/ (HTML). מתפרסם לבד ל-Netlify אחרי מיזוג ל-main. לגעת רק בתוך landing/.", name: "StopZkor",
    rules: "StopZkor: אפליקציית אנדרואיד שמקליטה שיחות ובסיומן נותנת סיכום בעברית ותזכורות, בתוך האפליקציה. אסור להזכיר וואטסאפ בשום צורה. אייפון: בקרוב בלבד." },
  parkingcar: { repo: "adir2112-blip/ParkingCar", dir: "parkingcar", site: "https://parkingcar-9mp.pages.dev", where: "אתר סטטי בתיקייה site/ (HTML). לגעת רק בתוך site/. הפרסום נעשה מהמחשב אחרי מיזוג.", name: "ParkingCar",
    rules: "ParkingCar: שכנים משכירים זה לזה חניות פנויות בחניון המשותף של הבניין לפי שעה (החונה משלם ₪2.50 לשעה + מנוי ₪19.90 לחודש, חודש ראשון חינם; בעל החנייה מרוויח ₪2 לשעה). אנדרואיד, בקרוב ב-Google Play." },
};

fs.mkdirSync(WORK, { recursive: true });
const log = (...a) => { const l = `${new Date().toISOString()} ${a.join(" ")}`; console.log(l); fs.appendFileSync(LOG, l + "\n"); };
const sh = (c, cwd) => execSync(c, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
const state = (() => { try { return JSON.parse(fs.readFileSync(STATE, "utf8")); } catch { return { done: {}, parkingDeployed: "" }; } })();
const save = () => fs.writeFileSync(STATE, JSON.stringify(state, null, 1));
async function notify(message) {
  if (DRY) return console.log("[whatsapp]", message);
  try { await fetch(BOT, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ phone: PHONE, message, source: "מנוע הצמיחה - ביצוע" }) }); } catch (e) { log("whatsapp failed", e.message); }
}

function clone(p) {
  const r = REPOS[p], dir = path.join(WORK, r.dir);
  if (!fs.existsSync(path.join(dir, ".git"))) sh(`gh repo clone ${r.repo} "${dir}" -- --depth 50`);
  sh("git fetch origin --prune", dir);
  const main = sh("git symbolic-ref --short refs/remotes/origin/HEAD", dir).replace("origin/", "");
  // owner identity: Vercel builds previews only for commits by a project member
  sh('git config user.name "adir2112-blip"', dir); sh('git config user.email "271635811+adir2112-blip@users.noreply.github.com"', dir);
  sh(`git checkout -f ${main}`, dir); sh(`git reset --hard origin/${main}`, dir); sh("git clean -fd", dir);
  return { dir, main };
}

// owner focus (data/growth/focus.json, same rule as brain.mjs): a listed product only gets changes on its money pages
function focusOk(s) {
  let f; try { f = JSON.parse(fs.readFileSync(path.join(AL, "data", "growth", "focus.json"), "utf8"))[s.product]; } catch { return true; }
  if (!f || !Array.isArray(f.pages)) return true;
  const n = (pg) => (pg || "").replace(/^https?:\/\/[^/]+/, "").replace(/[?#].*$/, "").replace(/\/$/, "") || "/";
  return !!s.page && f.pages.map(n).includes(n(s.page));
}

function pick(sugs) {
  const out = {};
  for (const p of Object.keys(REPOS)) {
    if (ONLY && p !== ONLY) continue;
    // a change on the AL site itself (e.g. a link to the product from al-systems.co.il) belongs to the AL pipeline
    const onAL = (s) => /al-systems\.co\.il|באתר AL|באתר A\.L|עמודי AL/i.test(s.what || "");
    const open = sugs.filter((s) => s.product === p && s.status === "open" && AUTO.includes(s.type) && !onAL(s) && focusOk(s) && !state.done[s.key + "|" + s.first]);
    open.sort((a, b) => (b.escalation ? 1 : 0) - (a.escalation ? 1 : 0) || (b.times || 1) - (a.times || 1) || a.first.localeCompare(b.first));
    if (open[0]) out[p] = open[0];
  }
  return out;
}

function prompt(p, s, main) {
  const r = REPOS[p];
  return `אתה מבצע משימת קידום אחת באתר של ${r.name} (${r.site}). מנוע הצמיחה של אדיר בחר אותה לפי נתוני Google Search Console.

המשימה (${s.type}): ${s.what}
העמוד: ${s.page || "(לא צוין)"}
למה: ${s.why || ""}

על האתר: ${r.where}
על המוצר: ${r.rules}

כללים:
- שינוי אחד ממוקד, באיכות גבוהה, בעברית טבעית. בלי תוכן דליל, בלי מילות מפתח דחוסות, בלי להמציא נתונים, מחירים או לקוחות.
- לא ליצור עמוד שמתחרה בעמוד קיים על אותו חיפוש (קניבליזציה). אם עמוד קיים כבר מכסה את החיפוש, לחזק אותו במקום.
- עמוד חדש (new_page): לחבר אותו ל-sitemap ולתפריט/קישורים פנימיים מהעמודים הקרובים, באותו עיצוב בדיוק כמו העמודים הקיימים.
- cross_link: קישורים פנימיים רלוונטיים עם טקסט עוגן טבעי, רק בתוך האתר הזה.
- לשמור על העיצוב, המבנה והקוד הקיימים. לא לשנות דברים שלא קשורים למשימה.
- כל הטקסטים בעברית עם גרשיים תקניים.

בסוף:
1. צור ענף growth/${TODAY}-${(s.page || s.type).replace(/[^a-zA-Z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "task"} מ-${main}, עשה commit עם הודעה באנגלית, ו-push.
2. פתח PR אחד עם gh pr create אל ${main}: כותרת קצרה באנגלית, ובגוף בעברית: מה שונה, למה (הנתונים מלמעלה), ואיך לבדוק. אל תמזג.
3. השורה האחרונה שלך חייבת להיות בדיוק: PR: <הקישור>
אם המשימה כבר בוצעה באתר או שאי אפשר לבצע אותה בלי לפגוע באיכות, אל תשנה כלום וכתוב בשורה האחרונה: SKIP: <סיבה קצרה בעברית>
אם נתקעת בבעיה טכנית (git, הרשאות, push), כתוב בשורה האחרונה: FAIL: <מה קרה>`;
}

function runClaude(dir, text) {
  // the task goes in on stdin (Hebrew and newlines would not survive cmd.exe quoting)
  const tools = "Read,Edit,Write,Glob,Grep,Bash(git status:*),Bash(git diff:*),Bash(git checkout:*),Bash(git switch:*),Bash(git add:*),Bash(git commit:*),Bash(git push:*),Bash(git log:*),Bash(gh pr create:*),Bash(ls:*)";
  const r = spawnSync(`claude -p --permission-mode acceptEdits --allowedTools "${tools}"`, { cwd: dir, input: text, encoding: "utf8", timeout: 30 * 60 * 1000, shell: true, maxBuffer: 20 * 1024 * 1024 });
  const out = (r.stdout || "") + (r.stderr || "");
  const pr = (out.match(/PR:\s*(https:\/\/github\.com\/\S+\/pull\/\d+)/) || [])[1];
  const skip = (out.match(/SKIP:\s*(.+)/) || [])[1];
  return { pr, skip, tail: out.slice(-800), code: r.status };
}

// a merged growth PR on ParkingCar is deployed from this PC
function deployParking() {
  const { dir, main } = clone("parkingcar");
  const head = sh(`git log -1 --format=%H -- site`, dir);
  if (!state.parkingDeployed) { state.parkingDeployed = head; save(); return null; } // first run: remember, deploy only future merges
  if (head === state.parkingDeployed) return null;
  const merged = sh(`git log --format=%s ${state.parkingDeployed}..${head} -- site`, dir);
  if (DRY) return console.log("[dry] would deploy ParkingCar:", merged);
  const r = spawnSync("npx", ["wrangler", "pages", "deploy", ".", "--project-name", "parkingcar", "--branch", main], { cwd: path.join(dir, "site"), encoding: "utf8", shell: true, timeout: 10 * 60 * 1000 });
  if (r.status !== 0) { log("parking deploy failed", (r.stderr || "").slice(-400)); return "failed"; }
  state.parkingDeployed = head; save();
  return merged.split("\n")[0];
}

async function main() {
  log("start", DRY ? "(dry)" : "");
  if (!fs.existsSync(path.join(AL, ".git"))) sh(`gh repo clone adir2112-blip/AL "${AL}" -- --depth 50`);
  sh('git config user.name "al-growth-engine"', AL); sh('git config user.email "actions@users.noreply.github.com"', AL);
  sh("git fetch -q origin main", AL); sh("git checkout -q -f main", AL); sh("git reset -q --hard origin/main", AL);
  const sugs = JSON.parse(fs.readFileSync(path.join(AL, "data", "growth", "suggestions.json"), "utf8"));
  const tasks = pick(sugs);
  const lines = [];
  for (const [p, s] of Object.entries(tasks)) {
    log("task", p, s.type, s.page, s.what);
    if (DRY) { lines.push(`[dry] ${REPOS[p].name}: ${s.what}`); continue; }
    let res;
    try { const { dir, main } = clone(p); res = runClaude(dir, prompt(p, s, main)); }
    catch (e) { res = { tail: String(e.stderr || e.message).slice(-500) }; }
    if (res.pr) {
      state.done[s.key + "|" + s.first] = { at: TODAY, pr: res.pr }; save();
      // log it as an action so the engine measures it at +14/+28 days and closes the suggestion
      const af = path.join(AL, "data", "growth", "actions.json");
      const actions = JSON.parse(fs.readFileSync(af, "utf8"));
      actions.push({ id: `${TODAY}-${p}-${s.type}-${(s.page || "").replace(/[^a-z0-9]+/gi, "-").slice(0, 40)}`, date: TODAY, type: s.type, product: p, page: s.page, metric: s.page ? "page" : "site", what: s.what, pr: res.pr, by: "executor", rollback: "להחזיר את ה-PR (revert)" });
      fs.writeFileSync(af, JSON.stringify(actions, null, 1) + "\n");
      lines.push(`🤖 ${REPOS[p].name}: ${s.what}\n${res.pr}`);
      log("pr", res.pr);
    } else if (res.skip) {
      state.done[s.key + "|" + s.first] = { at: TODAY, skip: res.skip }; save();
      lines.push(`⏭ ${REPOS[p].name}: דילגתי (${res.skip})`); log("skip", res.skip);
    } else { lines.push(`❌ ${REPOS[p].name}: הביצוע נכשל, אנסה שוב מחר`); log("fail", res.code, res.tail); }
  }
  try { const d = deployParking(); if (d) lines.push(d === "failed" ? "❌ הפרסום של ParkingCar נכשל" : `🚀 ParkingCar עודכן באתר: ${d}`); } catch (e) { log("parking", e.message); }
  if (!DRY && lines.some((l) => l.startsWith("🤖"))) {
    try { sh("git add data/growth/actions.json", AL); sh(`git commit -q -m "Growth executor: log actions ${TODAY}"`, AL); sh("git pull -q --rebase origin main", AL); sh("git push -q origin HEAD:main", AL); } catch (e) { log("al push", String(e.stderr || e.message).slice(-300)); }
  }
  if (lines.length) await notify(`🛠️ מנוע הצמיחה, ביצוע באתרי המוצרים (${TODAY.split("-").reverse().join(".")}):\n${lines.join("\n")}${lines.some((l) => l.startsWith("🤖")) ? "\n\nכל PR מחכה ל\"מאשר\"." : ""}`);
  log("end");
}
main().catch((e) => { log("crash", e.stack || e.message); process.exit(1); });
