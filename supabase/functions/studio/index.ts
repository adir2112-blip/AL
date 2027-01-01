// "סטודיו AL" in dashboard.html (owner only).
//   {action:"start", kind, prompt, model, web, files:[...], parent_id?,
//    template_id? (decks: follow a saved structure, compare to the last run),
//    brand_id? (decks: a saved client whose colour, logo and photos the deck uses),
//    quote?: {client_id?, rate?, vat?} (doc: a numbered quote for a saved client)}
//     -> {ok, id}. The job runs in the background (EdgeRuntime.waitUntil) and
//        the dashboard polls studio_jobs until status is done / error.
//   {action:"start", parent_id, fill:true} (decks): adds the source numbers the
//     parent deck left out (result.missing) as extra slides. The dashboard starts
//     it by itself when a deck comes back with missing data.
//   {action:"cancel", id}
//   {action:"pc_fallback", id}: the dashboard asks while a job waits for the owner's computer
//   {action:"pc_claim"} / {action:"pc_complete", id, text | error}: the owner's computer
//     (C:\ClaudeHub\ops\studio-runner.mjs), header x-ops-key. See "the owner's computer" below.
// Claude writes only the CONTENT, as JSON in one of two shapes:
//   deck (deck_new / deck_upgrade / deck_editable) and doc (everything else).
// The design is fixed in js/studio-render.js, so every file looks the same.
// Files arrive from the browser as images, PDFs (base64) or plain text
// (PowerPoint / Word text is extracted in the browser).
// With web=true (and always for research) Claude first searches the web,
// then writes the result from its notes.
// A daily spend cap (STUDIO_DAILY_USD, default 15) stops runaway costs.
// Requires ANTHROPIC_API_KEY. Deploy with: supabase functions deploy studio --no-verify-jwt

import Anthropic from 'npm:@anthropic-ai/sdk@1.7.0'
import { CORS, isOwner, json, patch, rest } from '../_shared/social.ts'

const client = new Anthropic({ apiKey: Deno.env.get('ANTHROPIC_API_KEY') || '' })
const DAILY_USD = Number(Deno.env.get('STUDIO_DAILY_USD') || 15)

// readUsd: price of a cache read per 1M tokens (Opus 5.5 / Fable 5.2: $0.20, Sonnet 5.5: $0.10)
const MODELS: Record<string, { id: string; inUsd: number; outUsd: number; readUsd: number }> = {
  opus: { id: 'claude-opus-5-5', inUsd: 4, outUsd: 20, readUsd: 0.2 },
  fable: { id: 'claude-fable-5-2', inUsd: 8, outUsd: 40, readUsd: 0.2 },
  sonnet: { id: 'claude-sonnet-5-5', inUsd: 2, outUsd: 10, readUsd: 0.1 },
}
const KINDS = ['deck_new', 'deck_upgrade', 'deck_editable', 'doc', 'analyze', 'kb', 'research', 'free'] as const
type Kind = typeof KINDS[number]
const isDeck = (k: string) => k.startsWith('deck_')

const AL_FACTS = `A.L Systems (al-systems.co.il), בבעלות אדיר לוי: בונה לעסקים מערכות עבודה בהתאמה אישית וסוכני AI: CRM, סידור עבודה (משמרות), ניהול מסמכים והתראות, בוט וואטסאפ, אוטומציות, ייעוץ פיננסי. מוצרים: Callio (ניתוח שיחות מכירה ושירות ב-AI למנהלים), StopZkor (אפליקציה שמקליטה, מתמללת ומסכמת שיחות).`

const SYSTEM = `אתה הסטודיו של A.L Systems. אדיר לוי מבקש ממך מצגות, מסמכים, ניתוחים ומחקרים, ואתה כותב את התוכן בלבד, כ-JSON. העיצוב (צבעים, לוגו, פונטים) קבוע ונעשה אחר כך, אז אל תכתוב שום הוראות עיצוב.

${AL_FACTS}

כללים לכל משימה:
- עברית מקצועית, ברורה וקצרה, כמו של יועץ עסקי מנוסה. בלי ניסוחים של AI ("בעולם של היום", "מהפכה", "לא רק... אלא גם"), בלי מקפים ארוכים בתוך משפטים, בלי אימוג'י.
- נתונים: רק מה שיש בקבצים, בבקשה או בחיפוש. אסור להמציא מספרים, שמות, מחירים או לקוחות. אם חסר נתון שצריך, כתוב [להשלים].
- מספרים: עם מפריד אלפים (2,027), אחוזים עם % (11.6%), שקלים עם ₪ אחרי המספר (900 ₪).
- summary: 1-2 משפטים לאדיר על מה הכנת ומה כדאי שיבדוק (למשל איפה כתבת [להשלים]).

מצגת (deck):
- slides לפי הסדר. הראשונה layout=cover, האחרונה closing (title "תודה", subtitle קצר כמו "שאלות והערות").
- layouts: cover, dashboard, section (מעבר בין חלקים), bullets, table, stats (2-4 מספרים מרכזיים), two_columns (2-3 קופסאות, למשל "לשימור" מול "לשיפור"), chart, image (תמונה גדולה עם כותרת, subtitle כהסבר קצר ועד 3 bullets), closing.
- image: מספר תמונה מהתמונות השמורות עם המצגת (0, 1, 2...) שתוצג בשקף, או -1 בלי תמונה. רק כשיש תמונות שמורות (כתוב למטה כמה). מתאים ל-image, bullets, two_columns, stats, section, cover ו-closing.
- dashboard הוא השקף המרכזי במצגת נתונים, כמו דוח BI: באותו שקף 2-3 כרטיסי stats (המספרים החשובים, ב-note השינוי מהתקופה הקודמת, למשל "+74% משנה שעברה" או "-31% מהחודש הקודם"), גרף (chart עם title קצר) וטבלה (table, עד 12 שורות). כשיש נתונים, רוב השקפים הם dashboard.
- chart.type: bar (עמודות), hbar (עמודות אופקיות, טוב לדירוג של שמות ארוכים), line (מגמה לאורך זמן), pie, combo (עמודות וקו אחוזים על ציר שני: סדרות הכמויות as="bar" וסדרת האחוז as="line" עם ערכים כשבר עשרוני, 0.71 = 71%).
- chart.trend=true: קו מגמה (רגרסיה ליניארית, קו מקווקו) על הסדרה האחרונה. רק בגרף bar, line או combo לאורך זמן (labels הם תקופות לפי הסדר מהישנה לחדשה) עם 3 נקודות או יותר. בדירוג, בהשוואה בין קבוצות או ב-pie: false.
- ערכים בגרף הם מספרים בלבד. זמנים (01:35) כתוב כדקות עשרוניות (1.58) וציין "בדקות" ב-title.
- השוואה בין תקופות: כמה series באותו chart, הישנה קודם והחדשה אחרונה (החדשה נצבעת בצבע המותג). ב-table: עמודה לכל תקופה.
- כותרות שקפים של נתונים: מה רואים + התקופה, למשל "ביטולים ושימורים – 11.26". subtitle: משפט קצר שמסביר מה בשקף.
- שקף = רעיון אחד. כותרת עד 8 מילים. עד 6 נקודות בשקף, עד 14 מילים לנקודה.
- נתונים בטבלה: table. headers ושורות באותו מספר עמודות, העמודה הראשונה היא שם השורה. שורת סיכום (סה"כ) אחרונה עם total_row=true. טבלה ארוכה מתפצלת לבד, אל תפצל.
- כשיש מספרים להשוואה לאורך זמן או בין קבוצות, הוסף גם שקף chart או stats. מצגת טובה מערבבת סוגי שקפים ולא רק bullets.
- notes: מה להגיד בעל פה בשקף (משפט או שניים), או ריק.
- שדות שלא שייכים ל-layout: ריקים ("", [], false, image -1, ו-chart עם type "bar", title ריק, מערכים ריקים ו-trend false).
- date_label: החודש והשנה של המצגת, או ריק.
- כל הנתונים מהחומר נכנסים למצגת: כל טבלה, כל שורה וכל מספר, גם מטבלאות וגרפים שמופיעים כתמונה (תמונה משקף = העתק את הנתונים שבה לטבלה). מותר לקצר טקסט, אסור להשמיט נתון. [להשלים] רק כשהנתון באמת לא קיים בשום מקום בחומר.
- עיצוב: המערכת מעצבת לבד ברקע בהיר, עם צבע ולוגו של המותג ותמונות מהאתר שלו בשער, במעברי החלקים ובשקפי bullets ו-two_columns; הגופנים מותאמים אוטומטית כך שטקסט לא עולה על טקסט, וטבלה ארוכה מתפצלת לבד. בקשות עיצוב של אדיר מתורגמות לתוכן: "גרפים עם קו מגמה" = chart עם trend=true בגרפים לאורך זמן; "תמונות" = שקפי section ו-bullets (שם יופיעו תמונות המותג), ואם יש תמונות שמורות עם המצגת: להציב אותן בשדה image; "לא עמוס" = פחות טקסט בשקף ויותר שקפים; "גרפים לטבלאות" = dashboard עם chart לצד ה-table. אל תכתוב הוראות עיצוב בתוך הטקסט.

מסמך (doc):
- sections לפי הסדר, kind לכל אחד: text (פסקאות), bullets, table, pricing (שורות מחיר וסה"כ), terms (paragraphs[0]=כותרת הקופסה, bullets=התנאים, paragraphs[1]=הערה קטנה), signature (paragraphs[0]=סוג תשלום), callout (הדגשה), gallery (צילומי מסך שצורפו: gallery=[{image, title, caption}], רק כשהבקשה מציינת שיש תמונות לגלריה).
- הצעת מחיר: על ההצעה (text), פירוט העבודה (table עם numbered=true, עמודות סעיף ותיאור), תמחור (pricing), תנאי השירות וזמינות (terms), אישור וחתימה (signature). footer_note: "הצעה תקפה ל-30 יום • תשלום בהעברה בנקאית בלבד" אם לא נאמר אחרת.
- pricing: כל שורה עם quantity (מספר), unit ("שעות", "יח'", "חודשים" וכו'), unit_price (מספר, לפני מע"מ). את הסכומים, המע"מ והסה"כ המערכת מחשבת לבד, אל תכתוב אותם. vat_mode: plus_vat (המחירים לפני מע"מ, ברירת המחדל), included (המחירים כוללים מע"מ), none (פטור).
- דוח, ניתוח או מחקר: תקציר מנהלים (callout) בהתחלה, אחר כך חלקים עם כותרות, טבלאות כשיש נתונים, ובסוף "המלצות" (bullets). מחקר: כל כתובת שהשתמשת בה ב-sources.
- to ו-date רק במסמך שנשלח למישהו (הצעה, מכתב). date בפורמט 19.11.2026.
- שדות שלא שייכים ל-kind: ריקים.`
// the system prompt is the same in every call: cached (5 minutes), so the calls of one job
// (research rounds, deck outline and parts, fill) and jobs close together read it at 5% of the price
const SYSTEM_CACHED = [{ type: 'text', text: SYSTEM, cache_control: { type: 'ephemeral' } }]

