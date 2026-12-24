import { expect, test } from 'vitest'
import { repositoryName } from '../../src/contexts/collaboration/domain/collaboration-repository-name.value-objects'
import { permission } from '../../src/contexts/collaboration/domain/collaboration-repository.aggregates'

test('owner namespace normalizes names and rejects path ambiguity', () => {
  expect(repositoryName('Plan_1.X')).toBe('plan_1.x')
  for (const bad of ['', '..', '.', 'a/b', 'a b', 'x'.repeat(101)])
    expect(() => repositoryName(bad)).toThrow()
})
test('private by default, independent paths and no implicit administrator', () => {
  expect(permission(false, [])).toBeNull()
  expect(permission(true, [])).toBe('admin')
  expect(permission(false, ['read', 'write'])).toBe('write')
  expect(permission(false, ['write', 'read'])).toBe('write')
  expect(permission(false, ['read'])).toBe('read')
})
