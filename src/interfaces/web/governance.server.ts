import { sessionPort } from './session.server'
import { capPermission } from '../../modules/collaboration/application/collaboration-repository.queries'
import { handleCollaborationGovernance } from '../../modules/collaboration/adapters/collaboration-governance.inbound'
import { prepareDeparture } from '../../modules/collaboration/application/collaboration-repository.commands'
import type { RepositoryInput } from '../../modules/collaboration/application/collaboration-repository.commands'
import { handleEnterpriseGovernance } from '../../modules/enterprise/adapters/enterprise-governance.inbound'
import type { EnterpriseInput } from '../../modules/enterprise/application/enterprise-enterprise.commands'
import {
  affiliatedTeams,
  scopeQuery,
} from '../../modules/enterprise/application/enterprise-scope.queries'
import {
  changeAccountStatus,
  handleAccountMethods,
  handleAccountSessions,
  isEligibleAccount,
} from '../../modules/identity/application/identity-account.services'
import {
  createUserDirectory,
  organizationHandles,
} from '../../modules/identity/application/identity-directory.services'
import { handleOrganizationGovernance } from '../../modules/organization/adapters/organization-governance.inbound'
import {
  accessQuery,
  canManageOrganization,
  teamNames,
} from '../../modules/organization/application/organization-access.queries'
import type { Input } from '../../modules/organization/application/organization-govern.commands'
import { login } from '../../modules/organization/domain/organization-login.value-objects'
import { recordAudit } from '../../platform/audit/record.server'
import type { AuditScope, AuditSummaryValue } from '../../platform/audit/sink.contract'
import { digest } from '../../platform/session/session.server'
import { authorizeRequest } from '../../platform/authorization/gate.server'
import { resolvePrincipal } from '../../platform/session/principal.server'
import { auditSink } from '../../infrastructure/firebase/audit.server'
import { firebaseTransaction } from '../../infrastructure/firebase/runtime.server'
import { accounts as accountStore } from '../../modules/identity/adapters/identity-account.outbound'
import { sessions } from '../../infrastructure/firebase/session.server'
import { registry } from '../../modules/organization/adapters/organization-organization.outbound'
import { catalog } from '../../modules/collaboration/adapters/collaboration-catalog.outbound'
import { groups } from '../../modules/enterprise/adapters/enterprise-enterprise.outbound'

// Fail-closed semantic allowlists: read-only governance queries are never audited.
const ENTERPRISE_AUDIT_EVENTS: Readonly<Record<string, string>> = {
  create: 'enterprise.create',
  request: 'enterprise.org-requested',
  approve: 'enterprise.org-approved',
  detach: 'enterprise.org-detached',
  createTeam: 'enterprise.team-created',
  add: 'enterprise.team-member-added',
  drop: 'enterprise.team-member-removed',
  addOwner: 'enterprise.owner-added',
  removeOwner: 'enterprise.owner-removed',
  policy: 'enterprise.policy-updated',
}

const REPOSITORY_AUDIT_EVENTS: Readonly<Record<string, string>> = {
  create: 'repository.create',
  edit: 'repository.edit',
  visibility: 'repository.visibility-changed',
  archive: 'repository.archived',
  unarchive: 'repository.unarchived',
  transfer: 'repository.transferred',
  grant: 'repository.access-granted',
  revoke: 'repository.access-revoked',
  team: 'repository.team-granted',
  unteam: 'repository.team-revoked',
  enterpriseTeam: 'repository.enterprise-team-granted',
  unenterprise: 'repository.enterprise-team-revoked',
}

const ORGANIZATION_AUDIT_EVENTS: Readonly<Record<string, string>> = {
  create: 'organization.create',
  invite: 'organization.member-invited',
  revoke: 'organization.invitation-revoked',
  accept: 'organization.invitation-accepted',
  decline: 'organization.invitation-declined',
  owner: 'organization.member-promoted',
  member: 'organization.member-demoted',
  remove: 'organization.member-removed',
  discussionSource: 'organization.discussion-source-changed',
  basePermission: 'organization.base-permission-changed',
  roleAssignment: 'organization.role-assigned',
}

const ORGANIZATION_TEAM_AUDIT_EVENTS: Readonly<Record<string, string>> = {
  create: 'organization.team-created',
  move: 'organization.team-moved',
  delete: 'organization.team-deleted',
  add: 'organization.team-member-added',
  drop: 'organization.team-member-removed',
  promote: 'organization.team-member-promoted',
  demote: 'organization.team-member-demoted',
}