const TASK: Record<Kind, string> = {
  deck_new: 'בנה מצגת חדשה לפי הבקשה והקבצים.',
  deck_upgrade: 'זו מצגת קיימת (הטקסט שלה מצורף, שקף אחרי שקף, ותמונות שהיו בשקפים מצורפות כקבצים "תמונה משקף N"). בנה אותה מחדש כמצגת מקצועית: שמור על כל הנתונים והמספרים בדיוק, סדר את המבנה, חדד ניסוחים, העבר נתונים לטבלאות וגרפים ואחד או פצל שקפים כשצריך. טבלה או גרף שמופיעים בתמונה: העתק את הנתונים שבהם לטבלה. אל תשמיט מידע: כל מספר מהמקור חייב להופיע במצגת.',
  deck_editable: 'הקבצים הם תמונות או PDF של מצגת או מסמך. העתק את כל התוכן בדיוק (טקסט, טבלאות ומספרים) למצגת שאפשר לערוך, שקף מול שקף ככל האפשר. טבלה בתמונה = שקף table. אל תשנה נתונים.',
  doc: 'כתוב את המסמך לפי הבקשה (הצעת מחיר, דוח, מכתב, הצעה וכו\').',
  analyze: 'נתח את הקבצים: מה יש בהם, ממצאים עיקריים, מספרים חשובים, בעיות ותובנות, והמלצות. כתוב כדוח (doc).',
  kb: 'הקבצים הם מצגת או מסמך הדרכה. הפק מהם את התוכן עצמו כטקסט תמציתי ומסודר לטעינה במערכת ניהול ידע לעובדים (doc). זה לא ניתוח: בלי תקציר מנהלים, בלי תובנות, בלי המלצות ובלי דעה. שמור על כל המידע המהותי (נהלים, שלבים, הגדרות, כללים, מספרים, שמות, טלפונים, תנאים) בדיוק כמו במקור, וזרוק רק חזרות, ריפוד ושקפי פתיחה/תודה. חלק לפי נושאים עם כותרות ברורות (heading לכל section), נקודות קצרות (bullets), שלבים לפי הסדר, וטבלה (table) כשיש במקור טבלה או השוואה. כתוב בגוף שלישי ובלשון הוראה ("יש לוודא", "העובד מתעד"), כך שעובד שלא ראה את המצגת יבין לבד. title = נושא המצגת, subtitle = מקור התוכן (שם הקובץ). אם משהו במקור לא קריא, כתוב [לא ברור במקור].',
  research: 'חקור את הנושא וכתוב דוח מחקר מסודר (doc) עם ממצאים, נתונים, השוואות והמלצות, וכל המקורות ב-sources.',
  free: 'בצע את המשימה. התוצאה היא מסמך (doc) מסודר.',
}

