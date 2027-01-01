// Creates a NEW free-tool page (tools/<slug>.html) from scripts/tools/pages/<slug>.mjs.
// The live tools/*.html files are the source of truth: once a page exists, edit the HTML directly.
// Existing pages are never overwritten. The older files in pages/ are only the first draft of each page.
// Each page module exports default { slug, title, desc, eyebrow, h1, intro, tool, article, faq, cta, style?, head?, script? }.
// Run: node scripts/tools/build.mjs   (safe to re-run; it skips every page that already exists)
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "../..");
const OUT = path.join(ROOT, "tools");
const SITE = "https://al-systems.co.il";

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
const waLink = (text) => "https://wa.me/972509143496?text=" + encodeURIComponent(text);
const CHECK = '<svg viewBox="0 0 24 24" fill="none" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 5v14M5 12h14"/></svg>';

function faqJson(faq) {
  return JSON.stringify({
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faq.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })),
  }, null, 2);
}

function appJson(p, url) {
  return JSON.stringify({
    "@context": "https://schema.org",
    "@type": "WebApplication",
    name: p.appName || p.h1,
    url,
    applicationCategory: "BusinessApplication",
    operatingSystem: "Any",
    inLanguage: "he",
    isAccessibleForFree: true,
    offers: { "@type": "Offer", price: "0", priceCurrency: "ILS" },
    provider: { "@type": "Organization", name: "A.L Systems", url: SITE + "/" },
  }, null, 2);
}

