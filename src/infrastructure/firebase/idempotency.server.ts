import type { Database, Transaction } from './admin.server'
import type {
  IdempotencyReceipt,
  IdempotencyStore,
} from '../../platform/execution/idempotency.port'

const hex64 = /^[a-f0-9]{64}$/

function safeDocKey(key: string) {
  if (!hex64.test(key)) throw new Error('Invalid idempotency doc key')
  return key
}

function restoreReceipt(raw: Record<string, unknown>): IdempotencyReceipt {
  if (
    typeof raw.intentHash !== 'string' ||
    !hex64.test(raw.intentHash) ||
    typeof raw.resultId !== 'string' ||
    !raw.resultId ||
    typeof raw.createdAtMs !== 'number' ||
    !Number.isSafeInteger(raw.createdAtMs) ||
    typeof raw.expiresAtMs !== 'number' ||
    !Number.isSafeInteger(raw.expiresAtMs)
  )
    throw new Error('Corrupt idempotency receipt')
  return Object.freeze({
    intentHash: raw.intentHash,
    resultId: raw.resultId,
    createdAtMs: raw.createdAtMs,
    expiresAtMs: raw.expiresAtMs,
  })
}

export function idempotencyStore(db: Database, tx: Transaction): IdempotencyStore {
  const receipts = db.collection('idempotencyReceipts')
  return {
    async read(key) {
      const snapshot = await tx.get(receipts.doc(safeDocKey(key)))
      if (!snapshot.exists) return null
      const data = snapshot.data()
      if (!data) throw new Error('Corrupt idempotency receipt')
      return restoreReceipt(data)
    },
    save(key, receipt) {
      tx.set(receipts.doc(safeDocKey(key)), {
        ...receipt,
        expiresAt: new Date(receipt.expiresAtMs),
      })
    },
  }
}
