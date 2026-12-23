import type { Database, Transaction } from './admin.server'
import type { SessionStore, Snapshot } from '../../platform/session/store.port'

export function sessions(db: Database, tx: Transaction): SessionStore {
  const ref = (key: string) => db.collection('sessions').doc(key)
  return {
    async read(key) {
      return ((await tx.get(ref(key))).data() as Snapshot | undefined) ?? null
    },
    create(key, value) {
      tx.create(ref(key), { ...value, expiresAt: new Date(value.expiresAtMs) })
    },
    revoke(key) {
      tx.delete(ref(key))
    },
  }
}
