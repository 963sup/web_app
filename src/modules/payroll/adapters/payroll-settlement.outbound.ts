import type { Database, Transaction } from '../../../infrastructure/firebase/admin.server'
import { nonNegativeAmount } from '../domain/payroll-amount.value-objects'
import type { Settlement } from '../domain/payroll-settlement.aggregates'
import type { SettlementStore } from '../ports/payroll-settlement.ports'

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
        nonNegativeAmount(row.amount) !==
          Number(
            (BigInt(nonNegativeAmount(row.durationMs)) * BigInt(nonNegativeAmount(row.rate))) /
              3600000n,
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

export async function settlementChoices(db: Database, tx: Transaction, org: string, actor: string) {
  const rows = await tx.get(
    db.collection('operationsSettlements').where('organizationId', '==', org),
  )
  const store = settlements(db, tx)
  const values = await Promise.all(rows.docs.map((doc) => store.load(doc.id)))
  return values.flatMap((value) =>
    value
      ? [
          {
            attendanceId: value.attendanceId,
            accountId: value.accountId,
            amount: value.amount,
            canDecide: value.approval.status === 'pending' && value.approval.requestedBy !== actor,
            canPay: value.approval.status === 'approved' && !value.payment,
          },
        ]
      : [],
  )
}
