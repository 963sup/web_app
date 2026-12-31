import type { Database, Transaction } from '../../../infrastructure/firebase/admin.server'
import type { CompensationStore } from '../ports/compensation-record.ports'
import type { Compensation } from '../domain/compensation-record.aggregates'

import { salaryBand } from '../domain/compensation-salary-band.aggregates'
import { nonNegativeRate } from '../domain/compensation-rate.value-objects'

function restore(id: string, row: Compensation): Compensation {
  const band = salaryBand(row.band)
  if (
    row.id !== id ||
    !row.accountId ||
    !row.membershipRevision ||
    !row.jobGradeId ||
    row.organizationId !== band.organizationId ||
    row.jobGradeId !== band.jobGradeId ||
    nonNegativeRate(row.rate) < band.minimum ||
    row.rate > band.maximum ||
    !Number.isSafeInteger(row.effectiveFrom) ||
    row.effectiveFrom < 0 ||
    !['pending', 'approved', 'rejected'].includes(row.approval.status)
  )
    throw Error('Invalid compensation snapshot')
  return row
}

export function compensations(db: Database, tx: Transaction): CompensationStore {
  const records = db.collection('operationsCompensations')
  function key(id: string) {
    if (!/^[A-Za-z0-9_-]{1,128}$/.test(id)) throw Error('Invalid key')
    return id
  }
  return {
    async load(id) {
      const row = (await tx.get(records.doc(key(id)))).data()
      return row ? restore(id, row as Compensation) : null
    },
    create(value) {
      tx.create(records.doc(key(value.id)), value)
    },
    save(value) {
      tx.set(records.doc(key(value.id)), value)
    },
    async versions(org, account) {
      const rows = await tx.get(records.where('organizationId', '==', org))
      return rows.docs
        .filter((doc) => doc.data().accountId === account)
        .map((doc) => restore(doc.id, doc.data() as Compensation))
    },
  }
}

export async function pendingCompensations(
  db: Database,
  tx: Transaction,
  org: string,
  actor: string,
) {
  const rows = await tx.get(
    db.collection('operationsCompensations').where('organizationId', '==', org),
  )
  const values = rows.docs.map((doc) => restore(doc.id, doc.data() as Compensation))
  return values.flatMap((value) =>
    value.approval.status === 'pending' && value.approval.requestedBy !== actor
      ? [
          {
            id: value.id,
            accountId: value.accountId,
            ...(value.basis ? { title: value.basis.title, familyId: value.basis.familyId } : {}),
            jobGradeId: value.jobGradeId,
            rate: value.rate,
            effectiveFrom: value.effectiveFrom,
            membershipRevision: value.membershipRevision,
          },
        ]
      : [],
  )
}
