import { organizationRegistry } from './workspace-access.server'
import {
  assertOrganizationOwnerCoverage,
  membershipReader,
  membershipStore,
  organizationUsers,
} from '../../modules/membership/server'
import { departureGuard } from '../../modules/workforce/server'
import { enterpriseTeams } from '../../modules/team/server'
import {
  catalog,
  detachRepositories,
  handleCollaborationGovernance,
  permissionReview,
  prepareDeparture,
} from '../../modules/collaboration/server'
import type { RepositoryInput } from '../../modules/collaboration/server'
import {
  affiliatedTeams,
  assertEnterpriseOwnerCoverage,
  groups,
  handleEnterpriseGovernance,
  scopeQuery,
} from '../../modules/enterprise/server'
import {
  accounts as accountStore,
  changeAccountStatus,
  createUserDirectory,
  handleAccountMethods,
  handleAccountSessions,
  isEligibleAccount,
  organizationHandles,
} from '../../modules/identity/server'
import { handleOrganizationGovernance, teamNames } from '../../modules/organization/server'
import { resolveGovernanceAuditAction } from './governance-audit.server'
import { parseGovernance } from './workspace-contract'
import { sessionPort } from './session.server'
import {
  auditSegment,
  recordAudit,
  safeAuditId,
  scopeFromOrg,
} from '../../platform/audit/record.server'
import type { AuditScope, AuditSummaryValue } from '../../platform/audit/sink.contract'
import { digest } from '../../platform/session/session.server'
import { createRequestContext } from '../../platform/request/context.server'
import { resolvePrincipal } from '../../platform/session/principal.server'
import { auditSink } from '../../infrastructure/firebase/audit.server'
import { firebaseTransaction } from '../../infrastructure/firebase/runtime.server'
import { sessions } from '../../infrastructure/firebase/session.server'

function repositoryAuditDetails(
  input: RepositoryInput,
  actor: string,
  result: object,
  rawAction: string | undefined,
) {
  const repoName = safeAuditId(input.name, actor)
  const summary: Record<string, AuditSummaryValue> = {}
  if ('subject' in result && typeof result.subject === 'string') {
    for (const k of ['repositoryId', 'subject', 'previous', 'next'] as const) {
      const value: unknown = Reflect.get(result, k)
      if (typeof value === 'string' || value === null) summary[k] = value
    }
  }
  const levelSeg = auditSegment(input.level)
  if (levelSeg) summary.level = levelSeg
  const targetOwnerSeg = auditSegment(input.targetOwnerId)
  if (rawAction === 'transfer' && targetOwnerSeg) summary.to = targetOwnerSeg
  const sourceScope = repositoryAuditScope(input, actor)
  const scopes = [sourceScope]
  if (rawAction === 'transfer' && input.targetKind === 'organization') {
    const targetScope = scopeFromOrg(input.targetOwnerId)
    if (
      targetScope.kind === 'organization' &&
      (sourceScope.kind !== 'organization' || sourceScope.id !== targetScope.id)
    ) {
      scopes.push(targetScope)
    }
  }
  return { scopes, repoName, summary }
}

function repositoryAuditScope(input: RepositoryInput, actor: string): AuditScope {
  if (input.kind === 'organization') return scopeFromOrg(input.ownerId)
  return { kind: 'account', id: actor }
}

async function withGovernanceStores<T>(
  run: (
    repository: ReturnType<typeof accountStore>,
    store: ReturnType<typeof sessions>,
    organizations: ReturnType<typeof organizationRegistry>,
    repositories: ReturnType<typeof catalog>,
    enterprises: ReturnType<typeof groups>,
    audit: ReturnType<typeof auditSink>,
    guard: ReturnType<typeof departureGuard>,
  ) => Promise<T>,
) {
  return firebaseTransaction((db, tx) =>
    run(
      accountStore(db, tx),
      sessions(db, tx),
      organizationRegistry(db, tx),
      catalog(db, tx),
      groups(db, tx, enterpriseTeams(db, tx)),
      auditSink(db, tx),
      departureGuard(db, tx),
    ),
  )
}

