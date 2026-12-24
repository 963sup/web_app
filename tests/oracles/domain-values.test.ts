import { repositoryId } from '../../src/shared/kernel/repository-id'
import { expect, test } from 'vitest'
import { accountId } from '../../src/contexts/identity/domain/identity-account-id.value-objects'
import { restoreAccount } from '../../src/contexts/identity/domain/identity-account.aggregates'
import { login } from '../../src/contexts/organization/domain/organization-login.value-objects'
import { slug } from '../../src/contexts/enterprise/domain/enterprise-enterprise.aggregates'
import {
  decodeSubject,
  encodeSubject,
} from '../../src/contexts/collaboration/domain/collaboration-grant-subject.value-objects'
import { visibility } from '../../src/contexts/collaboration/domain/collaboration-visibility.value-objects'
import {
  allocationId,
  assignmentId,
  workerId,
} from '../../src/contexts/operations/domain/operations-resource.value-objects'
import {
  elapsed,
  instant,
} from '../../src/contexts/operations/domain/operations-effective-period.value-objects'
import { balance } from '../../src/contexts/operations/domain/operations-money.value-objects'
import { resourceCommand } from '../../src/contexts/operations/application/operations-resource-input.validators'
import type { ResourceCommand } from '../../src/contexts/operations/application/operations-resources-input.ports'
import type { Schedule } from '../../src/contexts/operations/domain/operations-schedule.repositories'

type Accepts<TExpected, TActual> = [TActual] extends [TExpected] ? true : false
const id = '7e12fa58-6eee-4caa-8d49-576bf09266cb'
test('ports discriminate identifiers, time and command shapes at compile time', () => {
  const cases: [
    Accepts<Parameters<Schedule['worker']>[0], ReturnType<typeof workerId>>,
    Accepts<Parameters<Schedule['worker']>[0], ReturnType<typeof accountId>>,
    Accepts<ReturnType<typeof login>, ReturnType<typeof slug>>,
    Accepts<ReturnType<typeof repositoryId>, ReturnType<typeof accountId>>,
    Accepts<ResourceCommand, { action: 'balance'; id: string; seats: number }>,
    Accepts<ReturnType<typeof assignmentId>, ReturnType<typeof allocationId>>,
    Accepts<ReturnType<typeof instant>, ReturnType<typeof elapsed>>,
    Accepts<ResourceCommand, { action: 'publish'; id: string; body: string }>,
    Accepts<ResourceCommand, { action: 'balance'; id: string }>,
  ] = [true, false, false, false, false, false, false, false, true]
  expect(cases.filter(Boolean)).toHaveLength(2)
  expect(workerId(id)).toBe(id)
  expect(repositoryId(id)).toBe(id)
  expect(repositoryId('legacy:organization:org:repo')).toBe('legacy:organization:org:repo')
  expect(() => repositoryId('legacy:organization:org:..')).toThrow()
  expect(assignmentId(id)).toBe(id)
  expect(allocationId(id)).toBe(id)
  expect(elapsed(instant(10), instant(20))).toBe(10)
  expect(() => elapsed(instant(20), instant(10))).toThrow()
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
test('zero is a valid balance, malformed and mixed inputs fail', () => {
  expect(balance(0, 'TWD')).toEqual({ amount: 0, currency: 'TWD' })
  for (const n of [-1, 0.1, Infinity]) expect(() => balance(n, 'USD')).toThrow()
  expect(() => resourceCommand({ action: 'publish', id, body: 'x' })).toThrow()
  expect(() =>
    resourceCommand({
      action: 'document',
      name: 'x',
      destination: 'repo',
      body: 'x',
      seats: 2,
      requestId: id,
    }),
  ).toThrow()
})
