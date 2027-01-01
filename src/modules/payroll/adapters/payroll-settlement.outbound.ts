import type { Database, Transaction } from '../../../infrastructure/firebase/admin.server'
import { nonNegativeAmount } from '../domain/payroll-amount.value-objects'
import type { Settlement } from '../domain/payroll-settlement.aggregates'
import type { SettlementStore } from '../ports/payroll-settlement.ports'

function restore(id: string, row: Settlement | undefined) {
  if (!row) return null
  if (
    row.timesheetId !== id ||
    row.id !== id ||
    !row.membershipRevision ||
    !Number.isSafeInteger(row.startAt) ||
    !Number.isSafeInteger(row.endAt) ||
    row.endAt - row.startAt !== row.durationMs ||
    row.durationMs <= 0 ||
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
}
export function settlements(db: Database, tx: Transaction): SettlementStore {
  const records = db.collection('operationsSettlements')
  function ref(id: string) {
    if (!/^[A-Za-z0-9_-]{1,100}$/.test(id)) throw Error('Invalid sheet id')
    return records.doc(id)
  }
  return {
    async load(id) {
      const row = (await tx.get(ref(id))).data() as Settlement | undefined
      return restore(id, row)
    },
    create(value) {
      tx.create(ref(value.timesheetId), value)
    },
    save(value) {
      tx.set(ref(value.timesheetId), value)
    },
  }
}

export async function settlementChoices(
  db: Database,
  tx: Transaction,
  org: string,
  actor: string,
  can: (permission: 'payroll.approve' | 'finance.pay') => boolean,
) {
  const canApprove = can('payroll.approve'),
    canPay = can('finance.pay')
  const rows = await tx.get(
    db.collection('operationsSettlements').where('organizationId', '==', org),
  )
  const values = rows.docs.map((doc) => restore(doc.id, doc.data() as Settlement))
  return values.flatMap((value) =>
    value
      ? [
          {
            timesheetId: value.timesheetId,
            accountId: value.accountId,
            amount: value.amount,
            startAt: value.startAt,
            endAt: value.endAt,
            canDecide:
              canApprove &&
              value.approval.status === 'pending' &&
              value.approval.requestedBy !== actor,
            canPay:
              canPay &&
              value.approval.status === 'approved' &&
              value.approval.decidedBy !== actor &&
              !value.payment,
          },
        ]
      : [],
  )
}