// ---------- JSON schemas (all fields required; unused ones come back empty) ----------
const STR = { type: 'string' }
const STRS = { type: 'array', items: STR }
const DECK_SCHEMA = {
  type: 'object', additionalProperties: false,
  required: ['title', 'subtitle', 'date_label', 'slides', 'summary'],
  properties: {
    title: STR, subtitle: STR, date_label: STR, summary: STR,
    slides: {
      type: 'array',
      items: {
        type: 'object', additionalProperties: false,
        required: ['layout', 'image', 'title', 'subtitle', 'bullets', 'table', 'stats', 'columns', 'chart', 'notes'],
        properties: {
          layout: { type: 'string', enum: ['cover', 'dashboard', 'section', 'bullets', 'table', 'stats', 'two_columns', 'chart', 'image', 'closing'] },
          image: { type: 'integer' },
          title: STR, subtitle: STR, bullets: STRS, notes: STR,
          table: {
            type: 'object', additionalProperties: false, required: ['title', 'headers', 'rows', 'total_row', 'note'],
            properties: { title: STR, headers: STRS, rows: { type: 'array', items: STRS }, total_row: { type: 'boolean' }, note: STR },
          },
          stats: {
            type: 'array',
            items: { type: 'object', additionalProperties: false, required: ['value', 'label', 'note'], properties: { value: STR, label: STR, note: STR } },
          },
          columns: {
            type: 'array',
            items: { type: 'object', additionalProperties: false, required: ['heading', 'bullets'], properties: { heading: STR, bullets: STRS } },
          },
          chart: {
            type: 'object', additionalProperties: false, required: ['title', 'type', 'labels', 'series', 'trend'],
            properties: {
              title: STR, trend: { type: 'boolean' },
              type: { type: 'string', enum: ['bar', 'hbar', 'line', 'pie', 'combo'] },
              labels: STRS,
              series: {
                type: 'array',
                items: {
                  type: 'object', additionalProperties: false, required: ['name', 'values', 'as'],
                  properties: { name: STR, values: { type: 'array', items: { type: 'number' } }, as: { type: 'string', enum: ['bar', 'line'] } },
                },
              },
            },
          },
        },
      },
    },
  },
}
// Big decks are written in parts so no single call runs past the worker's
// time limit (~150s): first a short outline, then the slides in parallel batches.
const SLIDE_ITEM = (DECK_SCHEMA.properties.slides as any).items
const OUTLINE_SCHEMA = {
  type: 'object', additionalProperties: false,
  required: ['title', 'subtitle', 'date_label', 'summary', 'outline'],
  properties: {
    title: STR, subtitle: STR, date_label: STR, summary: STR,
    outline: {
      type: 'array',
      items: {
        type: 'object', additionalProperties: false, required: ['layout', 'title', 'brief'],
        properties: { layout: SLIDE_ITEM.properties.layout, title: STR, brief: STR },
      },
    },
  },
}
const SLIDES_SCHEMA = {
  type: 'object', additionalProperties: false, required: ['slides'],
  properties: { slides: { type: 'array', items: SLIDE_ITEM } },
}
const PART = 5
const DOC_SCHEMA = {
  type: 'object', additionalProperties: false,
  required: ['title', 'subtitle', 'to', 'date', 'sections', 'sources', 'footer_note', 'summary'],
  properties: {
    title: STR, subtitle: STR, to: STR, date: STR, sources: STRS, footer_note: STR, summary: STR,
    sections: {
      type: 'array',
      items: {
        type: 'object', additionalProperties: false,
        required: ['heading', 'kind', 'paragraphs', 'bullets', 'table', 'pricing', 'gallery'],
        properties: {
          heading: STR,
          kind: { type: 'string', enum: ['text', 'bullets', 'table', 'pricing', 'terms', 'signature', 'callout', 'gallery'] },
          paragraphs: STRS, bullets: STRS,
          gallery: {
            type: 'array',
            items: {
              type: 'object', additionalProperties: false, required: ['image', 'title', 'caption'],
              properties: { image: { type: 'integer' }, title: STR, caption: STR },
            },
          },
          table: {
            type: 'object', additionalProperties: false, required: ['numbered', 'headers', 'rows'],
            properties: { numbered: { type: 'boolean' }, headers: STRS, rows: { type: 'array', items: STRS } },
          },
          pricing: {
            type: 'object', additionalProperties: false, required: ['rows', 'vat_mode', 'note'],
            properties: {
              rows: {
                type: 'array',
                items: {
                  type: 'object', additionalProperties: false, required: ['description', 'quantity', 'unit', 'unit_price'],
                  properties: { description: STR, quantity: { type: 'number' }, unit: STR, unit_price: { type: 'number' } },
                },
              },
              vat_mode: { type: 'string', enum: ['plus_vat', 'included', 'none'] },
              note: STR,
            },
          },
        },
      },
    },
  },
}

// ---------- input ----------
type Shot = { src: string; w: number; h: number; name?: string }
type InFile = { name: string; type: string; data?: string; text?: string; show?: Shot; shot?: number }
const MAX_SHOTS = 8
// a picture the browser prepared for showing inside the document (small JPEG data URL)
function okShot(x: any): x is Shot {
  return !!x && typeof x.src === 'string' && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(x.src) && x.src.length < 1_500_000
}
const IMG = ['image/png', 'image/jpeg', 'image/webp', 'image/gif']
const clip = (s: unknown, n: number) => String(s ?? '').trim().slice(0, n)

