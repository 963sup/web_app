import { compensationOperations } from './operations-compensation.services'
import { salaryBandVersionOperations } from './operations-salary-band-version.services'
import { settlementOperations } from './operations-settlement.services'
import type { OrganizationAccess } from '../../organization/ports/organization-access.ports'
import type { WorkforceCommand } from './operations-api.dtos'
import type { workforcePermission } from './operations-workforce.services'

type Payroll = Exclude<
  WorkforceCommand,
  {
    action:
      | 'clockIn'
      | 'clockOut'
      | 'transferAttendance'
      | 'locationPolicy'
      | 'configureLocationPolicy'
      | 'view'
  }
>
type Compensation = Parameters<typeof compensationOperations>
type Settlement = Parameters<typeof settlementOperations>
function num(value: number) {
  if (!Number.isSafeInteger(value) || value < 0) throw Error('Invalid input')
  return value
}
function str(value: string) {
  if (!value.trim() || value.length > 2000) throw Error('Invalid input')
  return value
}

export async function executePayroll(
  row: Payroll,
  {
    actor,
    access,
    now,
    source,
    permitted,
    writeAudit,
    bands,
    versions,
    payments,
    funds,
  }: {
    actor: string
    access: OrganizationAccess
    now: number
    source: Compensation[0]
    bands: Compensation[1]
    permitted: ReturnType<typeof workforcePermission>
    versions: Parameters<typeof salaryBandVersionOperations>[0]
    payments: Settlement[0]
    funds: Settlement[1]
    writeAudit: (
      action: Payroll['action'],
      kind: string,
      id: string,
      org?: string,
      summary?: { decision: string } | { rate: number },
    ) => void
  },
) {
  const compensation = compensationOperations(source, bands, permitted, actor)
  const settlement = settlementOperations(
    payments,
    funds,
    (request) =>
      permitted({
        actorAccountId: request.actorAccountId,
        organizationId: request.organizationId,
      }),
    async (request) =>
      request.action === 'transfer' &&
      request.actorAccountId === actor &&
      request.budgetId === undefined &&
      request.owner.kind === 'organization' &&
      request.target.kind === 'account' &&
      (await permitted({
        actorAccountId: actor,
        organizationId: request.owner.organizationId,
        // Historical settlement eligibility comes from the approved settlement.
      })),
    actor,
    source,
  )
  switch (row.action) {
    case 'proposeSalaryBand':
    case 'decideSalaryBand': {
      const operations = salaryBandVersionOperations(
        versions,
        bands,
        source,
        (org) => permitted({ actorAccountId: actor, organizationId: org }),
        actor,
      )
      if (row.action === 'decideSalaryBand') {
        const id = str(row.id)
        const status = row.status
        const result = await operations.decide(id, status, now, str(row.reason))
        writeAudit('decideSalaryBand', 'salary-band', id, undefined, { decision: status })
        return result
      }
      const org = access.scope(str(row.organizationId))
      const id = crypto.randomUUID()
      const result = await operations.propose(
        id,
        {
          organizationId: org,
          jobGradeId: str(row.jobGradeId),
          minimum: num(row.minimum),
          midpoint: num(row.midpoint),
          maximum: num(row.maximum),
        },
        now,
      )
      writeAudit('proposeSalaryBand', 'salary-band', id, org)
      return result
    }
    case 'createGrade': {
      const org = access.scope(str(row.organizationId))
      const id = crypto.randomUUID()
      const result = await compensation.createGrade({
        id,
        organizationId: org,
        code: str(row.code),
        name: str(row.name),
        rank: num(row.rank),
        description: typeof row.description === 'string' ? row.description : '',
      })
      writeAudit('createGrade', 'job-grade', id, org)
      return result
    }
    case 'proposeCompensation': {
      const org = access.scope(str(row.organizationId))
      const targetAccountId = str(row.accountId)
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
          jobGradeId: str(row.jobGradeId),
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
      const status = row.status
      const result = await compensation.decide(id, status, now, str(row.reason))
      writeAudit('decideCompensation', 'compensation', id, undefined, { decision: status })
      return result
    }
    case 'proposeSettlement': {
      const attendanceId = str(row.attendanceId)
      const result = await settlement.propose(attendanceId, now)
      writeAudit('proposeSettlement', 'settlement', attendanceId)
      return result
    }
    case 'decideSettlement': {
      const attendanceId = str(row.attendanceId)
      const status = row.status
      const result = await settlement.decide(attendanceId, status, now, str(row.reason))
      writeAudit('decideSettlement', 'settlement', attendanceId, undefined, {
        decision: status,
      })
      return result
    }
    case 'paySettlement': {
      const attendanceId = str(row.attendanceId)
      const result = await settlement.pay(attendanceId, now)
      writeAudit('paySettlement', 'settlement', attendanceId)
      return result
    }
  }
}
