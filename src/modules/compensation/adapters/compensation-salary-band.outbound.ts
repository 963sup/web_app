import type { Database, Transaction } from '../../../infrastructure/firebase/admin.server'
import { salaryBand } from '../domain/compensation-salary-band.aggregates'
import type { SalaryBandStore } from '../ports/compensation-salary-band.ports'

export function salaryBands(db: Database, tx: Transaction): SalaryBandStore {
  const records = db.collection('operationsSalaryBands')
  const policies = db.collection('operationsSalaryPolicies')
  const key = (org: string, grade: string, family?: string) =>
    org + ':' + encodeURIComponent(grade) + (family ? ':' + encodeURIComponent(family) : '')
  function restore(id: string, org: string, row: Record<string, unknown>) {
    const { familyId, organizationId, jobGradeId, versionId, minimum, midpoint, maximum } = row
    if (
      organizationId !== org ||
      typeof jobGradeId !== 'string' ||
      !jobGradeId ||
      jobGradeId !== jobGradeId.trim() ||
      jobGradeId.length > 100 ||
      (familyId !== undefined && typeof familyId !== 'string') ||
      id !== key(org, jobGradeId, familyId) ||
      typeof versionId !== 'string' ||
      typeof minimum !== 'number' ||
      typeof midpoint !== 'number' ||
      typeof maximum !== 'number'
    )
      throw Error('Invalid salary band snapshot')
    return salaryBand({
      ...(familyId === undefined ? {} : { familyId }),
      organizationId: org,
      jobGradeId,
      versionId,
      minimum,
      midpoint,
      maximum,
    })
  }
  return {
    async policy(org) {
      const row = (await tx.get(policies.doc(org))).data()
      if (!row) return { family: false, version: '' }
      if (typeof row.family !== 'boolean' || typeof row.version !== 'string' || !row.version)
        throw Error('Invalid salary policy')
      return { family: row.family, version: row.version }
    },
    activate(org, policy) {
      tx.set(policies.doc(org), policy)
    },
    async load(org, jobGradeId, familyId) {
      const id = key(org, jobGradeId, familyId)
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
      tx.set(records.doc(key(band.organizationId, band.jobGradeId, band.familyId)), band)
    },
  }
}
