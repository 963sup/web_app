import type { SalaryBandStore } from '../ports/compensation-salary-band.ports'
import type { OrganizationAccess } from '../../organization/ports/organization-access.ports'

export async function manageSalaryBand(
  store: SalaryBandStore,
  access: OrganizationAccess,
  actor: string,
  input: unknown,
) {
  if (!input || typeof input !== 'object') throw Error('Invalid salary band operation')
  const row = input as Record<string, unknown>
  if (typeof row.organizationId !== 'string') throw Error('Invalid organization')
  const org = access.scope(row.organizationId)
  if ((await access.role(org, actor)) !== 'owner') throw Error('Denied')
  if (row.action === 'list') return { bands: await store.list(org) }
  if (typeof row.jobGradeId !== 'string') throw Error('Invalid jobGradeId')
  const jobGradeId = row.jobGradeId.trim()
  if (!jobGradeId || jobGradeId.length > 100) throw Error('Invalid jobGradeId')
  if (row.action === 'get') return { band: await store.load(org, jobGradeId) }
  throw Error('Use salary band approval')
}
