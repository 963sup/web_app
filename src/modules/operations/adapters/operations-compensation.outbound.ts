import { completedAttendance } from './operations-attendance.outbound'
import type { Database, Transaction } from '../../../infrastructure/firebase/admin.server'
import type { CompensationStore } from '../ports/operations-compensation.ports'
import type { Compensation } from '../domain/operations-compensation.aggregates'
import { jobGrade } from '../domain/operations-job-grade.aggregates'
import { salaryBand } from '../domain/operations-salary-band.aggregates'
import { contribution } from '../domain/operations-contribution.value-objects'

function restore(id: string, row: Compensation): Compensation {
  const band = salaryBand(row.band)
  if (
    row.id !== id ||
    !row.accountId ||
    !row.membershipRevision ||
    !row.jobGradeId ||
    row.organizationId !== band.organizationId ||
    row.jobGradeId !== band.jobGradeId ||
    contribution(row.rate) < band.minimum ||
    row.rate > band.maximum ||
    !Number.isSafeInteger(row.effectiveFrom) ||
    row.effectiveFrom < 0 ||
    !['pending', 'approved', 'rejected'].includes(row.approval.status)
  )
    throw Error('Invalid compensation snapshot')
  return row
}

export function compensations(db: Database, tx: Transaction): CompensationStore {
  const grades = db.collection('operationsJobGrades')
  const records = db.collection('operationsCompensations')
  function key(id: string) {
    if (!/^[A-Za-z0-9_-]{1,128}$/.test(id)) throw Error('Invalid key')
    return id
  }
  function gradeKey(org: string, code: string) {
    return key(org) + ':' + encodeURIComponent(code)
  }
  return {
    async gradeByCode(org, code) {
      const row = (await tx.get(grades.doc(gradeKey(org, code)))).data()
      if (!row) return null
      if (row.organizationId !== org || row.code !== code || typeof row.archived !== 'boolean')
        throw Error('Invalid grade snapshot')
      return { ...jobGrade(row as Parameters<typeof jobGrade>[0]), archived: row.archived }
    },
    async grade(org, id) {
      const rows = await tx.get(grades.where('organizationId', '==', org).where('id', '==', id))
      if (rows.empty) return null
      if (rows.size !== 1) throw Error('Duplicate grade id')
      const row = rows.docs[0].data()
      if (typeof row.archived !== 'boolean') throw Error('Invalid grade snapshot')
      return { ...jobGrade(row as Parameters<typeof jobGrade>[0]), archived: row.archived }
    },
    createGrade(value) {
      tx.create(grades.doc(gradeKey(value.organizationId, value.code)), value)
    },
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
    attendance: (id) => completedAttendance(db, tx, key(id)),
  }
}

export async function listJobGrades(db: Database, tx: Transaction, org: string) {
  const rows = await tx.get(db.collection('operationsJobGrades').where('organizationId', '==', org))
  return rows.docs
    .map((doc) => {
      const row = doc.data()
      if (row.organizationId !== org || typeof row.archived !== 'boolean')
        throw Error('Invalid grade snapshot')
      return { ...jobGrade(row as Parameters<typeof jobGrade>[0]), archived: row.archived }
    })
    .filter((grade) => !grade.archived)
    .sort((a, b) => a.rank - b.rank || a.code.localeCompare(b.code))
    .map(({ id, code, name }) => ({ id, code, name }))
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
            jobGradeId: value.jobGradeId,
            rate: value.rate,
            effectiveFrom: value.effectiveFrom,
            membershipRevision: value.membershipRevision,
          },
        ]
      : [],
  )
}
