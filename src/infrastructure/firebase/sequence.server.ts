import type { Database, Transaction } from './admin.server'
import type { SequenceStore } from '../../platform/execution/sequence.port'

export function sequences(db: Database, tx: Transaction): SequenceStore {
  const counters = db.collection('counters')
  return {
    async next(scope) {
      if (!scope || scope.includes('/') || scope.length > 200) throw Error('Invalid sequence scope')
      const ref = counters.doc(scope)
      const snapshot = await tx.get(ref)
      const current: unknown = snapshot.exists ? snapshot.get('next') : 0
      if (typeof current !== 'number' || !Number.isSafeInteger(current) || current < 0)
        throw Error('Invalid counter')
      const value = current + 1
      tx.set(ref, { next: value })
      return value
    },
  }
}
