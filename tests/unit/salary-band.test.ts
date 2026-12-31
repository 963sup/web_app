import { expect, test } from 'vitest'
import { manageSalaryBand } from '../../src/modules/compensation/application/compensation-salary-band.commands'
import type { SalaryBand } from '../../src/modules/compensation/domain/compensation-salary-band.aggregates'
import type { SalaryBandStore } from '../../src/modules/compensation/ports/compensation-salary-band.ports'
import type { OrganizationAccess } from '../../src/modules/organization/ports/organization-access.ports'

test('salary bands are unique per organization and level, owner-only and validated', async () => {
  const rows = new Map<string, SalaryBand>()
  const store: SalaryBandStore = {
    policy: () => Promise.resolve({ family: false, version: '' }),
    activate: () => {},
    load: (org, level) => Promise.resolve(rows.get(org + ':' + level) ?? null),
    list: (org) => Promise.resolve([...rows.values()].filter((b) => b.organizationId === org)),
    save: (band) => {
      rows.set(band.organizationId + ':' + band.jobGradeId, band)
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
  const band = {
    organizationId: 'ACME',
    jobGradeId: ' L1 ',
    versionId: 'v1',
    minimum: 10,
    midpoint: 20,
    maximum: 30,
  }
  const run = (actor: string, action: string, patch = {}) =>
    manageSalaryBand(store, access, actor, { ...band, action, ...patch })
  await expect(run('member', 'set')).rejects.toThrow('Denied')
  await expect(run('member', 'list')).rejects.toThrow('Denied')
  await expect(run('other', 'get')).rejects.toThrow('Denied')
  expect(await run('acme', 'get')).toEqual({ band: null })
  await expect(run('acme', 'set')).rejects.toThrow('Use salary band approval')
  expect(rows.size).toBe(0)
  store.save({
    organizationId: 'acme',
    jobGradeId: 'L1',
    versionId: 'v1',
    minimum: 10,
    midpoint: 20,
    maximum: 30,
  })
  expect(await run('acme', 'list')).toEqual({ bands: [...rows.values()] })
})