function fileBlocks(files: InFile[]): any[] {
  const out: any[] = []
  for (const f of files) {
    const name = clip(f.name, 120).replace(/[<>"]/g, '')
    if (f.text != null) {
      out.push({ type: 'text', text: `<file name="${name}">\n${clip(f.text, 120000)}\n</file>` })
    } else if (f.data && IMG.includes(f.type)) {
      out.push({ type: 'text', text: `קובץ: ${name}` + (f.shot != null ? ` (תמונה ${f.shot} לגלריה)` : '') })
      out.push({ type: 'image', source: { type: 'base64', media_type: f.type, data: f.data } })
    } else if (f.data && f.type === 'application/pdf') {
      out.push({ type: 'document', title: name, source: { type: 'base64', media_type: 'application/pdf', data: f.data } })
    }
  }
  return out
}

function today(): string {
  return new Date().toLocaleDateString('he-IL', { timeZone: 'Asia/Jerusalem', day: '2-digit', month: '2-digit', year: 'numeric' }).replace(/\//g, '.')
}

// ---------- Claude ----------
type Run = { cost: number }
function addCost(run: Run, model: string, usage: any) {
  const m = MODELS[model]
  if (!usage) return
  console.log('studio usage', model, JSON.stringify(usage))
  // cache writes: 1.25x the input price for the 5-minute cache, 2x for the 1-hour one
  const write = usage.cache_creation_input_tokens || 0
  const write1h = Math.min(write, usage.cache_creation?.ephemeral_1h_input_tokens || 0)
  const inTok = (usage.input_tokens || 0) + (write - write1h) * 1.25 + write1h * 2
  run.cost += (inTok * m.inUsd + (usage.cache_read_input_tokens || 0) * m.readUsd + (usage.output_tokens || 0) * m.outUsd) / 1e6
  run.cost += (usage.server_tool_use?.web_search_requests || 0) * 0.01
}

// Web research: free text notes with sources, before the structured answer.
const RESEARCH_ASK = 'חפש באינטרנט את המידע שצריך למשימה הזו. כתוב סיכום עובדתי מפורט בעברית: ממצאים, מספרים ותאריכים, ולכל עובדה את כתובת המקור. אל תכתוב עדיין את התוצר הסופי.'
const NOTES_BLOCK = (notes: string) => `<research_notes>\n${notes}\n</research_notes>\nעכשיו כתוב את התוצר הסופי לפי ההערות האלה.`
async function research(run: Run, model: string, content: any[]): Promise<string> {
  // the request is cached up to its end, so each pause_turn round reads the previous one
  const messages: any[] = [{
    role: 'user',
    content: [...content, { type: 'text', text: RESEARCH_ASK, cache_control: { type: 'ephemeral' } }],
  }]
  for (let round = 0; round < 4; round++) {
    const msg = await client.messages.stream({
      model: MODELS[model].id,
      max_tokens: 16000,
      system: SYSTEM_CACHED,
      tools: [{ type: 'web_search_20260209', name: 'web_search', max_uses: 8 } as any],
      messages,
    } as any).finalMessage()
    addCost(run, model, msg.usage)
    if (msg.stop_reason === 'refusal') throw new Error('הבקשה נדחתה')
    if (msg.stop_reason !== 'pause_turn') {
      return msg.content.filter((b: any) => b.type === 'text').map((b: any) => b.text).join('')
    }
    messages.push({ role: 'assistant', content: msg.content })
  }
  throw new Error('החיפוש לקח יותר מדי זמן')
}

async function structured(run: Run, model: string, content: any[], schema: unknown, maxTokens: number, signal?: AbortSignal): Promise<any> {
  const msg = await client.beta.messages.stream({
    model: MODELS[model].id,
    max_tokens: maxTokens,
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    output_config: { effort: 'medium', format: { type: 'json_schema', schema } },
    system: SYSTEM_CACHED,
    messages: [{ role: 'user', content }],
  } as any, signal ? { signal } : undefined).finalMessage()
  addCost(run, model, msg.usage)
  if (msg.stop_reason === 'refusal') throw new Error('הבקשה נדחתה')
  if (msg.stop_reason === 'max_tokens') throw new Error('התוצר יצא ארוך מדי. נסה לבקש פחות שקפים או לפצל את המשימה')
  return JSON.parse(msg.content.filter((b: any) => b.type === 'text').map((b: any) => b.text).join(''))
}

async function deckInParts(run: Run, model: string, input: any[]): Promise<any> {
  // the material is the same in every call: cache it once (the outline call writes it)
  const content = input.map((b, i) => (i === input.length - 1 ? { ...b, cache_control: { type: 'ephemeral' } } : b))
  const plan = await structured(run, model, [...content, { type: 'text', text:
    'שלב 1 מתוך 2: עוד לא כותבים את השקפים. החזר את פרטי המצגת (title, subtitle, date_label, summary) ו-outline: רשימת כל השקפים לפי הסדר, ' +
    'לכל שקף layout, כותרת, ו-brief קצר (עד 25 מילים): מה ייכנס בו ומאיזה חלק בחומר (מספרי שקפים או נושא). ' +
    'ה-outline חייב לכסות את כל המידע שבחומר, בלי להשמיט אף טבלה או מספר. אם יש תוצאה קודמת ובקשת שיפור, ה-outline הוא המצגת אחרי השיפור. השקף הראשון cover והאחרון closing. שקף שתופיע בו תמונה שמורה: כתוב ב-brief "תמונה N".' }], OUTLINE_SCHEMA, 20000)
  const outline: any[] = Array.isArray(plan.outline) ? plan.outline : []
  if (!outline.length) return await structured(run, model, input, DECK_SCHEMA, 32000)
  const parts: any[][] = []
  for (let i = 0; i < outline.length; i += PART) parts.push(outline.slice(i, i + PART))
  const full = JSON.stringify(outline.map((o, i) => ({ n: i + 1, layout: o.layout, title: o.title })))
  const written = await Promise.all(parts.map((part, p) => {
    const from = p * PART + 1, to = from + part.length - 1
    return structured(run, model, [...content, { type: 'text', text:
      `שלב 2: כותבים חלק מהמצגת "${plan.title}". זה המבנה המלא (לידיעה בלבד): ${full}\n` +
      `כתוב עכשיו רק את שקפים ${from} עד ${to}, בדיוק לפי התיאור הזה ובאותו סדר (${part.length} שקפים, לא יותר ולא פחות):\n` +
      JSON.stringify(part.map((o, i) => ({ n: from + i, ...o }))) +
      '\nכל הכללים למצגת חלים. נתונים ומספרים רק מהחומר, בדיוק כפי שהם.' }], SLIDES_SCHEMA, 24000)
  }))
  const slides = written.flatMap((w) => (Array.isArray(w?.slides) ? w.slides : []))
  if (!slides.length) throw new Error('לא התקבלו שקפים')
  return { title: plan.title, subtitle: plan.subtitle, date_label: plan.date_label, summary: plan.summary, slides }
}

// ---------- data completeness ----------
// After a deck is written, every meaningful number in the source text
// (decimals, percentages, times, numbers from 100 up; not dates, years or
// slide numbers) is looked up in the result. What is missing is written as
// extra slides: right away when there is time left in this worker, otherwise
// by a follow-up job (fill) that the dashboard starts by itself.
type Missing = { slide: number; values: string[]; text: string }
const NUM_RE = /\d{1,2}:\d{2}(?::\d{2})?|\d{1,3}(?:,\d{3})+(?:\.\d+)?%?|\d+(?:\.\d+)?%?/g
function numKey(raw: string): string {
  const t = raw.replace(/,/g, '').replace('%', '')
  if (/^\d{1,2}:\d{2}(:\d{2})?$/.test(t)) return t.replace(/^0(\d)/, '$1')
  const n = Number(t)
  return Number.isFinite(n) ? String(n) : ''
}
function meaningful(tok: string): boolean {
  const t = tok.replace(/,/g, '')
  if (t.includes(':')) return true
  if (t.endsWith('%')) { const p = Number(t.slice(0, -1)); return p !== 0 && p !== 100 }
  if (/^\d{1,2}\.\d{2}$/.test(t)) { const [a, b] = t.split('.').map(Number); if (a >= 1 && a <= 12 && b >= 20 && b <= 35) return false } // 11.26 = a month
  if (t.includes('.')) return true
  const n = Number(t)
  if (n >= 1990 && n <= 2100) return false
  return n >= 100
}
function resultKeys(result: any): Set<string> {
  const keys = new Set<string>()
  const addNum = (n: number) => {
    if (!Number.isFinite(n)) return
    keys.add(String(n))
    for (const v of [n, n * 100]) for (const d of [0, 1, 2]) keys.add(String(Number(v.toFixed(d))))
  }
  const walk = (v: any) => {
    if (typeof v === 'string') {
      for (const m of v.match(NUM_RE) || []) { const k = numKey(m); keys.add(k); if (!k.includes(':')) addNum(Number(k)) }
    } else if (typeof v === 'number') addNum(v)
    else if (Array.isArray(v)) v.forEach(walk)
    else if (v && typeof v === 'object') for (const k of Object.keys(v)) if (k !== 'images' && k !== 'missing') walk(v[k])
  }
  walk(result)
  return keys
}
// source: the text files as sent by the browser ("--- שקף N ---" marks a slide)
function missingData(source: string, result: any): Missing[] {
  const keys = resultKeys(result), seen = new Set<string>(), out: Missing[] = []
  const slides: { n: number; text: string }[] = []
  for (const part of source.split(/^(?=--- שקף \d+ ---$)/m)) {
    const m = part.match(/^--- שקף (\d+) ---$/m)
    slides.push({ n: m ? Number(m[1]) : 0, text: part.trim() })
  }
  for (const sl of slides) {
    const values: string[] = []
    for (const tok of sl.text.replace(/^--- שקף \d+ ---$/m, '').match(NUM_RE) || []) {
      if (!meaningful(tok)) continue
      const k = numKey(tok)
      if (!k || seen.has(k)) continue
      seen.add(k)
      const n = Number(k)
      const found = keys.has(k) || (!k.includes(':') && k.includes('.') && (keys.has(String(Number(n.toFixed(1)))) || keys.has(String(Math.round(n)))))
      if (!found) values.push(tok)
    }
    if (values.length) out.push({ slide: sl.n, values, text: clip(sl.text, 4000) })
  }
  return out
}
const missingCount = (m: Missing[]) => m.reduce((n, x) => n + x.values.length, 0)
// below this many missing numbers it is noise (a rounded total, a slide number)
const FILL_MIN = 3

// one short call: extra slides with the missing data (the source slides go in the prompt)
function fillAsk(deck: any, missing: Missing[]): string {
  const titles = (Array.isArray(deck.slides) ? deck.slides : []).map((s: any) => s.title).filter(Boolean).join(' | ')
  const src = missing.map((m) => `<source_slide n="${m.slide}" missing="${m.values.join(', ')}">\n${m.text}\n</source_slide>`).join('\n').slice(0, 60000)
  return `המצגת "${deck.title}" כבר כתובה. אלה השקפים הקיימים (כותרות): ${titles}\n\n` +
    `בבדיקה מול החומר המקורי נמצא שהמספרים האלה לא נכנסו למצגת (ליד כל שקף מקור: אילו מספרים חסרים):\n${src}\n\n` +
    'כתוב שקפים נוספים (dashboard, table, chart או stats) שמכניסים את כל הנתונים החסרים בדיוק כמו במקור, עם ההקשר שלהם (שם השורה, העמודה והתקופה). ' +
    'טבלה מהמקור: העתק אותה שלמה. אל תחזור על נתונים שכבר במצגת, ואל תוסיף שקפי cover או closing. כל הכללים למצגת חלים.'
}
const fillOnly = (out: any): any[] => (Array.isArray(out?.slides) ? out.slides : []).filter((s: any) => s && s.layout !== 'cover' && s.layout !== 'closing')
async function fillSlides(run: Run, model: string, deck: any, missing: Missing[], signal?: AbortSignal): Promise<any[]> {
  return fillOnly(await structured(run, model, [{ type: 'text', text: fillAsk(deck, missing) }], SLIDES_SCHEMA, 16000, signal))
}
// new slides go before the closing slide
function withSlides(deck: any, extra: any[]): any {
  const slides = Array.isArray(deck.slides) ? deck.slides.slice() : []
  const at = slides.length && slides[slides.length - 1]?.layout === 'closing' ? slides.length - 1 : slides.length
  slides.splice(at, 0, ...extra)
  return { ...deck, slides }
}
function missingNote(m: Missing[]): string {
  const vals = m.flatMap((x) => x.values.map((v) => `${v} (שקף ${x.slide})`))
  return `נתונים מהמקור שלא נכנסו: ${vals.slice(0, 12).join(', ')}${vals.length > 12 ? ` ועוד ${vals.length - 12}` : ''}.`
}
// A worker stops at ~150s; an inline fill starts only when it can finish in time
const FILL_START_BY_S = 75, WORKER_S = 140

// Jobs this worker is running. If Supabase stops the worker (time limit),
// they are marked as failed instead of staying "running" forever.
const active = new Set<number>()
addEventListener('beforeunload', () => {
  for (const id of active) {
    patch('studio_jobs', `id=eq.${id}&status=eq.running`, { status: 'error', error: 'המשימה נעצרה כי לקחה יותר מדי זמן. נסה לבקש תוצר קצר יותר, או לפצל אותה.' }).catch(() => {})
  }
})

type Extra = { template?: any; quote?: { no: string; client: any; rate: number; vat: number } | null; brandId?: number | null; fill?: boolean }

// What a job sends to Claude, built once: the API path and the owner's computer get the same content.
type Prep = { kind: Kind; deck: boolean; images: Shot[]; content: any[]; source: string }

// pictures kept with a document: the parent's, then the new ones; the model points at them by number
function keptImages(kind: Kind, files: InFile[], parent: any): Shot[] {
  const images: Shot[] = (Array.isArray(parent?.result?.images) ? parent.result.images.filter(okShot) : []).slice(0, MAX_SHOTS)
  // slide pictures of a deck to copy ("הפיכה לעריכה") are material, not pictures to show
  if (!(kind === 'deck_editable' && !parent)) for (const f of files) {
    if (images.length >= MAX_SHOTS || !okShot(f.show)) continue
    f.shot = images.length
    images.push({ src: f.show.src, w: Math.round(Number(f.show.w)) || 0, h: Math.round(Number(f.show.h)) || 0, name: clip(f.name, 120) })
  }
  return images
}

function prepare(job: any, files: InFile[], parent: any, extra: Extra): Prep {
  const kind = job.kind as Kind
  const deckJob = isDeck(parent?.kind || kind)
  const images = keptImages(kind, files, parent)
  const content: any[] = [...fileBlocks(files)]
  const lean = (r: any) => { const c = { ...r }; delete c.images; return c }
  let ask = `היום: ${today()}\nהמשימה: ${TASK[kind]}\n\nהבקשה של אדיר:\n${job.prompt || '(בלי הוראות נוספות)'}`
  if (parent?.result) {
    ask = `היום: ${today()}\nזו תוצאה שהכנת קודם (JSON):\n${JSON.stringify(lean(parent.result)).slice(0, 150000)}\n\n` +
      `אדיר מבקש לשפר אותה כך:\n${job.prompt}\n\nהחזר את כל התוצר המעודכן (לא רק את השינויים), באותו מבנה.`
  }
  if (extra.template && !parent) {
    const t = extra.template
    ask += `\n\nתבנית קבועה "${t.name}": בנה את המצגת באותו מבנה בדיוק כמו המבנה המצורף (אותם שקפים, אותו סדר, אותם סוגי שקפים וכותרות), עם הנתונים החדשים מהקבצים ומהבקשה. ` +
      `שקף שאין לו נתונים חדשים: השאר אותו וכתוב [להשלים]. נתונים חדשים שאין להם מקום: הוסף שקף לפני הסיום.\n<structure>\n${JSON.stringify(t.structure).slice(0, 80000)}\n</structure>`
    if (t.last_result) {
      ask += `\n\nאלה הנתונים מהפעם הקודמת. השווה אליהם: בשקפי stats כתוב ב-note את השינוי (למשל "+11.6% לעומת ספטמבר"), ובטבלאות הוסף עמודת שינוי כשזה מועיל.\n<previous>\n${JSON.stringify(t.last_result).slice(0, 80000)}\n</previous>`
    }
  }
  if (extra.quote) {
    const q = extra.quote, c = q.client || {}
    ask += `\n\nזו הצעת מחיר מספר ${q.no}. התעריף לשעה: ${q.rate} ₪ לפני מע"מ (אלא אם אדיר כתב אחרת). מע"מ: ${q.vat}%.` +
      (q.client ? `\nהלקוח: ${c.name}${c.company_no ? `, ח.פ ${c.company_no}` : ''}${c.contact ? `, איש קשר: ${c.contact}` : ''}${c.address ? `, ${c.address}` : ''}${c.notes ? `\nהערות על הלקוח: ${c.notes}` : ''}. to = שם הלקוח.` : '')
  }
  if (images.length && deckJob) {
    const fresh = files.filter((f) => f.shot != null).length
    ask += `

למצגת שמורות ${images.length} תמונות שאפשר להציג בשקפים (מספרים 0 עד ${images.length - 1}${fresh ? ', כל תמונה חדשה מסומנת ליד הקובץ שלה' : ''}). ` +
      images.map((im, i) => `תמונה ${i}: ${im.name || 'ללא שם'}`).join('; ') + '. ' +
      `כשאדיר מבקש תמונות, או כשתמונה מתאימה לתוכן של שקף, הצב אותה בשדה image של השקף (image = מספר התמונה). כשאדיר אומר לאיזה שקף או נושא התמונה שייכת, שים אותה בדיוק שם. ` +
      `תמונה שעומדת לבד (צילום מסך, מוצר, לוגו של לקוח עם הסבר): layout=image. תמונה לצד נקודות: bullets עם image. כל תמונה שאדיר צירף מופיעה לפחות פעם אחת, אלא אם ביקש אחרת. שקפים קיימים שכבר יש בהם image: להשאיר את אותו מספר. אל תמציא מספרים שאין.`
  } else if (images.length) {
    const fresh = files.filter((f) => f.shot != null).length
    ask += `\n\nלמסמך שמורות ${images.length} תמונות שאפשר להציג בו (מספרים 0 עד ${images.length - 1}${fresh ? ', כל תמונה חדשה מסומנת ליד הקובץ שלה' : ', כבר מופיעות בתוצאה הקודמת'}). ` +
      `אם הן צילומי מסך של מערכת, מוצר או עבודה שרלוונטיים לקורא, הוסף section מסוג gallery: heading קצר (למשל "כך תיראה המערכת"), paragraphs ריק או משפט אחד, ו-gallery עם {image: מספר, title: כותרת קצרה, caption: משפט אחד שמסביר מה רואים ומה זה נותן ללקוח} לכל תמונה רלוונטית. ` +
      `בהצעת מחיר: מיד אחרי "על ההצעה". תמונה כפולה (אותו מסך פעמיים) או לא רלוונטית: לא לכלול. אל תמציא תמונות שאין.`
  }
  content.push({ type: 'text', text: ask })
  const deck = isDeck(parent?.kind || kind)
  // every number from the source text must be in the deck
  const source = deck ? files.filter((f) => f.text != null).map((f) => String(f.text)).join('\n\n') : ''
  return { kind, deck, images, content, source }
}

const ms = (s: number) => Math.round(s * 10000) / 10000

// The same post-processing for every job, whoever wrote the content (API or the owner's computer).
// pc: written by Claude Code on the owner's computer (his subscription): no API cost, and no
// inline fill call (a fill job follows, like a deck that ran out of time).
async function finish(job: any, run: Run, started: number, prep: Prep, raw: any, parent: any, extra: Extra, pc = false) {
  let result = raw
  const { deck, images, source } = prep
  result.type = deck ? 'deck' : 'doc'
  if (source) {
    let missing = missingData(source, result)
    const elapsed = (Date.now() - started) / 1000
    if (!pc && missingCount(missing) >= FILL_MIN && elapsed < FILL_START_BY_S) {
      const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), (WORKER_S - elapsed) * 1000)
      try {
        const added = await fillSlides(run, job.model, result, missing, ctl.signal)
        if (added.length) {
          result = withSlides(result, added)
          result.summary = `${result.summary || ''} הוספתי ${added.length} שקפים עם נתונים שחסרו בגרסה הראשונה.`
          missing = missingData(source, result)
        }
      } catch (e) { console.error('studio fill', job.id, e) } finally { clearTimeout(timer) }
    }
    if (missing.length) {
      if (missingCount(missing) >= FILL_MIN) result.missing = missing // the dashboard starts a fill job
      result.summary = `${result.summary || ''} ${missingNote(missing)}`.trim()
    }
  }
  if (images.length) result.images = images
  if (extra.quote) {
    result.quote_no = extra.quote.no
    result.vat_pct = extra.quote.vat
    if (extra.quote.client?.company_no) result.to_company_no = extra.quote.client.company_no
  } else if (parent?.result?.quote_no) {
    result.quote_no = parent.result.quote_no; result.vat_pct = parent.result.vat_pct; result.to_company_no = parent.result.to_company_no
  }
  if (result.vat_pct == null) result.vat_pct = 18
  const brandId = extra.brandId ?? parent?.result?.brand_id ?? extra.template?.structure?.brand_id ?? null
  if (deck && brandId) result.brand_id = brandId
  if (pc) result.ran_on = 'pc'
  // a job the owner cancelled meanwhile stays cancelled
  await patch('studio_jobs', `id=eq.${job.id}&status=eq.running`, {
    status: 'done', result, cost_usd: pc ? 0 : ms(run.cost), duration_s: Math.round((Date.now() - started) / 1000),
  })
  // the template remembers this run, so next month compares to it
  if (extra.template && !parent) await patch('studio_templates', `id=eq.${extra.template.id}`, { last_result: result }).catch(() => {})
}

// follow-up: only the slides with the data the parent deck left out
async function finishFill(job: any, run: Run, started: number, parent: any, added: any[], pc = false) {
  const base = parent.result, missing: Missing[] = Array.isArray(base.missing) ? base.missing : []
  const result = withSlides(base, added)
  const left = missingData(missing.map((m) => `--- שקף ${m.slide} ---\n${m.text}`).join('\n\n'), result)
  delete result.missing
  result.fill_done = true
  if (pc) result.ran_on = 'pc'
  else delete result.ran_on
  result.summary = `${clip(String(base.summary || '').replace(/ ?נתונים מהמקור שלא נכנסו:.*$/, ''), 1500)} הוספתי ${added.length} שקפים עם נתונים שחסרו במצגת.` + (left.length ? ' ' + missingNote(left) : '')
  await patch('studio_jobs', `id=eq.${job.id}&status=eq.running`, {
    status: 'done', result, cost_usd: pc ? 0 : ms(run.cost), duration_s: Math.round((Date.now() - started) / 1000),
  })
}

async function failJob(job: any, run: Run, started: number, e: unknown) {
  console.error('studio job', job.id, e)
  await patch('studio_jobs', `id=eq.${job.id}&status=eq.running`, {
    status: 'error', error: clip((e as Error).message, 900), cost_usd: ms(run.cost),
    duration_s: Math.round((Date.now() - started) / 1000),
  }).catch(() => {})
}

// The API path (Anthropic credits): runs in this worker.
async function runJob(job: any, prep: Prep | null, parent: any, extra: Extra = {}) {
  active.add(job.id)
  const started = Date.now()
  const run: Run = { cost: 0 }
  try {
    if (extra.fill && parent?.result) {
      const missing: Missing[] = Array.isArray(parent.result.missing) ? parent.result.missing : []
      await finishFill(job, run, started, parent, await fillSlides(run, job.model, parent.result, missing))
      return
    }
    if (!prep) throw new Error('חסר תוכן למשימה')
    const content = prep.content.slice()
    if (job.web || prep.kind === 'research') {
      const notes = await research(run, job.model, content)
      content.push({ type: 'text', text: NOTES_BLOCK(notes) })
    }
    const result = prep.deck ? await deckInParts(run, job.model, content) : await structured(run, job.model, content, DOC_SCHEMA, 24000)
    await finish(job, run, started, prep, result, parent, extra)
  } catch (e) {
    await failJob(job, run, started, e)
  } finally {
    active.delete(job.id)
  }
}

// ---------- the owner's computer (Claude Code on his Max subscription) ----------
// When the computer is on (C:\ClaudeHub\ops\pulse.mjs rewrites ops_projects every 2 minutes),
// "start" does not call Claude: it stores the exact request in result.pc (state "queued") and
// C:\ClaudeHub\ops\studio-runner.mjs takes it (pc_claim), runs `claude -p` and sends the text
// back (pc_complete). The rest (missing data, images, quote, brand, template) runs here as usual.
// Falls back to the API by itself when: the computer is off, the job has images/PDFs, nobody
// claimed it within 3 minutes, the computer did not answer within 18 minutes, or it failed.
// STUDIO_PC=off turns the computer path off.
const PC_ON = Deno.env.get('STUDIO_PC') !== 'off'
const PC_ALIVE_MS = 5 * 60e3, PC_CLAIM_MS = 3 * 60e3, PC_RUN_MS = 18 * 60e3, PC_STALE_MS = 60 * 60e3

async function pcAlive(): Promise<boolean> {
  if (!PC_ON) return false
  try {
    const rows = await rest('ops_projects?select=updated_at&order=updated_at.desc&limit=1')
    const t = Date.parse(rows?.[0]?.updated_at || '')
    return Number.isFinite(t) && Date.now() - t < PC_ALIVE_MS
  } catch { return false }
}

// the computer's key (~/.al-growth-key.secret), checked by the database (same key as pulse.mjs)
async function opsKeyOk(req: Request): Promise<boolean> {
  const key = req.headers.get('x-ops-key') || ''
  if (key.length < 16 || key.length > 512) return false
  try { return (await rest('rpc/ops_key_ok', { method: 'POST', body: JSON.stringify({ p_key: key }) })) === true } catch { return false }
}

// claude -p reads text only: jobs with images or PDFs stay on the API
const pcFits = (files: InFile[]) => files.every((f) => f.text != null && !f.data && !f.show)

function pcRequest(job: any, prep: Prep | null, parent: any) {
  const base = { model: MODELS[job.model].id, system: SYSTEM, effort: 'medium' }
  if (!prep) {
    // fill job
    return { ...base, content: [fillAsk(parent.result, parent.result.missing || [])], schema: SLIDES_SCHEMA, research: null, notes_block: null }
  }
  return {
    ...base,
    content: prep.content.map((b) => b.text),
    schema: prep.deck ? DECK_SCHEMA : DOC_SCHEMA,
    research: job.web || prep.kind === 'research' ? RESEARCH_ASK : null,
    notes_block: NOTES_BLOCK('{{NOTES}}'),
  }
}

async function queueForPc(job: any, prep: Prep | null, parent: any, extra: Extra) {
  const pc = {
    state: 'queued', at: new Date().toISOString(),
    request: pcRequest(job, prep, parent),
    ctx: { fill: !!extra.fill, source: prep?.source || '', quote: extra.quote || null, brandId: extra.brandId, deck: prep?.deck ?? true, kind: prep?.kind || job.kind },
  }
  await patch('studio_jobs', `id=eq.${job.id}&status=eq.running`, { result: { pc } })
}

const loadJob = async (id: number) => (await rest(`studio_jobs?id=eq.${id}&select=*`))?.[0]

// rebuild what the job needs from what was stored for the computer
async function fromStored(job: any) {
  const pc = job.result.pc, ctx = pc.ctx || {}
  const parent = job.parent_id ? await loadJob(job.parent_id) : null
  const extra: Extra = { fill: !!ctx.fill, quote: ctx.quote || null }
  if (ctx.brandId !== undefined) extra.brandId = ctx.brandId
  if (job.template_id && !parent) extra.template = (await rest(`studio_templates?id=eq.${Number(job.template_id)}&select=*`))?.[0]
  const prep: Prep | null = ctx.fill ? null : {
    kind: ctx.kind, deck: !!ctx.deck, source: ctx.source || '',
    images: keptImages(ctx.kind, [], parent),
    content: (pc.request.content || []).map((text: string) => ({ type: 'text', text })),
  }
  return { parent, extra, prep }
}

// the computer did not take it or failed: the same job runs on the API (once)
async function pcFallback(job: any, why: string): Promise<boolean> {
  const pc = job.result?.pc
  if (!pc) return false
  const upd = await rest(`studio_jobs?id=eq.${job.id}&status=eq.running&result->pc->>state=in.(queued,claimed)`, {
    method: 'PATCH', headers: { Prefer: 'return=representation' },
    body: JSON.stringify({ result: { pc: { ...pc, state: 'api', why: clip(why, 300) } } }),
  })
  if (!upd?.length) return false
  console.log('studio pc fallback', job.id, why)
  const { parent, extra, prep } = await fromStored(job)
  // @ts-ignore EdgeRuntime is provided by Supabase
  EdgeRuntime.waitUntil(runJob(job, prep, parent, extra))
  return true
}

function pcDue(job: any): string {
  const pc = job.result?.pc
  if (!pc) return ''
  if (pc.state === 'queued' && Date.now() - Date.parse(pc.at) > PC_CLAIM_MS) return 'המחשב לא לקח את המשימה תוך 3 דקות'
  if (pc.state === 'claimed' && Date.now() - Date.parse(pc.claimed_at || pc.at) > PC_RUN_MS) return 'המחשב לא סיים תוך 18 דקות'
  return ''
}

// computer jobs nobody took (the dashboard was closed): recent ones go to the API, old ones fail
async function sweepPc() {
  const rows = await rest(`studio_jobs?status=eq.running&result->pc->>state=in.(queued,claimed)&select=id,parent_id,template_id,kind,model,web,prompt,created_at,result&order=id.asc&limit=5`) || []
  for (const job of rows) {
    const why = pcDue(job)
    if (!why) continue
    if (Date.now() - Date.parse(job.created_at) > PC_STALE_MS) {
      await patch('studio_jobs', `id=eq.${job.id}&status=eq.running`, { status: 'error', error: 'המשימה חיכתה למחשב ולא רצה. אפשר להפעיל אותה שוב.' })
    } else await pcFallback(job, why)
  }
}

async function pcClaim() {
  for (let i = 0; i < 3; i++) {
    const row = (await rest('studio_jobs?status=eq.running&result->pc->>state=eq.queued&select=id,result&order=id.asc&limit=1'))?.[0]
    if (!row) return null
    const pc = row.result.pc
    const upd = await rest(`studio_jobs?id=eq.${row.id}&status=eq.running&result->pc->>state=eq.queued`, {
      method: 'PATCH', headers: { Prefer: 'return=representation' },
      body: JSON.stringify({ result: { pc: { ...pc, state: 'claimed', claimed_at: new Date().toISOString() } } }),
    })
    if (upd?.length) return { id: row.id, request: pc.request }
  }
  return null
}

async function pcComplete(body: any) {
  const id = Number(body.id)
  const job = await loadJob(id)
  if (!job || job.status !== 'running' || job.result?.pc?.state !== 'claimed') return { ok: false, error: 'not_claimed' }
  if (body.error) {
    await pcFallback(job, 'המחשב נכשל: ' + clip(body.error, 250))
    return { ok: true, fallback: true }
  }
  let raw: any
  try { raw = typeof body.result === 'object' && body.result ? body.result : JSON.parse(String(body.text || '')) } catch { raw = null }
  if (!raw || typeof raw !== 'object') {
    await pcFallback(job, 'המחשב החזיר תשובה לא תקינה')
    return { ok: true, fallback: true }
  }
  const { parent, extra, prep } = await fromStored(job)
  const started = Date.parse(job.created_at), run: Run = { cost: 0 }
  try {
    if (extra.fill) await finishFill(job, run, started, parent, fillOnly(raw), true)
    else await finish(job, run, started, prep!, raw, parent, extra, true)
  } catch (e) {
    await failJob(job, run, started, e)
    return { ok: false, error: (e as Error).message.slice(0, 200) }
  }
  return { ok: true }
}

// ---------- a client's brand from its website ----------
// {action:"site_brand", url} -> {site, logos, photos, colors}: candidate logos
// and photos as data URLs (fetched here, since a browser canvas cannot read
// another site's images) and the colours the site declares. The owner picks.
const UA = 'Mozilla/5.0 (compatible; ALStudio/1.0; +https://al-systems.co.il)'

function publicUrl(raw: string, base?: string): URL | null {
  try {
    const u = new URL(raw, base)
    if (!/^https?:$/.test(u.protocol)) return null
    const h = u.hostname
    // public sites only
    if (h === 'localhost' || /^(127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|0\.)/.test(h) || h.endsWith('.local') || h.endsWith('.internal') || h.includes(':')) return null
    return u
  } catch { return null }
}

async function fetchLimited(u: URL, maxBytes: number, ms = 8000): Promise<{ type: string; bytes: Uint8Array } | null> {
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), ms)
  try {
    const r = await fetch(u, { headers: { 'User-Agent': UA, Accept: '*/*' }, redirect: 'follow', signal: ctl.signal })
    if (!r.ok || !r.body) return null
    if (Number(r.headers.get('content-length') || 0) > maxBytes) return null
    const reader = r.body.getReader(), parts: Uint8Array[] = []
    let size = 0
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      size += value.length
      if (size > maxBytes) { ctl.abort(); return null }
      parts.push(value)
    }
    const bytes = new Uint8Array(size)
    let o = 0
    for (const p of parts) { bytes.set(p, o); o += p.length }
    return { type: (r.headers.get('content-type') || '').split(';')[0].trim().toLowerCase(), bytes }
  } catch { return null } finally { clearTimeout(t) }
}

