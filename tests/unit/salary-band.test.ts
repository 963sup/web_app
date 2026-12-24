import { expect, test } from 'vitest'
import { manageSalaryBand } from '../../src/modules/operations/application/operations-salary-band.commands'
import type { SalaryBand } from '../../src/modules/operations/domain/operations-salary-band.aggregates'
import type { SalaryBandStore } from '../../src/modules/operations/ports/operations-salary-band.ports'
import type { OrganizationAccess } from '../../src/modules/organization/ports/organization-access.ports'

test('salary bands are unique per organization and level, owner-only and validated', async () => {
  const rows = new Map<string, SalaryBand>()
  const store: SalaryBandStore = {
    load: (org, level) => Promise.resolve(rows.get(org + ':' + level) ?? null),
    list: (org) => Promise.resolve([...rows.values()].filter((b) => b.organizationId === org)),
    save: (band) => {
      rows.set(band.organizationId + ':' + band.level, band)
    },
  }
  const access: OrganizationAccess = {
    scope: (org) => org.toLowerCase(),
    role: (org, actor) =>
      Promise.resolve(actor === org ? 'owner' : actor === 'member' ? 'member' : null),
    membership: () => Promise.resolve(null),
    organizations: () => Promise.resolve([]),
    teams: () => Promise.resolve([]),
    team: () => Promise.resolve(null),
  }
  const band = { organizationId: 'ACME', level: ' L1 ', minimum: 10, midpoint: 20, maximum: 30 }
  const run = (actor: string, action: string, patch = {}) =>
    manageSalaryBand(store, access, actor, { ...band, action, ...patch })
  await expect(run('member', 'set')).rejects.toThrow('Denied')
  await expect(run('member', 'list')).rejects.toThrow('Denied')
  await expect(run('other', 'get')).rejects.toThrow('Denied')
  expect(await run('acme', 'get')).toEqual({ band: null })
  await run('acme', 'set')
  await run('acme', 'set', { midpoint: 25 })
  await run('other', 'set', { organizationId: 'other' })
  await expect(run('acme', 'set', { maximum: 1 })).rejects.toThrow()
  await expect(run('acme', 'set', { minimum: '10' })).rejects.toThrow()
  expect(rows.size).toBe(2)
  expect(await run('acme', 'list')).toEqual({
    bands: [{ ...band, organizationId: 'acme', level: 'L1', midpoint: 25 }],
  })
})
