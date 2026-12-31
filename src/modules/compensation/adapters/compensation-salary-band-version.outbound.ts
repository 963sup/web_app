import type { Database, Transaction } from '../../../infrastructure/firebase/admin.server'
import type { SalaryBandVersionStore } from '../ports/compensation-salary-band-version.ports'
import type { SalaryBandVersion } from '../domain/compensation-salary-band-version.aggregates'
import { salaryBand } from '../domain/compensation-salary-band.aggregates'

export function salaryBandVersions(db: Database, tx: Transaction): SalaryBandVersionStore {
  const records = db.collection('operationsSalaryBandVersions')
  function ref(id: string) {
    if (!/^[A-Za-z0-9_-]{1,128}$/.test(id)) throw Error('Invalid version id')
    return records.doc(id)
  }
  return {
    async load(id) {
      const row = (await tx.get(ref(id))).data() as SalaryBandVersion | undefined
      if (!row) return null
      if (
        row.id !== id ||
        row.band.versionId !== id ||
        (row.baseVersionId !== null && typeof row.baseVersionId !== 'string') ||
        !['pending', 'approved', 'rejected'].includes(row.approval.status)
      )
        throw Error('Invalid band version')
      return { ...row, band: salaryBand(row.band) }
    },
    create(value) {
      tx.create(ref(value.id), value)
    },
    save(value) {
      tx.set(ref(value.id), value)
    },
  }
}

export async function pendingSalaryBands(
  db: Database,
  tx: Transaction,
  org: string,
  actor: string,
) {
  const rows = await tx.get(
    db.collection('operationsSalaryBandVersions').where('band.organizationId', '==', org),
  )
  const store = salaryBandVersions(db, tx)
  const values = await Promise.all(rows.docs.map((doc) => store.load(doc.id)))
  return values.flatMap((value) =>
    value && value.approval.status === 'pending' && value.approval.requestedBy !== actor
      ? [
          {
            id: value.id,
            jobGradeId: value.band.jobGradeId,
            ...(value.band.familyId ? { familyId: value.band.familyId } : {}),
            ...(value.activateFrom !== undefined ? { activate: true } : {}),
            minimum: value.band.minimum,
            midpoint: value.band.midpoint,
            maximum: value.band.maximum,
          },
        ]
      : [],
  )
}
