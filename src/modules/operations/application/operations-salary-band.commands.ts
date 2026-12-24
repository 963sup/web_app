import { salaryBand } from '../domain/operations-salary-band.aggregates'
import type { SalaryBandStore } from '../ports/operations-salary-band.ports'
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
  if (typeof row.level !== 'string') throw Error('Invalid level')
  const level = row.level.trim()
  if (!level || level.length > 100) throw Error('Invalid level')
  if (row.action === 'get') return { band: await store.load(org, level) }
  if (row.action !== 'set') throw Error('Invalid salary band operation')
  const { minimum, midpoint, maximum } = row
  if (typeof minimum !== 'number' || typeof midpoint !== 'number' || typeof maximum !== 'number')
    throw Error('Invalid salary band')
  const band = salaryBand({ organizationId: org, level, minimum, midpoint, maximum })
  await store.load(org, level)
  store.save(band)
  return { band }
}
