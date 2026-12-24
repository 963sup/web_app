import type { ResourceInput } from '../../contexts/operations/application/operations-resources-input.ports'
import { resources } from '../../contexts/operations/application/operations-resources.services'
import { attendance } from '../../contexts/operations/application/operations-attendance.commands'
import type { AttendanceInput } from '../../contexts/operations/application/operations-attendance.ports'
import { schedule } from '../../contexts/operations/application/operations-schedule.commands'
import type { ScheduleInput } from '../../contexts/operations/application/operations-schedule.ports'
import { repositoryAccess } from '../../contexts/collaboration/application/collaboration-repository.queries'
import { enterprise } from '../../contexts/enterprise/application/enterprise-enterprise.commands'
import type { EnterpriseInput } from '../../contexts/enterprise/application/enterprise-enterprise.commands'
import { scopeQuery } from '../../contexts/enterprise/application/enterprise-scope.queries'
import {
  prepareDeparture,
  repository,
} from '../../contexts/collaboration/application/collaboration-repository.commands'
import type { RepositoryInput } from '../../contexts/collaboration/application/collaboration-repository.commands'
import { accessQuery } from '../../contexts/organization/application/organization-access.queries'
import { govern } from '../../contexts/organization/application/organization-govern.commands'
import { lifecycle, unlink } from '../../contexts/identity/application/identity-lifecycle.commands'
import { currentAccount } from '../../contexts/identity/application/identity-current-account.queries'
import { accountId } from '../../contexts/identity/domain/identity-account-id.value-objects'
import { handle } from '../../shared/primitives/handle'
import { digest, recentActor } from '../../platform/session/session.server'
import { resolvePrincipal } from '../../platform/session/principal.server'
import { authorizeRequest } from './request.server'
import { withIdentity } from './root.server'
import type { Input } from '../../contexts/organization/application/organization-govern.commands'

// Trusted operations only. No public route accepts status changes.
export async function changeStatus(userId: string, status: 'active' | 'suspended') {
  await withIdentity(async (accounts, store) => {
    const account = await accounts.load(accountId(userId))
    if (!account) throw Error('Unknown account')
    if (account.status === status) return
    for (const entry of await store.list(userId)) store.revoke(entry.key)
    accounts.save(lifecycle(account, status))
  })
}
export async function manage(
  token: string,
  input: Input &
    RepositoryInput &
    EnterpriseInput &
    ScheduleInput &
    AttendanceInput &
    ResourceInput,
) {
  const key = await digest(token)
  return withIdentity(
    async (accounts, store, organizations, repositories, enterprises, schedules) => {
      const snapshot = await store.read(key)
      const eligible = async (id: string) =>
        Boolean(currentAccount(await accounts.load(accountId(id)), id))
      const request = await authorizeRequest(crypto.randomUUID(), snapshot, Date.now(), (p) =>
        eligible(p.userId),
      )
      if (!request?.principal) throw Error('Denied')
      const actor = request.principal.userId
      const { op, id } = input
      const resolveTarget = async (raw?: string) => {
        if (typeof raw !== 'string') return raw
        const trimmed = raw.trim()
        if (!trimmed.startsWith('@')) return raw
        const entry = await accounts.resolveHandle(handle(trimmed))
        if (!entry || entry.kind !== 'user') throw Error('Unknown user')
        return entry.targetId
      }
      if (op === 'methods' || op === 'unlink') {
        const account = await accounts.load(accountId(actor))
        if (!account) throw Error('Denied')
        const methods = await Promise.all(
          account.bindings.map(async (b) => ({
            id: await digest(b.identity.key),
            provider: b.identity.provider,
            boundAt: b.boundAt,
          })),
        )
        if (op === 'methods') return methods
        if (
          !id ||
          !(await recentActor(store, key, Date.now())) ||
          !methods.some((m) => m.id === id) ||
          (await accounts.ownerOf(id)) !== actor
        )
          throw Error('Denied')
        const updated = unlink(
          account,
          account.bindings[methods.findIndex((m) => m.id === id)].identity.key,
        )
        for (const entry of await store.list(actor)) store.revoke(entry.key)
        accounts.release(id)
        accounts.save(updated)
        return { signedOut: true }
      }
      if (op === 'sessions' || op === 'logoutAll' || op === 'end') {
        const entries = await store.list(actor)
        if (op === 'sessions')
          return entries
            .filter((e) => resolvePrincipal(e.value, Date.now()))
            .map((e) => ({
              id: e.key,
              current: key === e.key,
              issued: e.value.issuedAtMs,
              expires: e.value.expiresAtMs,
            }))
        if (op === 'end' && !entries.some((e) => e.key === id)) throw Error('Denied')
        for (const e of entries) if (op === 'logoutAll' || id === e.key) store.revoke(e.key)
        return { signedOut: op === 'logoutAll' || id === key }
      }
      const access = accessQuery(organizations)
      if (op === 'resource') {
        const org = access.scope(input.org ?? '')
        return resources(
          schedules(org).resources,
          access,
          repositoryAccess(repositories, access, actor, scopeQuery(enterprises, access)),
          eligible,
          org,
          actor,
          input,
          Date.now(),
        )
      }
      if (op === 'attendance') {
        const org = access.scope(input.org ?? '')
        return attendance(
          schedules(org),
          access,
          repositoryAccess(repositories, access, actor, scopeQuery(enterprises, access)),
          org,
          actor,
          input,
          Date.now(),
        )
      }
      if (op === 'operations') {
        const org = access.scope(input.org ?? '')
        return schedule(
          schedules(org),
          access,
          repositoryAccess(repositories, access, actor, scopeQuery(enterprises, access)),
          eligible,
          org,
          actor,
          input,
          Date.now(),
        )
      }
      if (op === 'enterprise') {
        const target =
          input.action === 'add' || input.action === 'drop'
            ? await resolveTarget(input.target)
            : input.target
        return enterprise(enterprises, access, actor, { ...input, target }, eligible)
      }
      if (op === 'repository') {
        const target =
          input.action === 'grant' || input.action === 'revoke'
            ? await resolveTarget(input.target)
            : input.target
        return repository(
          repositories,
          access,
          actor,
          { ...input, target },
          eligible,
          scopeQuery(enterprises, access),
        )
      }
      const target = await resolveTarget(input.target)
      const resolvedInput = target === input.target ? input : { ...input, target }
      if (op === 'remove' || (op === 'team' && input.action === 'delete')) {
        const org = access.scope(input.org ?? '')
        if ((await access.role(org, actor)) !== 'owner') throw Error('Denied')
        const cleanup =
          op === 'remove'
            ? await prepareDeparture(repositories, org, 'user', resolvedInput.target ?? '')
            : await prepareDeparture(repositories, org, 'team', access.scope(input.team ?? ''))
        const result = await govern(organizations, actor, resolvedInput, eligible)
        cleanup()
        return result
      }
      return govern(organizations, actor, resolvedInput, eligible)
    },
  )
}
