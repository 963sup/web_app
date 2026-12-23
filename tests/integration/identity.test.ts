import { expect, test } from 'vitest'
import { digest } from '../../src/platform/session/session.server'
import { getServices } from '../../src/composition/server/root.server'
import {
  acceptLink,
  botAccount,
  current,
  exchange,
  logout,
  prepareLink,
} from '../../src/composition/server/identity.server'

test('atomic ownership, one-use proofs, revocation and suspension', async () => {
  expect(process.env.WEB_APP_ENV).toBe('local')
  const db = getServices().firestore
  const sub = crypto.randomUUID()
  const input = { provider: 'firebase' as const, issuer: 'demo-web-app', subject: sub }
  const proof = () => ({ ...input, proof: crypto.randomUUID() })
  const first = proof()
  const ids = new Set<string>()
  try {
    await expect(exchange('login', proof(), null)).rejects.toThrow()
    const attempts = await Promise.allSettled([
      exchange('register', first, null),
      exchange('register', first, null),
    ])
    expect(attempts.filter((x) => x.status === 'fulfilled')).toHaveLength(1)
    const [a, b] = await Promise.all([
      exchange('login', proof(), null),
      exchange('login', proof(), null),
    ])
    ids.add(a.userId)
    expect(a.userId).toBe(b.userId)
    expect(a.token).not.toBe(b.token)
    expect((await current(a.token))?.userId).toBe(a.userId)
    await logout(a.token)
    expect(await current(a.token)).toBeNull()
    expect(await current(b.token)).not.toBeNull()
    const tg = {
      provider: 'telegram' as const,
      issuer: '42',
      subject: sub,
      proof: crypto.randomUUID(),
    }
    const code = await prepareLink(tg)
    await expect(acceptLink(code, a.token)).rejects.toThrow()
    const ref = db.collection('links').doc(await digest(code))
    const expiry = (await ref.get()).get('expiresAtMs')
    await ref.update({ expiresAtMs: Date.now() })
    await expect(acceptLink(code, b.token)).rejects.toThrow()
    await ref.update({ expiresAtMs: expiry })
    const linked = await acceptLink(code, b.token)
    expect(await current(b.token)).toBeNull()
    expect((await current(linked.token))?.providers).toEqual(['firebase', 'telegram'])
    await expect(acceptLink(code, linked.token)).rejects.toThrow()
    await expect(prepareLink(tg)).rejects.toThrow()
    expect(await botAccount('telegram', '42', sub)).toBe(true)
    const fromTelegram = await exchange('login', { ...tg, proof: crypto.randomUUID() }, null)
    expect(fromTelegram.userId).toBe(a.userId)
    const other = await exchange('register', { ...proof(), subject: crypto.randomUUID() }, null)
    ids.add(other.userId)
    await expect(exchange('bind', proof(), other.token)).rejects.toThrow()
    await db.collection('accounts').doc(a.userId).update({ status: 'suspended' })
    expect(await current(linked.token)).toBeNull()
    expect(await current(fromTelegram.token)).toBeNull()
    expect(await botAccount('telegram', '42', sub)).toBe(false)
    await expect(exchange('login', proof(), null)).rejects.toThrow()
  } finally {
    for (const id of ids) {
      for (const name of ['identities', 'sessions', 'proofs']) {
        const docs = await db.collection(name).where('userId', '==', id).get()
        await Promise.all(docs.docs.map((d) => d.ref.delete()))
      }
      await db.collection('accounts').doc(id).delete()
    }
  }
}, 30000)
