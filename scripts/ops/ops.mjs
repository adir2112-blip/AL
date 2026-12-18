// Routine table (owner 18.12.2026): which routines were due on a day, which ran, what they were worth.
// Routines + their days: data/ops/routines.json. Log: Supabase public.ops_runs (via ops_runs_since, GROWTH_KEY).
// Used by the morning growth message (brain.mjs) and by the local nightly collector (C:\ClaudeHub\ops).
import fs from "node:fs";
import path from "node:path";

const SB = "https://iwixjlfbifsbxtyppvqb.supabase.co";
const SB_KEY = "sb_publishable_iY-jr6JMmtFmyrS8QVQ5lA_qOKK9UrF";
export const ROUTINES_FILE = path.resolve(import.meta.dirname, "..", "..", "data", "ops", "routines.json");

export const loadRoutines = (file = ROUTINES_FILE) => JSON.parse(fs.readFileSync(file, "utf8")).routines;

// day of week (0 = Sunday) of a YYYY-MM-DD date, independent of the machine time zone
export const dowOf = (d) => new Date(d + "T12:00:00Z").getUTCDay();
export const dueOn = (routines, d) => routines.filter((r) => r.days.includes(dowOf(d)));

export async function runsSince(from, key = process.env.GROWTH_KEY) {
  if (!key) return null;
  const r = await fetch(SB + "/rest/v1/rpc/ops_runs_since", {
    method: "POST",
    headers: { "Content-Type": "application/json", apikey: SB_KEY, Authorization: "Bearer " + SB_KEY },
    body: JSON.stringify({ p_key: key, p_from: from }),
  });
  if (!r.ok) throw new Error("ops_runs_since " + r.status);
  return r.json();
}

// One line block for WhatsApp: yesterday's routines, done / missing.
export async function opsLines(day) {
  const routines = loadRoutines();
  const runs = await runsSince(day);
  if (!runs) return [];
  const got = new Map(runs.filter((x) => x.run_date === day).map((x) => [x.routine, x]));
  const due = dueOn(routines, day);
  const ok = due.filter((r) => ["done", "partial"].includes(got.get(r.id)?.status));
  const bad = due.filter((r) => !ok.includes(r));
  const L = [`🗓️ שגרה אתמול: ${ok.length} מתוך ${due.length} בוצעו.`];
  if (bad.length) L.push("לא בוצע: " + bad.map((r) => r.name + (got.get(r.id)?.status === "failed" ? " (נכשל)" : "")).join(" | "));
  const worth = ok.map((r) => got.get(r.id)?.benefit).filter(Boolean).slice(0, 4);
  if (worth.length) L.push("תועלת: " + worth.join(" | "));
  return L;
}
