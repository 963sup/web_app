import type { GradeReader, JobReader } from '../../workforce/ports/workforce-grade.ports'
import { compensationOperations } from './compensation-record.services'
import { salaryBandVersionOperations } from './compensation-salary-band-version.services'
import type { OrganizationAccess } from '../../organization/ports/organization-access.ports'
import type {
  CompensationAuthorization,
  CompensationStore,
} from '../ports/compensation-record.ports'
import type { SalaryBandStore } from '../ports/compensation-salary-band.ports'
import type { SalaryBandVersionStore } from '../ports/compensation-salary-band-version.ports'

export type CompensationCommand =
  | {
      action: 'proposeSalaryBand'
      organizationId: string
      jobGradeId: string
      familyId?: string
      activate?: boolean
      minimum: number
      midpoint: number
      maximum: number
    }
  | {
      action: 'decideSalaryBand'
      organizationId?: string
      id: string
      status: 'approved' | 'rejected'
      reason: string
    }
  | {
      action: 'proposeCompensation'
      organizationId: string
      accountId: string
      rate: number
      effectiveFrom: number
    }
  | {
      action: 'decideCompensation'
      organizationId?: string
      id: string
      status: 'approved' | 'rejected'
      reason: string
    }

function num(value: number) {
  if (!Number.isSafeInteger(value) || value < 0) throw Error('Invalid input')
  return value
}
function str(value: string) {
  if (!value.trim() || value.length > 2000) throw Error('Invalid input')
  return value
}

export async function executeCompensation(
  row: CompensationCommand,
  {
    actor,
    access,
    now,
    store,
    bands,
    versions,
    permitted,
    writeAudit,
  }: {
    actor: string
    access: OrganizationAccess
    now: number
    store: CompensationStore & GradeReader & JobReader
    bands: SalaryBandStore
    versions: SalaryBandVersionStore
    permitted: CompensationAuthorization
    writeAudit: (
      action: CompensationCommand['action'],
      kind: string,
      id: string,
      org?: string,
      summary?: { decision: string } | { rate: number },
    ) => void
  },
) {
  const compensation = compensationOperations(store, bands, permitted, actor)
  switch (row.action) {
    case 'proposeSalaryBand':
    case 'decideSalaryBand': {
      const operations = salaryBandVersionOperations(
        versions,
        bands,
        store,
        (org) => permitted({ actorAccountId: actor, organizationId: org, action: 'band' }),
        actor,
      )
      if (row.action === 'decideSalaryBand') {
        const id = str(row.id)
        const result = await operations.decide(id, row.status, now, str(row.reason))
        writeAudit('decideSalaryBand', 'salary-band', id, result.band.organizationId, {
          decision: row.status,
        })
        return result
      }
      const org = access.scope(str(row.organizationId))
      const id = crypto.randomUUID()
      const result = await operations.propose(
        id,
        {
          organizationId: org,
          jobGradeId: str(row.jobGradeId),
          ...(row.familyId === undefined ? {} : { familyId: str(row.familyId) }),
          minimum: num(row.minimum),
          midpoint: num(row.midpoint),
          maximum: num(row.maximum),
        },
        now,
        row.activate,
      )
      writeAudit('proposeSalaryBand', 'salary-band', id, org)
      return result
    }
    case 'proposeCompensation': {
      const org = access.scope(str(row.organizationId))
      const targetAccountId = str(row.accountId)
      if (!(await permitted({ actorAccountId: actor, organizationId: org, action: 'propose' })))
        throw Error('Denied')
      const membershipRevision = await access.membership(org, targetAccountId)
      if (!membershipRevision) throw Error('Denied')
      const id = crypto.randomUUID()
      const rate = num(row.rate)
      const result = await compensation.propose(
        {
          id,
          organizationId: org,
          accountId: targetAccountId,
          membershipRevision,
          rate,
          effectiveFrom: num(row.effectiveFrom),
        },
        now,
      )
      writeAudit('proposeCompensation', 'compensation', id, org, { rate })
      return result
    }
    case 'decideCompensation': {
      const id = str(row.id)
      const result = await compensation.decide(id, row.status, now, str(row.reason))
      writeAudit('decideCompensation', 'compensation', id, result.organizationId, {
        decision: row.status,
      })
      return result
    }
  }
}