function breadcrumbJson(p, url) {
  const items = [
    { "@type": "ListItem", position: 1, name: "A.L Systems", item: SITE + "/" },
    { "@type": "ListItem", position: 2, name: "כלים חינמיים לעסקים", item: SITE + "/tools/" },
  ];
  if (p.slug !== "index") items.push({ "@type": "ListItem", position: 3, name: p.appName || p.h1, item: url });
  return JSON.stringify({ "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: items }, null, 2);
}

function page(p) {
  const file = p.slug === "index" ? "index.html" : p.slug + ".html";
  const url = SITE + "/tools/" + (p.slug === "index" ? "" : file);
  const ogImage = SITE + "/assets/og/tools-" + p.slug + ".png";
  const faq = p.faq || [];
  const cta = p.cta;
  return `<!DOCTYPE html>
<html lang="he" dir="rtl">
<head>
<!-- Google tag (gtag.js) -->
<script>(function(){var done=false,ev=['scroll','pointerdown','keydown','touchstart','mousemove'];function go(){if(done)return;done=true;ev.forEach(function(e){removeEventListener(e,go,true)});var s=document.createElement('script');s.async=true;s.src='https://www.googletagmanager.com/gtag/js?id=G-KERKL716HL';document.head.appendChild(s);}ev.forEach(function(e){addEventListener(e,go,{capture:true,passive:true,once:true})});addEventListener('load',function(){setTimeout(go,10000)});})();</script>
<script>
  window.dataLayer = window.dataLayer || [];
  function gtag(){dataLayer.push(arguments);}
  gtag('consent', 'default', {
    'analytics_storage': (localStorage.getItem('al_cookie_consent') === 'granted') ? 'granted' : 'denied',
    'ad_storage': 'denied'
  });
  gtag('js', new Date());
  gtag('config', 'G-KERKL716HL');
</script>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${esc(p.title)}</title>
<meta name="description" content="${esc(p.desc)}">
<link rel="canonical" href="${url}">
<meta property="og:type" content="website">
<meta property="og:locale" content="he_IL">
<meta property="og:site_name" content="A.L Systems">
<meta property="og:title" content="${esc(p.title)}">
<meta property="og:description" content="${esc(p.desc)}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${ogImage}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(p.title)}">
<meta name="twitter:description" content="${esc(p.desc)}">
<meta name="twitter:image" content="${ogImage}">
<link rel="icon" href="../assets/logo-mark-transparent.png">
<link rel="preload" href="../assets/fonts/frank-ruhl-libre-hebrew.woff2" as="font" type="font/woff2" crossorigin><link rel="preload" href="../assets/fonts/assistant-hebrew.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="../css/style.css?v=13">
<link rel="preload" href="../assets/fonts/heebo-hebrew.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="../css/bold.css?v=15">
<link rel="stylesheet" href="tools.css?v=3">
${p.slug === "index" ? "" : `<script type="application/ld+json">\n${appJson(p, url)}\n</script>\n`}<script type="application/ld+json">
${breadcrumbJson(p, url)}
</script>
${faq.length ? `<script type="application/ld+json">\n${faqJson(faq)}\n</script>\n` : ""}${p.head || ""}${p.style ? `<style>\n${p.style.trim()}\n</style>\n` : ""}</head>
<body class="v2 tl-page" data-tool="${p.slug}">

<header class="site-header">
  <div class="container nav">
    <a href="../index.html" class="brand">
      <img src="../assets/logo-mark-transparent.png" alt="A.L Systems">
      <span class="brand-text">
        <strong>A.L Systems</strong>
        <span>מערכות AI לעסקים</span>
      </span>
    </a>
    <ul class="nav-links">
      <li><a href="../index.html">בית</a></li>
      <li><a href="../systems.html">מערכות</a></li>
      <li><a href="./"${p.slug === "index" ? ' class="active"' : ""}>כלים חינמיים</a></li>
      <li><a href="../blog.html">בלוג</a></li>
      <li><a href="../about.html">אודות</a></li>
      <li><a href="../contact.html">צור קשר</a></li>
    </ul>
    <div class="nav-cta">
      <a class="nav-phone" href="tel:0509143496">
        <svg viewBox="0 0 24 24" fill="none" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 22 16.92z"/></svg>
        050-9143496
      </a>
      <a href="../contact.html" class="btn btn-gold">שיחת ייעוץ חינם</a>
    </div>
    <button class="nav-toggle" aria-label="תפריט" aria-expanded="false">
      <span></span><span></span><span></span>
    </button>
  </div>
</header>

<main>

  <section class="page-hero tl-hero">
    <canvas class="hero-canvas" aria-hidden="true"></canvas>
    <div class="container">
      <nav class="tl-crumbs" aria-label="פירורי לחם"><a href="../index.html">A.L Systems</a> › ${p.slug === "index" ? "<span>כלים חינמיים</span>" : `<a href="./">כלים חינמיים</a> › <span>${esc(p.appName || p.h1)}</span>`}</nav>
      <p class="eyebrow">${esc(p.eyebrow)}</p>
      <h1>${p.h1}</h1>
      <p>${p.intro}</p>
    </div>
  </section>

  <section class="tl-tool-section"${p.slug === "index" ? "" : ' data-clarity-mask="True"'}>
    <div class="container">
${p.tool}
    </div>
  </section>
${cta ? `
  <section class="tl-cta-section">
    <div class="container">
      <div class="demo-cta tl-cta">
        <p class="eyebrow">${esc(cta.eyebrow)}</p>
        <h3>${cta.title}</h3>
        <p>${cta.text}</p>
        <div class="demo-cta-actions">${cta.links.map((l, i) => `<a href="${l.href}" class="btn ${i === 0 ? "btn-gold" : "btn-ghost"}" data-cta="${esc(l.label)}">${l.label}</a>`).join(" ")} <a href="${waLink(cta.wa)}" target="_blank" rel="noopener" class="btn btn-ghost" data-cta="whatsapp">שאלות? בוואטסאפ</a></div>
      </div>
    </div>
  </section>
` : ""}${p.article ? `
  <section class="section-alt">
    <div class="container">
      <div class="article-body tl-article reveal">
${p.article}
      </div>
    </div>
  </section>
` : ""}${faq.length ? `
  <section>
    <div class="container">
      <div class="section-head reveal">
        <p class="eyebrow">שאלות נפוצות</p>
        <h2>${esc(p.faqTitle || "שאלות נפוצות")}</h2>
      </div>
      <div class="faq-list reveal">
${faq.map(([q, a], i) => `        <details class="faq-item"${i === 0 ? " open" : ""}>
          <summary>${esc(q)}
            <span class="faq-icon">${CHECK}</span>
          </summary>
          <p class="faq-answer">${esc(a)}</p>
        </details>`).join("\n")}
      </div>
    </div>
  </section>
` : ""}${p.slug === "index" ? "" : `
  <section class="section-alt">
    <div class="container">
      <div class="section-head reveal">
        <p class="eyebrow">עוד כלים</p>
        <h2>כלים חינמיים נוספים לעסק</h2>
      </div>
      <div class="tl-grid tl-grid-sm reveal">
${TOOL_CARDS.filter((c) => c.slug !== p.slug).map(card).join("\n")}
      </div>
    </div>
  </section>
`}
</main>

<div class="v2-sticky" aria-label="יצירת קשר מהירה">
  <a class="v2-sticky-call" href="tel:0509143496">050-9143496</a>
  <a class="btn btn-gold" href="../contact.html">שיחת ייעוץ חינם</a>
</div>

<footer class="site-footer">
  <div class="container">
    <div class="footer-grid">
      <div>
        <div class="footer-brand">
          <img src="../assets/logo-mark-transparent.png" alt="A.L">
          <strong>A.L Systems</strong>
        </div>
        <p style="color:rgba(251,248,242,0.65); font-size:0.92rem; max-width:32ch;">מערכות AI מותאמות אישית לעסקים - בנייה מותאמת אישית של כלי עבודה חכמים לעסקים. פועלים משדרות ומשרתים לקוחות בכל הארץ.</p>
      </div>
      <div>
        <h4>ניווט</h4>
        <ul class="footer-links">
          <li><a href="../index.html">בית</a></li>
          <li><a href="../systems.html">מערכות</a></li>
          <li><a href="../shift-scheduling-system.html">מערכת סידור עבודה</a></li>
          <li><a href="../ai-agent-for-business.html">סוכן AI לעסק</a></li>
          <li><a href="./">כלים חינמיים לעסקים</a></li>
          <li><a href="../blog.html">בלוג</a></li>
          <li><a href="../about.html">אודות</a></li>
          <li><a href="../contact.html">צור קשר</a></li>
        </ul>
      </div>
      <div>
        <h4>המוצרים שלנו</h4>
        <ul class="footer-links">
          <li><a href="https://stopzkor.co.il/" target="_blank" rel="noopener">StopZkor ↗</a></li>
          <li><a href="https://callio-ai.com/landing" target="_blank" rel="noopener">Callio ↗</a></li>
        </ul>
      </div>
      <div>
        <h4>יצירת קשר</h4>
        <ul class="footer-links">
          <li><a href="tel:0509143496">050-9143496</a></li>
          <li><a href="mailto:info@al-systems.co.il">info@al-systems.co.il</a></li>
        </ul>
      </div>
    </div>
    <div class="footer-bottom">
      <span>© 2026 A.L Systems · כל הזכויות שמורות</span>
      <div class="footer-legal"><a href="../privacy.html">מדיניות פרטיות</a><a href="../terms.html">תנאי שימוש</a><a href="../accessibility.html">הצהרת נגישות</a></div>
    </div>
  </div>
</footer>

<a class="wa-float" href="${waLink(p.waFloat || "היי, הגעתי מהכלים החינמיים באתר ואשמח לשמוע על מערכות לעסק")}" target="_blank" rel="noopener" aria-label="שיחה בוואטסאפ">
  <svg viewBox="0 0 24 24"><path d="M17.6 6.32A7.85 7.85 0 0 0 12.05 4c-4.38 0-7.94 3.56-7.94 7.94 0 1.4.37 2.76 1.06 3.96L4 20l4.2-1.1a7.9 7.9 0 0 0 3.85 1h.01c4.38 0 7.94-3.56 7.94-7.94 0-2.12-.83-4.11-2.4-5.64zm-5.55 12.2h-.01a6.6 6.6 0 0 1-3.36-.92l-.24-.14-2.5.65.67-2.44-.16-.25a6.55 6.55 0 0 1-1-3.48c0-3.63 2.96-6.59 6.6-6.59 1.76 0 3.42.69 4.66 1.93a6.55 6.55 0 0 1 1.93 4.67c0 3.63-2.96 6.57-6.59 6.57zm3.6-4.93c-.2-.1-1.17-.58-1.35-.64-.18-.07-.31-.1-.44.1-.13.2-.5.64-.62.77-.11.13-.23.14-.42.05a5.4 5.4 0 0 1-1.6-.99 6 6 0 0 1-1.1-1.37c-.12-.2 0-.3.09-.4.09-.1.2-.24.29-.36.1-.12.13-.2.2-.33.06-.13.03-.25-.02-.35-.05-.1-.44-1.06-.6-1.45-.16-.38-.32-.33-.44-.33h-.38c-.13 0-.34.05-.52.25-.18.2-.68.66-.68 1.62 0 .95.7 1.87.8 2 .1.13 1.37 2.1 3.33 2.94.46.2.83.32 1.11.41.47.15.9.13 1.24.08.38-.06 1.17-.48 1.33-.94.16-.46.16-.86.11-.94-.05-.08-.18-.13-.38-.23z"/></svg>
</a>

<script src="tools.js?v=3"></script>
${p.slug === "index" ? "" : '<script src="promo.js?v=1" defer></script>\n'}
${(p.scripts || []).map((src) => `<script src="${src}"></script>
`).join("")}${p.script ? `<script>\n${p.script.trim()}\n</script>\n` : ""}<script src="../js/main.js"></script>
<script src="../js/cookie-consent.js" defer></script>
</body>
</html>
`;
}

// Cards for the hub page and the "more tools" strip. Keep in sync with pages/.
export const TOOL_CARDS = [
  { slug: "quote-generator", name: "מחולל הצעת מחיר", text: "ממלאים פרטים ופריטים, ומקבלים הצעת מחיר מעוצבת ב-PDF עם הלוגו שלכם.", tag: "הצעת מחיר" },
  { slug: "merge-pdf", name: "איחוד קבצי PDF", text: "כמה קבצי PDF ותמונות לקובץ אחד, בסדר שתבחרו ועם בחירת עמודים.", tag: "PDF" },
  { slug: "pdf-editor", name: "עריכת PDF וחתימה", text: "כותבים על PDF, ממלאים טפסים ומוסיפים תאריך, סימון וחתימה ביד.", tag: "PDF" },
  { slug: "work-hours-calculator", name: "מחשבון שעות עבודה", text: "שעות כניסה ויציאה לכל יום, הפסקות, שעות נוספות 125% ו-150% ושכר משוער.", tag: "שכר" },
  { slug: "vat-calculator", name: "מחשבון מע\"מ", text: "הוספה והורדה של מע\"מ 18% בשנייה, כולל פירוט הסכום לפני ואחרי.", tag: "מע\"מ" },
  { slug: "split-pdf", name: "פיצול PDF", text: "הוצאת עמודים לקובץ חדש, מחיקת עמודים או קובץ נפרד לכל עמוד.", tag: "PDF" },
  { slug: "image-to-pdf", name: "המרת תמונה ל-PDF", text: "צילומים ותמונות JPG או PNG לקובץ PDF אחד, עמוד לכל תמונה.", tag: "PDF" },
  { slug: "pdf-to-image", name: "המרת PDF לתמונה", text: "כל עמוד ב-PDF הופך לתמונת JPG או PNG, אחת או כולן ב-ZIP.", tag: "PDF" },
  { slug: "digital-business-card", name: "כרטיס ביקור דיגיטלי", text: "כרטיס עם חיוג, וואטסאפ, ניווט ושמירה באנשי הקשר, בקישור ובקוד QR.", tag: "כרטיס ביקור" },
  { slug: "barcode-generator", name: "מחולל ברקודים", text: "ברקוד EAN-13, CODE128 או QR כתמונה, או דף מדבקות מרשימה שלמה.", tag: "ברקוד" },
  { slug: "whatsapp-link-generator", name: "מחולל קישור לוואטסאפ + QR", text: "קישור שפותח צ'אט עם העסק, עם הודעה מוכנה, וקוד QR להדפסה.", tag: "וואטסאפ" },
];

function card(c) {
  return `        <a class="tl-card-link" href="${c.slug}.html">
          <span class="tl-tag">${c.tag}</span>
          <h3>${c.name}</h3>
          <p>${c.text}</p>
          <span class="blog-read">לכלי ←</span>
        </a>`;
}
export { card };

// Header, footer and asset versions (tools.css?v=N) come from a live tool page, so a new page matches the site.
function withLiveShell(html) {
  const live = fs.readFileSync(path.join(OUT, "vat-calculator.html"), "utf8").replace(/\r\n/g, "\n");
  for (const re of [/<header class="site-header">[\s\S]*?<\/header>/, /<footer class="site-footer">[\s\S]*?<\/footer>/]) {
    const block = live.match(re)?.[0];
    if (!block || !re.test(html)) throw new Error("shell block not found: " + re);
    html = html.replace(re, () => block);
  }
  const versions = new Map([...live.matchAll(/(?:href|src)="([^"?]+)\?v=(\d+)"/g)].map((m) => [m[1], m[2]]));
  return html.replace(/((?:href|src)=")([^"?]+)(?:\?v=\d+)?"/g, (all, attr, file) => versions.has(file) ? `${attr}${file}?v=${versions.get(file)}"` : all);
}

const pagesDir = path.join(HERE, "pages");
const files = fs.readdirSync(pagesDir).filter((f) => f.endsWith(".mjs")).sort();
for (const f of files) {
  const name = path.basename(f, ".mjs") + ".html";
  if (fs.existsSync(path.join(OUT, name))) { console.log("skip (already live, edit the HTML):", "tools/" + name); continue; }
  const mod = await import(pathToFileURL(path.join(pagesDir, f)).href);
  const p = mod.default;
  if (p.tool) p.tool = p.tool.replace("{{CARDS}}", TOOL_CARDS.map(card).join("\n"));
  const html = withLiveShell(page(p));
  const out = path.join(OUT, p.slug === "index" ? "index.html" : p.slug + ".html");
  // "wx" fails if the file exists, so a slug that differs from its file name can't overwrite a page either.
  fs.writeFileSync(out, html.replace(/\r\n/g, "\n"), { flag: "wx" });
  console.log("wrote", path.relative(ROOT, out), (html.length / 1024).toFixed(1) + "KB");
}
