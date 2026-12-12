// Growth engine: opens a revert PR for every change the engine measured as "worse" (owner rule: compare,
// and roll back what got worse). It never merges: the owner approves with "מאשר".
// Reads data/growth/rollback-queue.json (written by brain.mjs), writes rollback_pr into actions.json.
import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";

const DIR = path.resolve(import.meta.dirname, "..", "..", "data", "growth");
const read = (f, d) => { try { return JSON.parse(fs.readFileSync(path.join(DIR, f), "utf8")); } catch { return d; } };
const sh = (c) => execSync(c, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim();
const queue = read("rollback-queue.json", []);
const actions = read("actions.json", []);
const base = sh("git rev-parse --abbrev-ref HEAD");
const todo = queue.filter((q) => { const a = actions.find((x) => x.id === q.id); return a && !a.rollback_pr; });
// the day's data files are not committed yet: park them while working on other branches
const stashed = todo.length && sh("git status --porcelain") !== "";
if (stashed) sh('git stash push -u -m growth-data');
for (const q of todo) {
  const a = actions.find((x) => x.id === q.id); if (!a || a.rollback_pr) continue;
  try {
    const info = JSON.parse(sh(`gh pr view ${q.pr} --json state,mergeCommit`));
    if (info.state !== "MERGED" || !info.mergeCommit) { a.rollback_pr = "not-merged"; continue; }
    const br = `rollback-${q.id}`.slice(0, 60);
    sh(`git checkout -B ${br} origin/${base}`);
    sh(`git revert --no-edit ${info.mergeCommit.oid}`);
    sh(`git push -f origin ${br}`);
    const body = `מנוע הצמיחה מדד שהשינוי מ-#${q.pr} הזיק (בדיקת 14/28 יום), ולכן הוא מוחזר.\n\n${q.what}\n\nלפני: ${JSON.stringify((a.check28 || a.check14).before)}\nאחרי: ${JSON.stringify((a.check28 || a.check14).after)}\n\nלא ממוזג אוטומטית: מחכה ל"מאשר".`;
    a.rollback_pr = sh(`gh pr create --base ${base} --head ${br} --title "Rollback #${q.pr}: measured worse" --body "${body.replace(/"/g, '\\"')}"`);
    console.log("rollback PR:", a.rollback_pr);
  } catch (e) {
    console.warn("rollback failed for", q.id, (e.stderr || e.message || "").toString().slice(0, 300));
    a.rollback_pr = "failed: " + new Date().toISOString().slice(0, 10);
    try { sh("git revert --abort"); } catch {}
  } finally {
    try { sh(`git checkout ${base}`); } catch {}
  }
}
if (stashed) sh("git stash pop");
if (todo.length) fs.writeFileSync(path.join(DIR, "actions.json"), JSON.stringify(actions, null, 1) + "\n");