export function resolveGovernanceAuditAction(
  op: string,
  rawAction: string | undefined,
): string | null {
  if (op === 'enterprise') {
    return rawAction && Object.hasOwn(ENTERPRISE_AUDIT_EVENTS, rawAction)
      ? ENTERPRISE_AUDIT_EVENTS[rawAction]
      : null
  }
  if (op === 'repository') {
    return rawAction && Object.hasOwn(REPOSITORY_AUDIT_EVENTS, rawAction)
      ? REPOSITORY_AUDIT_EVENTS[rawAction]
      : null
  }
  if (op === 'team') {
    return rawAction && Object.hasOwn(ORGANIZATION_TEAM_AUDIT_EVENTS, rawAction)
      ? ORGANIZATION_TEAM_AUDIT_EVENTS[rawAction]
      : null
  }
  return Object.hasOwn(ORGANIZATION_AUDIT_EVENTS, op) ? ORGANIZATION_AUDIT_EVENTS[op] : null
}

function safeAuditId(raw: unknown, fallback = 'unknown'): string {
  if (typeof raw !== 'string') return fallback
  const clean = raw.trim()
  if (!clean || clean.length > 160 || clean.includes('/') || clean.includes('\0')) return fallback
  return clean
}

function scopeFromOrg(org: unknown): AuditScope {
  if (typeof org !== 'string') return { kind: 'system' }
  const clean = org.trim()
  if (!clean || clean.length > 160 || clean.includes('/') || clean.includes('\0')) {
    return { kind: 'system' }
  }
  return { kind: 'organization', id: clean }
}

function safeSummarySegment(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined
  const clean = raw.trim()
  if (!clean || clean.length > 160 || clean.includes('/') || clean.includes('\0')) return undefined
  return clean
}

function repositoryAuditScope(input: RepositoryInput, actor: string): AuditScope {
  if (input.kind === 'organization') return scopeFromOrg(input.ownerId)
  return { kind: 'account', id: actor }
}