function toDataUrl(type: string, bytes: Uint8Array): string {
  let bin = ''
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return `data:${type};base64,${btoa(bin)}`
}

function attr(tag: string, name: string): string {
  const m = tag.match(new RegExp(`\\s${name}\\s*=\\s*("([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i'))
  return m ? (m[2] ?? m[3] ?? m[4] ?? '').replace(/&amp;/g, '&') : ''
}

async function siteBrand(raw: string) {
  const site = publicUrl(/^https?:\/\//i.test(raw.trim()) ? raw.trim() : 'https://' + raw.trim())
  if (!site) throw new Error('כתובת אתר לא תקינה')
  const page = await fetchLimited(site, 3_000_000, 10000)
  if (!page) throw new Error('לא הצלחתי לפתוח את האתר (ייתכן שהוא חוסם גישה אוטומטית)')
  const html = new TextDecoder().decode(page.bytes)
  const base = html.match(/<base\s[^>]*href\s*=\s*["']([^"']+)/i)?.[1] || site.href

  const logos: string[] = [], photos: string[] = [], og: string[] = [], colors: string[] = []
  const add = (list: string[], src: string) => { const u = src && publicUrl(src.trim(), base); if (u && !list.includes(u.href)) list.push(u.href) }
  for (const tag of html.match(/<img\b[^>]*>/gi) || []) {
    // lazy-loading sites put a placeholder in src and the real picture in data-*
    const real = attr(tag, 'src')
    const src = [real, attr(tag, 'data-lazy-src'), attr(tag, 'data-src'), attr(tag, 'srcset').split(/[\s,]+/)[0]].find((u) => u && !u.startsWith('data:')) || ''
    if (!src) continue
    const hint = `${src} ${attr(tag, 'alt')} ${attr(tag, 'class')} ${attr(tag, 'id')}`
    if (/logo|brand|לוגו/i.test(hint)) add(logos, src)
    else if (!/icon|sprite|pixel|avatar|badge|flag|arrow|symbol|placeholder|\.svg(\?|$)/i.test(src)) add(photos, src)
  }
  for (const tag of html.match(/<link\b[^>]*>/gi) || []) {
    if (/apple-touch-icon|icon/.test(attr(tag, 'rel').toLowerCase())) add(logos, attr(tag, 'href'))
  }
  for (const tag of html.match(/<meta\b[^>]*>/gi) || []) {
    const key = (attr(tag, 'property') || attr(tag, 'name')).toLowerCase(), content = attr(tag, 'content')
    if (/^(og:image|twitter:image)/.test(key)) add(og, content)
    if (/theme-color|msapplication-tilecolor/.test(key) && /^#[0-9a-f]{6}$/i.test(content)) colors.push(content.toUpperCase())
  }
  const inlineSvg = (html.match(/<svg\b[^>]*(logo|brand)[^>]*>[\s\S]*?<\/svg>/i) || [])[0]

  const grab = async (urls: string[], max: number, maxBytes: number) => {
    const out: string[] = []
    for (const href of urls.slice(0, max * 2)) {
      if (out.length >= max) break
      const f = await fetchLimited(new URL(href), maxBytes)
      if (!f || !f.bytes.length) continue
      const type = f.type.startsWith('image/') ? f.type
        : /\.svg(\?|$)/i.test(href) ? 'image/svg+xml' : /\.png(\?|$)/i.test(href) ? 'image/png' : /\.jpe?g(\?|$)/i.test(href) ? 'image/jpeg' : /\.webp(\?|$)/i.test(href) ? 'image/webp' : ''
      if (!/^image\/(png|jpeg|jpg|webp|gif|svg\+xml|x-icon|vnd\.microsoft\.icon)$/.test(type)) continue
      out.push(toDataUrl(type, f.bytes))
    }
    return out
  }
  // real photos first (JPEG / WebP); PNGs are mostly graphics with a transparent background
  const isPhoto = (u: string) => /\.(jpe?g|webp)(\?|$)/i.test(u)
  const ranked = og.concat(photos.filter((p) => !og.includes(p))).sort((a, b) => Number(isPhoto(b)) - Number(isPhoto(a)))
  const [logoData, photoData] = await Promise.all([grab(logos, 6, 1_500_000), grab(ranked, 10, 2_500_000)])
  if (inlineSvg && inlineSvg.length < 200_000) {
    const svg = /xmlns=/.test(inlineSvg) ? inlineSvg : inlineSvg.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"')
    logoData.unshift('data:image/svg+xml;base64,' + btoa(unescape(encodeURIComponent(svg))))
  }
  return { site: site.hostname.replace(/^www\./, ''), logos: logoData, photos: photoData, colors: [...new Set(colors)] }
}

async function spentToday(): Promise<number> {
  const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString()
  const rows = await rest(`studio_jobs?created_at=gte.${since}&select=cost_usd`)
  return (rows || []).reduce((n: number, r: any) => n + Number(r.cost_usd || 0), 0)
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  if (req.method !== 'POST') return json({ ok: false, error: 'method_not_allowed' }, 405)
  if (!Deno.env.get('ANTHROPIC_API_KEY')) return json({ ok: false, error: 'ANTHROPIC_API_KEY חסר ב-Supabase' }, 500)
  const body = await req.json().catch(() => ({}))

  // the owner's computer (studio-runner.mjs): header x-ops-key, not the owner's login
  if (body.action === 'pc_claim' || body.action === 'pc_complete') {
    if (!(await opsKeyOk(req))) return json({ ok: false, error: 'unauthorized' }, 401)
    try {
      if (body.action === 'pc_claim') return json({ ok: true, job: await pcClaim() })
      const r = await pcComplete(body)
      return json(r, r.ok ? 200 : 409)
    } catch (e) {
      console.error('studio', body.action, e)
      return json({ ok: false, error: (e as Error).message.slice(0, 300) }, 502)
    }
  }

  if (!(await isOwner(req))) return json({ ok: false, error: 'unauthorized' }, 401)

  try {
    // the dashboard asks while a computer job waits: past its time it moves to the API
    if (body.action === 'pc_fallback') {
      const job = await loadJob(Number(body.id))
      const why = job && job.status === 'running' ? pcDue(job) : ''
      return json({ ok: true, fallback: why ? await pcFallback(job, why) : false })
    }

    if (body.action === 'site_brand') return json({ ok: true, ...(await siteBrand(String(body.url || ''))) })

    if (body.action === 'cancel') {
      await patch('studio_jobs', `id=eq.${Number(body.id)}&status=eq.running`, { status: 'cancelled' })
      return json({ ok: true })
    }

    if (body.action === 'start') {
      let parent: any = null
      if (body.parent_id) {
        parent = (await rest(`studio_jobs?id=eq.${Number(body.parent_id)}&select=*`))?.[0]
        if (!parent?.result) return json({ ok: false, error: 'אין תוצאה קודמת לשפר' }, 400)
      }
      const kind = (parent ? parent.kind : body.kind) as Kind
      if (!KINDS.includes(kind)) return json({ ok: false, error: 'סוג משימה לא מוכר' }, 400)
      const model = MODELS[body.model] ? body.model : 'opus'
      const prompt = clip(body.prompt, 20000)
      const files: InFile[] = (Array.isArray(body.files) ? body.files : []).slice(0, 20)
      const fill = !!body.fill
      if (fill && !(parent && isDeck(parent.kind) && Array.isArray(parent.result?.missing) && parent.result.missing.length)) return json({ ok: false, error: 'אין נתונים חסרים להשלים' }, 400)
      if (!prompt && !files.length && !fill) return json({ ok: false, error: 'כתוב מה להכין או צרף קובץ' }, 400)
      if (parent && !prompt && !fill) return json({ ok: false, error: 'כתוב מה לשפר' }, 400)

      const spent = await spentToday()
      if (spent >= DAILY_USD) return json({ ok: false, error: `הגעת לתקרה היומית של הסטודיו ($${DAILY_USD}). אפשר להמשיך מחר, או להעלות את STUDIO_DAILY_USD.` }, 429)

      const extra: Extra = { fill }
      if (body.brand_id !== undefined && isDeck(kind)) extra.brandId = body.brand_id ? Number(body.brand_id) : null
      if (body.template_id && isDeck(kind) && !parent) {
        extra.template = (await rest(`studio_templates?id=eq.${Number(body.template_id)}&select=*`))?.[0]
        if (!extra.template) return json({ ok: false, error: 'התבנית לא נמצאה' }, 400)
      }
      let quoteNo: string | null = null, clientId: number | null = null
      if (body.quote && kind === 'doc' && !parent) {
        const st = (await rest('studio_settings?id=eq.1&select=*'))?.[0] || { hourly_rate: 300, vat_pct: 18 }
        const client = body.quote.client_id ? (await rest(`studio_clients?id=eq.${Number(body.quote.client_id)}&select=*`))?.[0] : null
        quoteNo = String(await rest('rpc/studio_next_quote', { method: 'POST', body: '{}' }))
        clientId = client?.id || null
        const rate = Number(body.quote.rate), vat = Number(body.quote.vat)
        extra.quote = {
          no: quoteNo, client,
          rate: rate > 0 ? rate : Number(st.hourly_rate),
          vat: body.quote.vat !== '' && body.quote.vat != null && Number.isFinite(vat) ? vat : Number(st.vat_pct),
        }
      }
      const title = fill ? 'השלמת נתונים חסרים' : clip(prompt.split('\n')[0] || files.map((f) => f.name).join(', '), 120) || 'משימה'
      const [job] = await rest('studio_jobs', {
        method: 'POST',
        headers: { Prefer: 'return=representation' },
        body: JSON.stringify({
          kind, title, prompt, model, web: !!body.web || kind === 'research',
          file_names: files.map((f) => clip(f.name, 120)), parent_id: parent?.id || null,
          template_id: extra.template?.id || null, quote_no: quoteNo, client_id: clientId,
        }),
      })
      await sweepPc().catch((e) => console.error('studio sweep', e))
      const prep = fill ? null : prepare(job, files, parent, extra)
      if (pcFits(files) && await pcAlive()) {
        const queued = await queueForPc(job, prep, parent, extra).then(() => true, (e) => { console.error('studio pc queue', job.id, e); return false })
        if (queued) return json({ ok: true, id: job.id, quote_no: quoteNo, pc: true })
      }
      // @ts-ignore EdgeRuntime is provided by Supabase
      EdgeRuntime.waitUntil(runJob(job, prep, parent, extra))
      return json({ ok: true, id: job.id, quote_no: quoteNo })
    }

    return json({ ok: false, error: 'unknown_action' }, 400)
  } catch (e) {
    console.error('studio', e)
    return json({ ok: false, error: (e as Error).message.slice(0, 300) }, 502)
  }
})
