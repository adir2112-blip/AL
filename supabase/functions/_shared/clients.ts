// Client businesses that publish to their own TikTok through
// al-systems.co.il/publish.html. A client signs in with TikTok; the page
// gets a random session token (sent back in the URL fragment, never stored
// in clear on the server: only its sha256 is kept).
import { rest } from './social.ts'
import { exchangeCode, userInfo } from './tiktok.ts'

export const PUBLISH_PAGE = 'https://al-systems.co.il/publish.html'

export async function sha256(s: string): Promise<string> {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

const newToken = () => {
  const b = new Uint8Array(32)
  crypto.getRandomValues(b)
  return [...b].map((x) => x.toString(16).padStart(2, '0')).join('')
}

// The TikTok login of a client: saves (or refreshes) its TikTok account and
// returns a new session token. An account we already publish to keeps its
// brand; a new one gets its own brand "client-<id>", so a client's post only
// ever reaches its own account.
export async function finishTiktokClient(code: string): Promise<string> {
  const t = await exchangeCode(code)
  const me = await userInfo(t.token.access)
  let client = (await rest(`social_clients?tiktok_open_id=eq.${encodeURIComponent(t.open_id)}&select=id,status`))?.[0]
  if (!client) {
    client = (await rest('social_clients', {
      method: 'POST', headers: { Prefer: 'return=representation' },
      body: JSON.stringify({ tiktok_open_id: t.open_id, business: me.display_name }),
    }))?.[0]
  }
  if (!client?.id) throw new Error('client not saved')
  if (client.status === 'blocked') throw new Error('blocked')
  const existing = (await rest(`social_accounts?platform=eq.tiktok&external_id=eq.${encodeURIComponent(t.open_id)}&select=brand`))?.[0]
  await rest('social_accounts?on_conflict=platform,external_id', {
    method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify([{
      platform: 'tiktok', external_id: t.open_id, name: me.display_name, username: me.display_name,
      brand: existing?.brand || `client-${client.id}`,
      token: JSON.stringify(t.token), token_expires_at: t.expires_at, parent_id: null, status: 'ok', connected_at: new Date().toISOString(),
    }]),
  })
  const token = newToken()
  await rest('social_client_sessions', {
    method: 'POST', headers: { Prefer: 'return=minimal' },
    body: JSON.stringify({ token_hash: await sha256(token), client_id: client.id }),
  })
  await rest(`social_clients?id=eq.${client.id}`, {
    method: 'PATCH', headers: { Prefer: 'return=minimal' }, body: JSON.stringify({ last_seen_at: new Date().toISOString() }),
  })
  return token
}

export type Client = { id: number; tiktok_open_id: string; business: string | null }

// The client behind the x-client-session header, or null.
export async function clientOf(req: Request): Promise<{ client: Client; hash: string } | null> {
  const token = req.headers.get('x-client-session') || ''
  if (!/^[a-f0-9]{64}$/.test(token)) return null
  const hash = await sha256(token)
  const s = (await rest(`social_client_sessions?token_hash=eq.${hash}&select=expires_at,client:social_clients(id,tiktok_open_id,business,status)`))?.[0]
  if (!s?.client || s.client.status !== 'active' || new Date(s.expires_at).getTime() < Date.now()) return null
  return { client: s.client, hash }
}