// Trusted operations only. No public route accepts status changes.
export async function changeStatus(userId: string, status: 'active' | 'suspended') {
  const now = Date.now()
  await firebaseTransaction(async (db, tx) => {
    const accounts = accountStore(db, tx)
    if (status === 'suspended') {
      const eligible = (id: string) => isEligibleAccount(accounts, id)
      await assertEnterpriseOwnerCoverage(groups(db, tx, enterpriseTeams(db, tx)), userId, eligible)
      await assertOrganizationOwnerCoverage(membershipStore(db, tx), userId, eligible)
    }
    await changeAccountStatus(accounts, sessionPort(sessions(db, tx)), userId, status, now)
    recordAudit(
      auditSink(db, tx),
      { requestId: crypto.randomUUID(), principal: null },
      {
        id: crypto.randomUUID(),
        channel: 'system',
        scope: { kind: 'account', id: safeAuditId(userId) },
        action: 'account.status-changed',
        outcome: 'allowed',
        target: { kind: 'account', id: safeAuditId(userId) },
        summary: { status },
      },
      now,
    )
  })
}

export async function manage(token: string, raw: unknown) {
  const input = parseGovernance(raw)
  const key = await digest(token)
  const { op } = input
  if (
    op === 'methods' ||
    op === 'unlink' ||
    op === 'sessions' ||
    op === 'logoutAll' ||
    op === 'end'
  ) {
    const { id } = input
    return firebaseTransaction(async (db, tx) => {
      const now = Date.now()
      const accounts = accountStore(db, tx)
      const store = sessions(db, tx)
      const snapshot = await store.read(key)
      const request = await createRequestContext(
        crypto.randomUUID(),
        resolvePrincipal(snapshot, now),
        (p) => isEligibleAccount(accounts, p.userId),
      )
      if (!request?.principal) throw Error('Denied')
      const actor = request.principal.userId
      const sessionAccess = sessionPort(store)
      const result =
        op === 'methods' || op === 'unlink'
          ? await handleAccountMethods(accounts, sessionAccess, actor, key, op, id, now)
          : await handleAccountSessions(sessionAccess, actor, key, op, id, now)
      if (op === 'unlink' || op === 'logoutAll' || op === 'end') {
        const action =
          op === 'unlink'
            ? 'account.unlink'
            : op === 'logoutAll'
              ? 'session.logout-all'
              : 'session.revoke'
        recordAudit(
          auditSink(db, tx),
          request,
          {
            id: crypto.randomUUID(),
            channel: 'web',
            scope: { kind: 'account', id: actor },
            action,
            outcome: 'allowed',
            target: { kind: op === 'unlink' ? 'identity' : 'session', id: safeAuditId(id, actor) },
          },
          now,
        )
      }
      return result
    })
  }
  let denial: { requestId: string; principal: { userId: string }; action: string } | undefined
  return withGovernanceStores(
    async (accounts, store, organizations, repositories, enterprises, audit, guard) => {
      const now = Date.now()
      const snapshot = await store.read(key)
      const eligible = (userId: string) => isEligibleAccount(accounts, userId)
      const request = await createRequestContext(
        crypto.randomUUID(),
        resolvePrincipal(snapshot, now),
        (p) => eligible(p.userId),
      )
      if (!request?.principal) throw Error('Denied')
      const actor = request.principal.userId
      const access = membershipReader(organizations)
      const enterpriseScope = scopeQuery(enterprises, access)

      const directory = createUserDirectory(accounts)
      const reserve = organizationHandles(accounts)
      const rawAction =
        'action' in input && typeof input.action === 'string' ? input.action : undefined
      const auditAction = resolveGovernanceAuditAction(op, rawAction)

      if (auditAction && ['roleAssignment', 'basePermission', 'repository'].includes(op))
        denial = { requestId: request.requestId, principal: { userId: actor }, action: auditAction }
      if (op === 'roleSettings') {
        const data = await handleOrganizationGovernance(
          { organizations, eligible, directory, reserve, guard },
          actor,
          input,
        )
        if (!('members' in data)) throw Error('Denied')
        return {
          ...data,
          ...(await permissionReview(
            repositories,
            enterpriseScope,
            access.scope(input.org ?? ''),
            actor,
            data,
          )),
        }
      }
      if (op === 'enterprise') {
        const result = await handleEnterpriseGovernance(
          {
            enterprises,
            access,
            eligible,
            directory,
            detachRepositories: (org) => detachRepositories(repositories, org),
            organizationMembers: (org) => organizationUsers(organizations, org),
          },
          actor,
          input,
        )
        const writeEnterpriseAudit = (action: string) => {
          const entId = safeAuditId(input.enterprise?.toLowerCase(), '')
          const summary: Record<string, AuditSummaryValue> = {}
          const orgSeg = auditSegment(input.org)
          const teamSeg = auditSegment('team' in input ? input.team : undefined)
          if (orgSeg) summary.org = orgSeg
          if (teamSeg) summary.team = teamSeg
          if (entId) {
            recordAudit(
              audit,
              request,
              {
                id: crypto.randomUUID(),
                channel: 'web',
                scope: { kind: 'enterprise', id: entId },
                action,
                outcome: 'allowed',
                target: { kind: teamSeg ? 'enterprise-team' : 'enterprise', id: teamSeg ?? entId },
                summary: Object.keys(summary).length > 0 ? summary : undefined,
              },
              now,
            )
          }
        }
        if (auditAction) writeEnterpriseAudit(auditAction)
        return result
      }
      if (op === 'repository') {
        const result = await handleCollaborationGovernance(
          {
            repositories,
            access,
            enterpriseScope,
            eligible,
            directory,
            organizationTeams: (org) => teamNames(organizations, org),
            enterpriseTeams: (org) => affiliatedTeams(enterprises, org),
          },
          actor,
          input,
        )
        if (auditAction) {
          const { scopes, repoName, summary } = repositoryAuditDetails(
            input,
            actor,
            result,
            rawAction,
          )
          for (const scope of scopes)
            recordAudit(
              audit,
              request,
              {
                id: crypto.randomUUID(),
                channel: 'web',
                scope,
                action: auditAction,
                outcome: 'allowed',
                target: { kind: 'repository', id: repoName },
                summary: Object.keys(summary).length > 0 ? summary : undefined,
              },
              now,
            )
        }
        return result
      }
      const result = await handleOrganizationGovernance(
        {
          organizations,
          eligible,
          directory,
          reserve,
          discussionSource: async (org, name) => {
            if (!/^[-a-z0-9_.]{1,100}$/.test(name)) throw Error('Invalid repository')
            const source = await repositories.load('organization:' + org, name)
            if (!source) throw Error('Denied')
            return source.repositoryId
          },
          guard,
          prepareCleanup: (org, kind, target) => prepareDeparture(repositories, org, kind, target),
        },
        actor,
        input,
      )
      if (auditAction) {
        const orgScope = scopeFromOrg(input.org)
        const teamSeg = auditSegment('team' in input ? input.team : undefined)
        const targetId =
          teamSeg ?? (orgScope.kind === 'organization' ? orgScope.id : safeAuditId(op, actor))
        recordAudit(
          audit,
          request,
          {
            id: crypto.randomUUID(),
            channel: 'web',
            scope: orgScope,
            action: auditAction,
            outcome: 'allowed',
            summary: governanceDiff(result),
            target: { kind: teamSeg ? 'team' : 'organization', id: targetId },
          },
          now,
        )
      }
      return result
    },
  ).catch(async (error: unknown) => {
    const ctx = denial
    if (
      ctx &&
      error instanceof Error &&
      /^(Denied|Stale|Invalid|Missing role|Confirmation required|Self grant|Repository archived)/.test(
        error.message,
      )
    ) {
      await firebaseTransaction((db, tx) => {
        recordAudit(
          auditSink(db, tx),
          ctx,
          {
            id: crypto.randomUUID(),
            channel: 'web',
            scope: { kind: 'account', id: ctx.principal.userId },
            action: ctx.action,
            outcome: 'denied',
            target: { kind: 'operation', id: ctx.action },
            summary: { reason: error.message.startsWith('Stale') ? 'conflict' : 'rejected' },
          },
          Date.now(),
        )
        return Promise.resolve()
      })
    }
    throw error
  })
}

function governanceDiff(result: unknown) {
  if (!result || typeof result !== 'object' || !('previous' in result)) return undefined
  const summary: Record<string, AuditSummaryValue> = {}
  for (const field of ['previous', 'next', 'subject']) {
    const value: unknown = Reflect.get(result, field)
    if (typeof value === 'string') summary[field] = value
  }
  return summary
}
