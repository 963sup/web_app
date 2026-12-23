import { resolvePrincipal } from './principal.server'
import type { SessionStore } from './store.port'

export async function digest(value: string) {
  return Array.from(
    new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))),
    (v) => v.toString(16).padStart(2, '0'),
  ).join('')
}
export async function issue(store: SessionStore, userId: string, now: number) {
  const token = crypto.randomUUID() + crypto.randomUUID()
  store.create(await digest(token), {
    userId,
    issuedAtMs: now,
    expiresAtMs: now + 604800000,
    revoked: false,
  })
  return token
}
export async function recentActor(store: SessionStore, key: string, now: number) {
  const snapshot = await store.read(key)
  if (!snapshot || now - snapshot.issuedAtMs >= 300000) return null
  return resolvePrincipal(snapshot, now)?.userId ?? null
}
