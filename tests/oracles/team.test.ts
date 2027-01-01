import { expect, test } from 'vitest'
import { ancestry, effective } from '../../src/modules/membership/policy'
import { permits } from '../../src/modules/authorization/policy'

const tree = new Map([
  ['root', ''],
  ['child', 'root'],
  ['leaf', 'child'],
  ['peer', 'root'],
])
const lookup = (id: string) => Promise.resolve(tree.get(id))
test('one parent, no orphan and no direct or transitive cycle', async () => {
  expect(await ancestry(lookup, 'new', 'leaf')).toEqual(['leaf', 'child', 'root'])
  for (const parent of ['root', 'leaf', 'missing'])
    await expect(ancestry(lookup, 'root', parent)).rejects.toThrow()
  expect(await ancestry(lookup, 'leaf', '')).toEqual([])
})
test('membership rolls up only, maintainer authority never rolls up or down', async () => {
  const result = await effective(lookup, [
    { team: 'leaf', role: 'maintainer' },
    { team: 'root', role: 'member' },
  ])
  expect([...result].sort(([a], [b]) => a.localeCompare(b))).toEqual([
    ['child', 'inherited'],
    ['leaf', 'maintainer'],
    ['root', 'member'],
  ])
  expect(permits('member', 'maintainer', 'drop', 'maintainer')).toBe(false)
  expect(permits('member', 'maintainer', 'add')).toBe(true)
  for (const role of ['member', 'inherited', undefined] as const)
    expect(permits('member', role, 'add')).toBe(false)
  for (const op of ['promote', 'demote', 'move', 'delete'] as const) {
    expect(permits('member', 'maintainer', op)).toBe(false)
    expect(permits('owner', undefined, op)).toBe(true)
  }
})
