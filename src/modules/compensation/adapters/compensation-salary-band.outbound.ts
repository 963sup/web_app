import type { Database, Transaction } from '../../../infrastructure/firebase/admin.server'
import { salaryBand } from '../domain/compensation-salary-band.aggregates'
import type { SalaryBandStore } from '../ports/compensation-salary-band.ports'

export function salaryBands(db: Database, tx: Transaction): SalaryBandStore {
  const records = db.collection('operationsSalaryBands')
  const key = (org: string, jobGradeId: string) => org + ':' + encodeURIComponent(jobGradeId)
  function restore(id: string, org: string, row: Record<string, unknown>) {
    const { organizationId, jobGradeId, versionId, minimum, midpoint, maximum } = row
    if (
      organizationId !== org ||
      typeof jobGradeId !== 'string' ||
      !jobGradeId ||
      jobGradeId !== jobGradeId.trim() ||
      jobGradeId.length > 100 ||
      id !== key(org, jobGradeId) ||
      typeof versionId !== 'string' ||
      typeof minimum !== 'number' ||
      typeof midpoint !== 'number' ||
      typeof maximum !== 'number'
    )
      throw Error('Invalid salary band snapshot')
    return salaryBand({ organizationId: org, jobGradeId, versionId, minimum, midpoint, maximum })
  }
  return {
    async load(org, jobGradeId) {
      const id = key(org, jobGradeId)
      const row = (await tx.get(records.doc(id))).data()
      return row ? restore(id, org, row) : null
    },
    async list(org) {
      const snapshot = await tx.get(records.where('organizationId', '==', org))
      return snapshot.docs
        .map((doc) => restore(doc.id, org, doc.data()))
        .sort((a, b) => a.jobGradeId.localeCompare(b.jobGradeId))
    },
    save(band) {
      tx.set(records.doc(key(band.organizationId, band.jobGradeId)), band)
    },
  }
}
