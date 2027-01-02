import { expect } from 'vitest'
import { connectFirebase } from '../../src/infrastructure/firebase/admin.server'
import { exchange } from '../../src/interfaces/web/identity.server'

export function emulator() {
  expect(process.env.WEB_APP_ENV).toBe('local')
  expect(process.env.WEB_APP_FIREBASE_PROJECT).toBe('demo-web-app')
  expect(process.env.FIRESTORE_EMULATOR_HOST).toBe('127.0.0.1:18080')
  return connectFirebase('demo-web-app').firestore
}
export function register(subject: string = crypto.randomUUID()) {
  return exchange(
    'register',
    { provider: 'firebase', issuer: 'demo', subject, proof: crypto.randomUUID() },
    null,
  )
}
export async function cleanupUsers(db: ReturnType<typeof emulator>, ids: Iterable<string>) {
  for (const userId of ids) {
    for (const col of ['sessions', 'identities', 'proofs', 'memberships']) {
      const docs = await db.collection(col).where('userId', '==', userId).get()
      await Promise.all(docs.docs.map((d) => d.ref.delete()))
    }
    await db.collection('accounts').doc(userId).delete()
  }
}
