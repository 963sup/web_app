import { repositoryId } from '../../src/shared/kernel/repository-id'
import { expect, test } from 'vitest'
import { accountId } from '../../src/modules/identity/domain/identity-account-id.value-objects'
import { restoreAccount } from '../../src/modules/identity/domain/identity-account.aggregates'
import { login } from '../../src/modules/organization/domain/organization-login.value-objects'
import { slug } from '../../src/modules/enterprise/domain/enterprise-enterprise.aggregates'
import {
  decodeSubject,
  encodeSubject,
} from '../../src/modules/collaboration/domain/collaboration-grant-subject.value-objects'
import { visibility } from '../../src/modules/collaboration/domain/collaboration-visibility.value-objects'

type Accepts<TExpected, TActual> = [TActual] extends [TExpected] ? true : false
const id = '7e12fa58-6eee-4caa-8d49-576bf09266cb'
test('ports discriminate identifiers at compile time', () => {
  const cases: [
    Accepts<ReturnType<typeof login>, ReturnType<typeof slug>>,
    Accepts<ReturnType<typeof repositoryId>, ReturnType<typeof accountId>>,
  ] = [false, false]
  expect(cases.filter(Boolean)).toHaveLength(0)
  expect(repositoryId(id)).toBe(id)
  expect(repositoryId('legacy:organization:org:repo')).toBe('legacy:organization:org:repo')
  expect(() => repositoryId('legacy:organization:org:..')).toThrow()
})
test('identifiers reject coercion and stored bindings cannot invent an owner', () => {
  expect(() => accountId(JSON.parse(JSON.stringify([id])))).toThrow()
  expect(() =>
    restoreAccount(id, { id, status: 'active', registeredAt: 1, bindings: [] }),
  ).toThrow()
  expect(login('HQ')).toBe('hq')
  expect(slug('HQ')).toBe('hq')
})
test('grant subject encoding and internal visibility fail closed', () => {
  for (const s of ['user:' + id, 'team:studio:field', 'enterprise:' + id + ':field'])
    expect(encodeSubject(decodeSubject(s))).toBe(s)
  for (const s of ['user:' + id + ':extra', 'team::x', 'team:a:x:y', 'enterprise:bad:x', 'other:a'])
    expect(() => decodeSubject(s)).toThrow()
  expect(visibility(undefined)).toEqual({ kind: 'private' })
  expect(visibility(id)).toEqual({ kind: 'internal', affiliationId: id })
  expect(() => visibility('')).toThrow()
})
