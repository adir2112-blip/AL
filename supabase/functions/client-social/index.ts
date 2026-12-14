// The client side of the publisher (al-systems.co.il/publish.html).
// A business signed in with its own TikTok (social-connect, platform
// "tiktok-client") sends its session token in x-client-session.
//   {action:"me"}      -> who it posts as (TikTok creator info), its recent posts
//   {action:"upload", ext, size} -> { path, upload_url } (PUT the video there)
//   {action:"create", video_path, caption, tiktok:{privacy_level, allow_*, brand_organic, branded_content}, scheduled_at?}
//   {action:"logout"}  -> ends this session
//   {action:"delete"}  -> removes the client, its sessions and its TikTok connection
// A client only ever reaches its own TikTok account: its posts carry the
// brand of that account, and the video path must be one it uploaded.
// Deploy with: supabase functions deploy client-social --no-verify-jwt
import { CORS, SUPABASE_URL, SERVICE_KEY, json, rest } from '../_shared/social.ts'
import { TIKTOK_DIRECT, creatorInfo, refreshToken, type TikTokPostOptions, type TikTokToken } from '../_shared/tiktok.ts'
import { clientOf, type Client } from '../_shared/clients.ts'

const HEADERS = { ...CORS, 'Access-Control-Allow-Headers': 'content-type, x-client-session' }
const reply = (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { ...HEADERS, 'Content-Type': 'application/json' } })
const MAX_BYTES = 50 * 1048576
const PER_DAY = 5
const UPLOADS_PER_DAY = 10

async function account(c: Client) {
  return (await rest(`social_accounts?platform=eq.tiktok&external_id=eq.${encodeURIComponent(c.tiktok_open_id)}&select=id,brand,name,token,token_expires_at,status`))?.[0]
}

async function accessOf(acc: { id: number; token: string; token_expires_at: string | null }): Promise<string> {
  const tok = JSON.parse(acc.token) as TikTokToken
  if (acc.token_expires_at && new Date(acc.token_expires_at).getTime() > Date.now() + 5 * 60 * 1000) return tok.access
  const r = await refreshToken(tok.refresh)
  await rest(`social_accounts?id=eq.${acc.id}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ token: JSON.stringify(r.token), token_expires_at: r.expires_at }) })
  return r.token.access
}

async function signedUpload(path: string): Promise<string> {
  const r = await fetch(`${SUPABASE_URL}/storage/v1/object/upload/sign/social-videos/${encodeURI(path)}`, {
    method: 'POST', headers: { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}`, 'Content-Type': 'application/json' }, body: '{}',
  })
  const d = await r.json().catch(() => ({}))
  if (!r.ok || !d.url) throw new Error('upload_url')
  return `${SUPABASE_URL}/storage/v1${d.url}`
}

const bool = (v: unknown) => v === true

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: HEADERS })
  if (req.method !== 'POST') return reply({ ok: false, error: 'method' }, 405)
  const who = await clientOf(req)
  if (!who) return reply({ ok: false, error: 'signed_out' }, 401)
  const c = who.client
  const body = await req.json().catch(() => ({}))

  if (body.action === 'logout') {
    await rest(`social_client_sessions?token_hash=eq.${who.hash}`, { method: 'DELETE' })
    return reply({ ok: true })
  }

  const acc = await account(c)

  if (body.action === 'delete') {
    // Our own brands (Callio, StopZkor, ParkingCar...) stay connected; a client's own connection is removed.
    if (acc && String(acc.brand).startsWith('client-')) await rest(`social_accounts?id=eq.${acc.id}`, { method: 'DELETE' })
    await rest(`social_clients?id=eq.${c.id}`, { method: 'DELETE' })
    return reply({ ok: true })
  }

  if (!acc || acc.status !== 'ok' || !acc.token) return reply({ ok: false, error: 'not_connected' }, 409)

  if (body.action === 'me') {
    let creator = null
    try {
      creator = await creatorInfo(await accessOf(acc))
    } catch (e) {
      console.error('creator info', e)
    }
    const posts = await rest(`social_posts?client_id=eq.${c.id}&select=id,caption,status,scheduled_at,created_at,targets:social_targets(status,permalink,error)&order=created_at.desc&limit=20`)
    return reply({ ok: true, business: c.business, account: acc.name, direct: TIKTOK_DIRECT, creator, posts: posts || [] })
  }

  if (body.action === 'upload') {
    const ext = String(body.ext || '').toLowerCase()
    if (!['mp4', 'mov', 'webm'].includes(ext)) return reply({ ok: false, error: 'bad_type' }, 400)
    if (!(Number(body.size) > 0 && Number(body.size) <= MAX_BYTES)) return reply({ ok: false, error: 'too_big' }, 400)
    // At most 10 upload links a day (Israel time), so storage can't be filled
    const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem' }).format(new Date())
    const cur = (await rest(`social_clients?id=eq.${c.id}&select=upload_day,uploads`))?.[0]
    const used = cur?.upload_day === day ? Number(cur.uploads) || 0 : 0
    if (used >= UPLOADS_PER_DAY) return reply({ ok: false, error: 'daily_limit' }, 429)
    await rest(`social_clients?id=eq.${c.id}`, { method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ upload_day: day, uploads: used + 1 }) })
    const path = `${acc.brand}/client-${c.id}-${Date.now()}-${crypto.randomUUID().slice(0, 6)}.${ext}`
    return reply({ ok: true, path, upload_url: await signedUpload(path) })
  }

  if (body.action === 'create') {
    const path = String(body.video_path || '')
    if (!path.startsWith(`${acc.brand}/client-${c.id}-`) || path.includes('..')) return reply({ ok: false, error: 'bad_path' }, 400)
    const since = new Date(Date.now() - 864e5).toISOString()
    const today = await rest(`social_posts?client_id=eq.${c.id}&created_at=gte.${since}&select=id`)
    if ((today || []).length >= PER_DAY) return reply({ ok: false, error: 'daily_limit' }, 429)
    const caption = String(body.caption || '').slice(0, 2200)
    const t = body.tiktok || {}
    const tiktok: TikTokPostOptions = {
      privacy_level: typeof t.privacy_level === 'string' ? t.privacy_level : undefined,
      allow_comment: bool(t.allow_comment), allow_duet: bool(t.allow_duet), allow_stitch: bool(t.allow_stitch),
      brand_organic: bool(t.brand_organic), branded_content: bool(t.branded_content),
    }
    if (TIKTOK_DIRECT && !tiktok.privacy_level) return reply({ ok: false, error: 'privacy_required' }, 400)
    if (tiktok.branded_content && tiktok.privacy_level === 'SELF_ONLY') return reply({ ok: false, error: 'branded_private' }, 400)
    let when = new Date().toISOString()
    if (body.scheduled_at) {
      const d = new Date(String(body.scheduled_at))
      if (isNaN(d.getTime()) || d.getTime() > Date.now() + 30 * 864e5) return reply({ ok: false, error: 'bad_time' }, 400)
      if (d.getTime() > Date.now()) when = d.toISOString()
    }
    const row = (await rest('social_posts', {
      method: 'POST', headers: { Prefer: 'return=representation' },
      body: JSON.stringify({
        brand: acc.brand, client_id: c.id, source: 'client', video_path: path, caption, captions: { tiktok: caption },
        platforms: ['tiktok'], scheduled_at: when, status: 'scheduled', options: { tiktok },
      }),
    }))?.[0]
    return reply({ ok: true, id: row?.id })
  }

  return reply({ ok: false, error: 'unknown_action' }, 400)
})
