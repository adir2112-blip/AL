// TEMPORARY (25.12.2026) — family trip page /trip/. Delete after the trip.
// POST {k: <trip token>, id: <doc id>} -> {url} : a 30-minute signed URL for one
// document of that trip in the private bucket trip-docs. Nothing for a wrong or
// expired token, or a doc that is not listed in that trip's data.docs.
// Deploy: supabase functions deploy trip-doc --no-verify-jwt
const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const json = (b: unknown, s = 200) =>
  new Response(JSON.stringify(b), { status: s, headers: { ...CORS, 'Content-Type': 'application/json' } })

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  if (req.method !== 'POST') return json({ error: 'method' }, 405)
  let body: { k?: string; id?: string }
  try { body = await req.json() } catch { return json({ error: 'bad' }, 400) }
  const k = String(body.k || ''), id = String(body.id || '')
  if (!/^[a-f0-9]{24,64}$/.test(k) || !/^[a-z0-9-]{4,64}$/i.test(id)) return json({ error: 'not found' }, 404)
  const h = { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}` }
  const r = await fetch(`${SUPABASE_URL}/rest/v1/trips?select=id,data,expires_at&token=eq.${k}&limit=1`, { headers: h })
  const rows = r.ok ? await r.json() : []
  const t = rows[0]
  if (!t || new Date(t.expires_at).getTime() <= Date.now()) return json({ error: 'not found' }, 404)
  const doc = (t.data?.docs || []).find((d: { id?: string }) => d && d.id === id)
  const path = doc && String(doc.path || '')
  if (!path || !path.startsWith(t.id + '/') || path.includes('..')) return json({ error: 'not found' }, 404)
  const enc = path.split('/').map(encodeURIComponent).join('/')
  const s = await fetch(`${SUPABASE_URL}/storage/v1/object/sign/trip-docs/${enc}`, {
    method: 'POST', headers: { ...h, 'Content-Type': 'application/json' }, body: JSON.stringify({ expiresIn: 1800 }),
  })
  if (!s.ok) return json({ error: 'sign' }, 502)
  const { signedURL } = await s.json()
  return json({ url: `${SUPABASE_URL}/storage/v1${signedURL}` })
})
