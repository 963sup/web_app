import type { Database, Transaction } from '../../../infrastructure/firebase/admin.server'
import { salaryBand } from '../domain/operations-salary-band.aggregates'
import type { SalaryBandStore } from '../ports/operations-salary-band.ports'

export function salaryBands(db: Database, tx: Transaction): SalaryBandStore {
  const records = db.collection('operationsSalaryBands')
  const key = (org: string, level: string) => org + ':' + encodeURIComponent(level)
  function restore(id: string, org: string, row: Record<string, unknown>) {
    const { organizationId, level, minimum, midpoint, maximum } = row
    if (
      organizationId !== org ||
      typeof level !== 'string' ||
      !level ||
      level !== level.trim() ||
      level.length > 100 ||
      id !== key(org, level) ||
      typeof minimum !== 'number' ||
      typeof midpoint !== 'number' ||
      typeof maximum !== 'number'
    )
      throw Error('Invalid salary band snapshot')
    return salaryBand({ organizationId: org, level, minimum, midpoint, maximum })
  }
  return {
    async load(org, level) {
      const id = key(org, level)
      const row = (await tx.get(records.doc(id))).data()
      return row ? restore(id, org, row) : null
    },
    async list(org) {
      const snapshot = await tx.get(records.where('organizationId', '==', org))
      return snapshot.docs
        .map((doc) => restore(doc.id, org, doc.data()))
        .sort((a, b) => a.level.localeCompare(b.level))
    },
    save(band) {
      tx.set(records.doc(key(band.organizationId, band.level)), band)
    },
  }
}