async function withGovernanceStores<T>(
  run: (
    repository: ReturnType<typeof accountStore>,
    store: ReturnType<typeof sessions>,
    organizations: ReturnType<typeof registry>,
    repositories: ReturnType<typeof catalog>,
    enterprises: ReturnType<typeof groups>,
    audit: ReturnType<typeof auditSink>,
  ) => Promise<T>,
) {
  return firebaseTransaction((db, tx) =>
    run(
      accountStore(db, tx),
      sessions(db, tx),
      registry(db, tx),
      catalog(db, tx),
      groups(db, tx),
      auditSink(db, tx),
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
      const enterprises = groups(db, tx)
      for (const entSlug of await enterprises.owned(userId)) {
        const group = await enterprises.get(entSlug)
        if (!group) continue
        let otherActive = false
        for (const owner of group.owners) {
          if (owner !== userId && (await eligible(owner))) {
            otherActive = true
            break
          }
        }
        if (!otherActive) throw Error('Last active owner')
      }
      const organizations = registry(db, tx)
      const access = accessQuery(organizations)
      for (const orgSlug of await access.organizations(userId)) {
        if (!(await canManageOrganization(access, orgSlug, userId))) continue
        let otherActive = false
        let cursor = ''
        for (;;) {
          const page = await organizations.list('org', orgSlug, cursor)
          for (const member of page) {
            if (
              member.userId !== userId &&
              member.role === 'owner' &&
              (await eligible(member.userId))
            ) {
              otherActive = true
              break
            }
          }
          if (otherActive || page.length < 25) break
          cursor = orgSlug + '_' + page[24].userId
        }
        if (!otherActive) throw Error('Last active owner')
      }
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

export async function manage(token: string, input: Input & RepositoryInput & EnterpriseInput) {
  const key = await digest(token)
  const { op, id } = input
  if (
    op === 'methods' ||
    op === 'unlink' ||
    op === 'sessions' ||
    op === 'logoutAll' ||
    op === 'end'
  ) {
    return firebaseTransaction(async (db, tx) => {
      const now = Date.now()
      const accounts = accountStore(db, tx)
      const store = sessions(db, tx)
      const snapshot = await store.read(key)
      const request = await authorizeRequest(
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
    async (accounts, store, organizations, repositories, enterprises, audit) => {
      const now = Date.now()
      const snapshot = await store.read(key)
      const eligible = (userId: string) => isEligibleAccount(accounts, userId)
      const request = await authorizeRequest(
        crypto.randomUUID(),
        resolvePrincipal(snapshot, now),
        (p) => eligible(p.userId),
      )
      if (!request?.principal) throw Error('Denied')
      const actor = request.principal.userId
      const access = accessQuery(organizations)
      const enterpriseScope = scopeQuery(enterprises, access)

      const directory = createUserDirectory(
        accounts,
        async (slug) => (await organizations.load(login(slug))) ?? null,
      )

      const reserve = organizationHandles(accounts)
      const rawAction =
        'action' in input && typeof input.action === 'string' ? input.action : undefined
      const auditAction = resolveGovernanceAuditAction(op, rawAction)

      if (auditAction && ['roleAssignment', 'basePermission', 'repository'].includes(op))
        denial = { requestId: request.requestId, principal: { userId: actor }, action: auditAction }
      if (op === 'roleSettings') {
        const data = await handleOrganizationGovernance(
          { organizations, access, eligible, directory, reserve },
          actor,
          input,
        )
        const affiliation = await enterpriseScope.resolve(access.scope(input.org ?? ''), actor)
        if (!('members' in data)) throw Error('Denied')
        const max = affiliation?.policy?.maxBasePermission ?? 'write'
        const review = data.readIssues
          ? []
          : (await repositories.owned('organization:' + access.scope(input.org ?? ''))).map(
              (r) => r.name,
            )
        return { ...data, review, max, effective: capPermission(data.base ?? 'none', max) }
      }
      if (op === 'enterprise') {
        const result = await handleEnterpriseGovernance(
          {
            enterprises,
            access,
            eligible,
            directory,
            organizationMembers: async (org) => {
              const members: Array<string> = []
              let cursor = ''
              do {
                const page = await organizations.list('org', org, cursor)
                members.push(...page.map((member) => member.userId))
                cursor = page.length === 25 ? org + '_' + page[page.length - 1].userId : ''
              } while (cursor)
              return members
            },
          },
          actor,
          input,
        )
        if (auditAction) {
          const entId = safeAuditId(input.enterprise?.toLowerCase(), '')
          const summary: Record<string, AuditSummaryValue> = {}
          const orgSeg = safeSummarySegment(input.org)
          const teamSeg = safeSummarySegment(input.team)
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
                action: auditAction,
                outcome: 'allowed',
                target: { kind: teamSeg ? 'enterprise-team' : 'enterprise', id: teamSeg ?? entId },
                summary: Object.keys(summary).length > 0 ? summary : undefined,
              },
              now,
            )
          }
        }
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
          const repoName = safeAuditId(input.name, actor)
          const summary: Record<string, AuditSummaryValue> = {}
          if ('subject' in result && typeof result.subject === 'string') {
            for (const k of ['repositoryId', 'subject', 'previous', 'next'] as const) {
              const value: unknown = Reflect.get(result, k)
              if (typeof value === 'string' || value === null) summary[k] = value
            }
          }
          const levelSeg = safeSummarySegment(input.level)
          if (levelSeg) summary.level = levelSeg
          const targetOwnerSeg = safeSummarySegment(input.targetOwnerId)
          if (rawAction === 'transfer' && targetOwnerSeg) summary.to = targetOwnerSeg
          const sourceScope = repositoryAuditScope(input, actor)
          recordAudit(
            audit,
            request,
            {
              id: crypto.randomUUID(),
              channel: 'web',
              scope: sourceScope,
              action: auditAction,
              outcome: 'allowed',
              target: { kind: 'repository', id: repoName },
              summary: Object.keys(summary).length > 0 ? summary : undefined,
            },
            now,
          )
          if (rawAction === 'transfer' && input.targetKind === 'organization') {
            const targetScope = scopeFromOrg(input.targetOwnerId)
            if (
              targetScope.kind === 'organization' &&
              (sourceScope.kind !== 'organization' || sourceScope.id !== targetScope.id)
            ) {
              recordAudit(
                audit,
                request,
                {
                  id: crypto.randomUUID(),
                  channel: 'web',
                  scope: targetScope,
                  action: auditAction,
                  outcome: 'allowed',
                  target: { kind: 'repository', id: repoName },
                  summary: Object.keys(summary).length > 0 ? summary : undefined,
                },
                now,
              )
            }
          }
        }
        return result
      }
      const result = await handleOrganizationGovernance(
        {
          organizations,
          access,
          eligible,
          directory,
          reserve,
          discussionSource: async (org, name) => {
            if (!/^[-a-z0-9_.]{1,100}$/.test(name)) throw Error('Invalid repository')
            const source = await repositories.load('organization:' + org, name)
            if (!source) throw Error('Denied')
            return source.repositoryId
          },
          prepareCleanup: (org, kind, target) => prepareDeparture(repositories, org, kind, target),
        },
        actor,
        input,
      )
      if (auditAction) {
        const orgScope = scopeFromOrg(input.org)
        const teamSeg = safeSummarySegment(input.team)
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
