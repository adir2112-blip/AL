// Smoke test for the blog bot (generate.mjs), run on every PR that touches
// the site. It runs only the steps that READ the site (titles, sitemap, blog
// pages) - no AI calls, no network, no files written - so a site change that
// would make the Sun/Tue/Thu draft job crash is caught before merge.
// Run: node scripts/weekly-content/check.mjs
import fs from "node:fs";
import path from "node:path";

process.env.SKIP_MAIN = "1";
const bot = await import("./generate.mjs");

const ROOT = path.resolve(import.meta.dirname, "..", "..");
const failures = [];
const check = (name, fn) => {
  try {
    const note = fn();
    console.log(`ok   ${name}${note ? ` (${note})` : ""}`);
  } catch (err) {
    failures.push(name);
    console.error(`FAIL ${name}\n     ${err?.stack || err}`);
  }
};

check("readTakenTopics reads every page title", () => {
  const topics = bot.readTakenTopics();
  if (!Array.isArray(topics) || topics.length < 10) throw new Error(`only ${topics?.length} topics`);
  const bad = topics.filter((t) => typeof t !== "string" || !t.trim());
  if (bad.length) throw new Error(`${bad.length} empty/invalid topics`);
  return `${topics.length} topics`;
});

const sitemap = fs.readFileSync(path.join(ROOT, "sitemap.xml"), "utf8");
const blogFiles = fs.readdirSync(path.join(ROOT, "blog")).filter((f) => f.endsWith(".html"));

check("sitemap lastmod is readable for blog pages", () => {
  for (const f of blogFiles) bot.sitemapLastmod(sitemap, `blog/${f}`);
  return `${blogFiles.length} pages`;
});

check("blog pages parse (plainText / refresh anchors)", () => {
  for (const f of blogFiles) {
    const html = fs.readFileSync(path.join(ROOT, "blog", f), "utf8");
    bot.plainText(html);
    bot.hasRefreshAnchors(html);
    if (!/<main[^>]*>[\s\S]*?<\/main>/.test(html)) throw new Error(`blog/${f}: no <main> block`);
    if (!/<title>.+<\/title>/.test(html)) throw new Error(`blog/${f}: no <title>`);
  }
  return `${blogFiles.length} pages`;
});

if (failures.length) {
  console.error(`\n${failures.length} check(s) failed - this change would break the blog bot.`);
  process.exit(1);
}
console.log("\nBlog bot can read the site.");
