import { parseJob } from '../../../shared/kernel/job-code'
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
  if (row.action === 'get' && typeof row.jobCode === 'string') {
    parseJob(row.jobCode)
    return { band: await store.load(org, row.jobCode) }
  }
  throw Error('Use salary band approval')
}
