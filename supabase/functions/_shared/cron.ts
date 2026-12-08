// pg_cron jobs prove themselves with header x-cron-secret = CRON_SECRET
// (function secret). The same value is kept in Vault as 'cron_secret', and
// the cron jobs read it from vault.decrypted_secrets (migration 20261208120000).
// Fails closed: no secret set (or shorter than 32 chars) means no cron access.
export function cronOk(req: Request): boolean {
  const want = Deno.env.get('CRON_SECRET') || ''
  const got = req.headers.get('x-cron-secret') || ''
  if (want.length < 32 || got.length !== want.length) return false
  let diff = 0
  for (let i = 0; i < want.length; i++) diff |= want.charCodeAt(i) ^ got.charCodeAt(i)
  return diff === 0
}
