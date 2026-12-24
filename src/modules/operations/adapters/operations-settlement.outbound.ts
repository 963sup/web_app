import type { Database, Transaction } from '../../../infrastructure/firebase/admin.server'
import type { SettlementStore } from '../ports/operations-settlement.ports'
import type { Settlement } from '../domain/operations-settlement.aggregates'
import { contribution } from '../domain/operations-contribution.value-objects'

export function settlements(db: Database, tx: Transaction): SettlementStore {
  const records = db.collection('operationsSettlements')
  function ref(id: string) {
    if (!/^[A-Za-z0-9_-]{1,100}$/.test(id)) throw Error('Invalid attendance id')
    return records.doc(id)
  }
  return {
    async load(id) {
      const row = (await tx.get(ref(id))).data() as Settlement | undefined
      if (!row) return null
      if (
        row.attendanceId !== id ||
        !row.id ||
        !row.organizationId ||
        !row.accountId ||
        !row.compensationId ||
        !['pending', 'approved', 'rejected'].includes(row.approval.status) ||
        contribution(row.amount) !==
          Number(
            (BigInt(contribution(row.durationMs)) * BigInt(contribution(row.rate))) / 3600000n,
          ) ||
        (row.payment &&
          (row.approval.status !== 'approved' || row.payment.transactionId !== 'settlement-' + id))
      )
        throw Error('Invalid settlement snapshot')
      return row
    },
    create(value) {
      tx.create(ref(value.attendanceId), value)
    },
    save(value) {
      tx.set(ref(value.attendanceId), value)
    },
  }
}
