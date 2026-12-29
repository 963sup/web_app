import {
  pendingSalaryBands,
  salaryBandVersions,
} from '../../modules/operations/adapters/operations-salary-band-version.outbound'
import { salaryBandVersionOperations } from '../../modules/operations/application/operations-salary-band-version.services'
import {
  attendanceLocations,
  attendances,
} from '../../modules/operations/adapters/operations-attendance.outbound'
import { attendanceOperations } from '../../modules/operations/application/operations-attendance.services'
import { anyRepositoryAccess } from '../../modules/collaboration/application/collaboration-repository.queries'
import {
  compensations,
  completedAttendanceChoices,
  listJobGrades,
  pendingCompensations,
} from '../../modules/operations/adapters/operations-compensation.outbound'
import {
  settlementChoices,
  settlements,
} from '../../modules/operations/adapters/operations-settlement.outbound'
import { compensationOperations } from '../../modules/operations/application/operations-compensation.services'
import { settlementOperations } from '../../modules/operations/application/operations-settlement.services'
import { salaryBands } from '../../modules/operations/adapters/operations-salary-band.outbound'
import { manageSalaryBand } from '../../modules/operations/application/operations-salary-band.commands'
import { wallets } from '../../modules/operations/adapters/operations-wallet.outbound'
import { walletOperations } from '../../modules/operations/application/operations-wallet.services'
import { canIssueContribution } from '../../modules/operations/domain/operations-issuance.policies'
import { sessionPort } from './session.server'
import { handleCollaborationGovernance } from '../../modules/collaboration/adapters/collaboration-governance.inbound'
import { prepareDeparture } from '../../modules/collaboration/application/collaboration-repository.commands'
import type { RepositoryInput } from '../../modules/collaboration/application/collaboration-repository.commands'
import { handleEnterpriseGovernance } from '../../modules/enterprise/adapters/enterprise-governance.inbound'
import type { EnterpriseInput } from '../../modules/enterprise/application/enterprise-enterprise.commands'
import { scopeQuery } from '../../modules/enterprise/application/enterprise-scope.queries'
import {
  changeAccountStatus,
  handleAccountMethods,
  handleAccountSessions,
  isEligibleAccount,
  loadCurrentAccountView,
} from '../../modules/identity/application/identity-account.services'
import { createUserDirectory } from '../../modules/identity/application/identity-directory.services'
import { handleOrganizationGovernance } from '../../modules/organization/adapters/organization-governance.inbound'
import { accessQuery } from '../../modules/organization/application/organization-access.queries'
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

const READ_ONLY_GOVERNANCE_ACTIONS = new Set([
  'list',
  'get',
  'view',
  'details',
  'members',
  'teams',
  'invitations',
  'mine',
  'shared',
  'overview',
  'search',
  'candidates',
])

function safeAuditId(raw: unknown, fallback = 'unknown'): string {
  if (typeof raw !== 'string') return fallback
  const clean = raw.trim()
  if (!clean || clean.length > 160 || clean.includes('/') || clean.includes('\0')) return fallback
  return clean
}

function toAuditActionSegment(value: string): string {
  const kebab = value.replaceAll(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase()
  return /^[a-z][a-z0-9-]*$/.test(kebab) ? kebab : 'unknown'
}

function scopeFromOrg(org: unknown): AuditScope {
  if (typeof org !== 'string') return { kind: 'system' }
  const clean = org.trim()
  if (!clean || clean.length > 160 || clean.includes('/') || clean.includes('\0')) {
    return { kind: 'system' }
  }
  return { kind: 'organization', id: clean }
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
    await changeAccountStatus(
      accountStore(db, tx),
      sessionPort(sessions(db, tx)),
      userId,
      status,
      now,
    )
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

      const rawAction =
        'action' in input && typeof input.action === 'string' ? input.action : undefined
      const shouldAudit = !rawAction || !READ_ONLY_GOVERNANCE_ACTIONS.has(rawAction)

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
        if (shouldAudit) {
          const entId = safeAuditId('enterprise' in input ? input.enterprise : undefined, actor)
          recordAudit(
            audit,
            request,
            {
              id: crypto.randomUUID(),
              channel: 'web',
              scope: entId !== actor ? { kind: 'enterprise', id: entId } : { kind: 'system' },
              action: 'enterprise.govern',
              outcome: 'allowed',
              target: { kind: 'enterprise', id: entId },
              summary: rawAction ? { subAction: rawAction } : undefined,
            },
            now,
          )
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
            organizationTeams: async (org) =>
              (await organizations.teams(org).all()).map((team) => team.team),
            enterpriseTeams: async (org) => {
              const link = await enterprises.link(org)
              return link?.active ? enterprises.teams(link.enterprise) : []
            },
          },
          actor,
          input,
        )
        if (shouldAudit) {
          const repoName = safeAuditId('name' in input ? input.name : undefined, actor)
          recordAudit(
            audit,
            request,
            {
              id: crypto.randomUUID(),
              channel: 'web',
              scope: scopeFromOrg('org' in input ? input.org : undefined),
              action: 'repository.govern',
              outcome: 'allowed',
              target: { kind: 'repository', id: repoName },
              summary: rawAction ? { subAction: rawAction } : undefined,
            },
            now,
          )
        }
        return result
      }
      const result = await handleOrganizationGovernance(
        {
          organizations,
          access,
          eligible,
          directory,
          prepareCleanup: (org, kind, target) => prepareDeparture(repositories, org, kind, target),
        },
        actor,
        input,
      )
      if (shouldAudit) {
        const orgScope = scopeFromOrg('org' in input ? input.org : undefined)
        const targetId = orgScope.kind === 'organization' ? orgScope.id : safeAuditId(op, actor)
        recordAudit(
          audit,
          request,
          {
            id: crypto.randomUUID(),
            channel: 'web',
            scope: orgScope,
            action: 'organization.govern',
            outcome: 'allowed',
            target: { kind: 'organization', id: targetId },
            summary: {
              op: safeAuditId(op),
              ...(rawAction ? { subAction: rawAction } : {}),
            },
          },
          now,
        )
      }
      return result
    },
  )
}

// Trusted server entry only; no public route exposes issuance.
export async function issueContribution(token: string, transactionId: string, amount: number) {
  const key = await digest(token)
  const now = Date.now()
  return firebaseTransaction(async (db, tx) => {
    const principal = resolvePrincipal(await sessions(db, tx).read(key), now)
    const actor = principal?.userId
    if (
      !actor ||
      !canIssueContribution(
        process.env.WEB_APP_CONTRIBUTION_ISSUER_ACCOUNT_ID,
        actor,
        await isEligibleAccount(accountStore(db, tx), actor),
      )
    )
      throw Error('Denied')
    const result = await walletOperations(wallets(db, tx), (request) =>
      Promise.resolve(request.action === 'issue' && request.actorAccountId === actor),
    ).issue(transactionId, amount, actor)
    recordAudit(
      auditSink(db, tx),
      { requestId: crypto.randomUUID(), principal: { userId: actor } },
      {
        id: crypto.randomUUID(),
        channel: 'system',
        scope: { kind: 'system' },
        action: 'wallet.issue',
        outcome: 'allowed',
        target: { kind: 'transaction', id: safeAuditId(transactionId) },
        summary: { amount },
      },
      now,
    )
    return result
  })
}

// Salary bands use the same verified session and organization authority in one transaction.
export async function salaryBandOperation(token: string, input: unknown) {
  const key = await digest(token)
  return firebaseTransaction(async (db, tx) => {
    const principal = resolvePrincipal(await sessions(db, tx).read(key), Date.now())
    if (!principal || !(await isEligibleAccount(accountStore(db, tx), principal.userId)))
      throw Error('Denied')
    return manageSalaryBand(
      salaryBands(db, tx),
      accessQuery(registry(db, tx)),
      principal.userId,
      input,
    )
  })
}

// Authenticated operations use the existing organization authority and a single transaction.
export async function workforceOperation(token: string, input: unknown) {
  if (!input || typeof input !== 'object') throw Error('Invalid operation')
  const row = input as Record<string, unknown>
  function str(name: string) {
    const value = row[name]
    if (typeof value !== 'string' || !value.trim() || value.length > 2000)
      throw Error('Invalid input')
    return value
  }
  function num(name: string) {
    const value = row[name]
    if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0)
      throw Error('Invalid input')
    return value
  }
  function decision() {
    const value = str('status')
    if (value !== 'approved' && value !== 'rejected') throw Error('Invalid decision')
    return value
  }
  const key = await digest(token)
  return firebaseTransaction(async (db, tx) => {
    const now = Date.now()
    const requestId = crypto.randomUUID()
    const principal = resolvePrincipal(await sessions(db, tx).read(key), now)
    const accounts = accountStore(db, tx)
    if (!principal || !(await isEligibleAccount(accounts, principal.userId))) throw Error('Denied')
    const actor = principal.userId
    const audit = auditSink(db, tx)
    const writeAudit = (
      actionName: string,
      targetKind: string,
      targetId: string,
      orgId?: unknown,
      summary?: Record<string, AuditSummaryValue>,
    ) => {
      recordAudit(
        audit,
        { requestId, principal },
        {
          id: crypto.randomUUID(),
          channel: 'web',
          scope: scopeFromOrg(orgId),
          action: 'workforce.' + toAuditActionSegment(actionName),
          outcome: 'allowed',
          target: { kind: targetKind, id: safeAuditId(targetId, actor) },
          summary,
        },
        now,
      )
    }
    const access = accessQuery(registry(db, tx))
    const source = compensations(db, tx)
    async function permitted(request: {
      actorAccountId: string
      organizationId: string
      accountId?: string
      membershipRevision?: string
    }) {
      return (
        request.actorAccountId === actor &&
        (await access.role(access.scope(request.organizationId), actor)) === 'owner' &&
        (!request.accountId ||
          ((await isEligibleAccount(accounts, request.accountId)) &&
            (await access.membership(request.organizationId, request.accountId)) ===
              request.membershipRevision))
      )
    }
    const compensation = compensationOperations(source, salaryBands(db, tx), permitted, actor)
    const settlement = settlementOperations(
      settlements(db, tx),
      wallets(db, tx),
      (request) =>
        permitted({
          actorAccountId: request.actorAccountId,
          organizationId: request.organizationId,
        }),
      async (request) =>
        request.action === 'transfer' &&
        request.actorAccountId === actor &&
        request.budgetId === undefined &&
        request.owner.kind === 'organization' &&
        request.target.kind === 'account' &&
        (await permitted({
          actorAccountId: actor,
          organizationId: request.owner.organizationId,
          // Historical settlement eligibility comes from the approved settlement.
        })),
      actor,
      source,
    )
    switch (row.action) {
      case 'view': {
        const org = access.scope(str('organizationId'))
        if (!(await access.membership(org, actor))) throw Error('Denied')
        const active = await attendances(db, tx).active(actor)
        const owner = (await access.role(org, actor)) === 'owner'
        const members: Array<{ id: string; label: string }> = []
        if (owner) {
          let cursor = ''
          do {
            const page = await registry(db, tx).list('org', org, cursor)
            for (const member of page) {
              const account = await loadCurrentAccountView(accounts, member.userId)
              if (account)
                members.push({
                  id: member.userId,
                  label: account.handle ? '@' + account.handle : member.userId,
                })
            }
            if (page.length < 25) {
              cursor = ''
              continue
            }
            cursor = org + '_' + page[page.length - 1].userId
          } while (cursor)
        }
        const settlementRows = owner ? await settlementChoices(db, tx, org, actor) : []
        const completed = owner ? await completedAttendanceChoices(db, tx, org) : []
        const memberLabel = (id: string) => members.find((member) => member.id === id)?.label ?? id
        return {
          settlementRows: settlementRows.map((entry) => ({
            ...entry,
            label: memberLabel(entry.accountId),
          })),
          completedAttendances: completed
            .filter((entry) => !settlementRows.some((record) => record.attendanceId === entry.id))
            .map((entry) => ({ ...entry, label: memberLabel(entry.accountId) })),
          members,
          activeLocationPolicy: active
            ? await attendanceLocations(db, tx).policy(active.segments.at(-1)!.repositoryId)
            : null,
          attendance: active
            ? { organizationId: active.organizationId, clockInAt: active.clockInAt }
            : null,
          grades: owner ? await listJobGrades(db, tx, org) : [],
          bands: owner ? await salaryBands(db, tx).list(org) : [],
          salaryRequests: owner ? await pendingSalaryBands(db, tx, org, actor) : [],
          compensationRequests: owner
            ? (
                await Promise.all(
                  (await pendingCompensations(db, tx, org, actor)).map(async (request) => {
                    if (
                      !(await permitted({
                        actorAccountId: actor,
                        organizationId: org,
                        accountId: request.accountId,
                        membershipRevision: request.membershipRevision,
                      }))
                    )
                      return null
                    const { id, accountId, jobGradeId, rate, effectiveFrom } = request
                    return {
                      id,
                      accountId,
                      label: members.find((member) => member.id === accountId)?.label ?? accountId,
                      jobGradeId,
                      rate,
                      effectiveFrom,
                    }
                  }),
                )
              ).filter((request) => request !== null)
            : [],
        }
      }
      case 'proposeSalaryBand':
      case 'decideSalaryBand': {
        const operations = salaryBandVersionOperations(
          salaryBandVersions(db, tx),
          salaryBands(db, tx),
          source,
          (org) => permitted({ actorAccountId: actor, organizationId: org }),
          actor,
        )
        if (row.action === 'decideSalaryBand') {
          const id = str('id')
          const status = decision()
          const result = await operations.decide(id, status, now, str('reason'))
          writeAudit('decideSalaryBand', 'salary-band', id, undefined, { decision: status })
          return result
        }
        const org = access.scope(str('organizationId'))
        const id = crypto.randomUUID()
        const result = await operations.propose(
          id,
          {
            organizationId: org,
            jobGradeId: str('jobGradeId'),
            minimum: num('minimum'),
            midpoint: num('midpoint'),
            maximum: num('maximum'),
          },
          now,
        )
        writeAudit('proposeSalaryBand', 'salary-band', id, org)
        return result
      }
      case 'locationPolicy':
      case 'configureLocationPolicy': {
        const org = access.scope(str('organizationId'))
        const repoAccess = anyRepositoryAccess(
          catalog(db, tx),
          access,
          actor,
          scopeQuery(groups(db, tx), access),
        )
        const target = await repoAccess('organization', org, str('repositoryName'))
        if (target.permission === 'read' || !(await access.membership(org, actor)))
          throw Error('Denied')
        const locations = attendanceLocations(db, tx)
        if (row.action === 'locationPolicy') return locations.policy(target.repositoryId)
        if ((await access.role(org, actor)) !== 'owner') throw Error('Denied')
        const result = locations.configure(target.repositoryId, row.policy)
        writeAudit('configureLocationPolicy', 'repository', target.repositoryId, org)
        return result
      }
      case 'clockIn':
      case 'transferAttendance':
      case 'clockOut': {
        const store = attendances(db, tx)
        const current = row.action === 'clockIn' ? null : await store.active(actor)
        const org = current?.organizationId ?? access.scope(str('organizationId'))
        const repoAccess = anyRepositoryAccess(
          catalog(db, tx),
          access,
          actor,
          scopeQuery(groups(db, tx), access),
        )
        const target =
          row.action === 'clockOut'
            ? null
            : await repoAccess('organization', org, str('repositoryName'))
        const operations = attendanceOperations(store, actor, async (request) => {
          if (request.accountId !== actor || request.organizationId !== org) return false
          if (request.action === 'clockOut') return true
          return (
            !!(await access.membership(org, actor)) &&
            (!current || current.membershipRevision === (await access.membership(org, actor))) &&
            !!target &&
            target.repositoryId === request.repositoryId &&
            target.permission !== 'read'
          )
        })
        const repositoryId =
          row.action === 'clockOut' ? current?.segments.at(-1)?.repositoryId : target?.repositoryId
        if (!repositoryId) throw Error('Denied')
        const locations = attendanceLocations(db, tx)
        const policy = await locations.policy(repositoryId)
        const evidence = locations.verify(policy, row.location, now)
        if (row.action === 'clockOut') {
          const result = await operations.clockOut(now)
          locations.record(result.id, 'clockOut', repositoryId, now, policy, evidence)
          writeAudit('clockOut', 'attendance', result.id, org, { repositoryId })
          return result
        }
        if (!target) throw Error('Denied')
        if (row.action === 'clockIn') {
          const membershipRevision = await access.membership(org, actor)
          if (!membershipRevision) throw Error('Denied')
          const result = await operations.clockIn(
            crypto.randomUUID(),
            org,
            crypto.randomUUID(),
            target.repositoryId,
            now,
            membershipRevision,
          )
          locations.record(result.id, 'clockIn', repositoryId, now, policy, evidence)
          writeAudit('clockIn', 'attendance', result.id, org, { repositoryId })
          return result
        }
        const result = await operations.transfer(crypto.randomUUID(), target.repositoryId, now)
        locations.record(result.id, 'transferAttendance', repositoryId, now, policy, evidence)
        writeAudit('transferAttendance', 'attendance', result.id, org, { repositoryId })
        return result
      }
      case 'createGrade': {
        const org = access.scope(str('organizationId'))
        const id = crypto.randomUUID()
        const result = await compensation.createGrade({
          id,
          organizationId: org,
          code: str('code'),
          name: str('name'),
          rank: num('rank'),
          description: typeof row.description === 'string' ? row.description : '',
        })
        writeAudit('createGrade', 'job-grade', id, org)
        return result
      }
      case 'proposeCompensation': {
        const org = access.scope(str('organizationId'))
        const targetAccountId = str('accountId')
        const membershipRevision = await access.membership(org, targetAccountId)
        if (!membershipRevision) throw Error('Denied')
        const id = crypto.randomUUID()
        const rate = num('rate')
        const result = await compensation.propose(
          {
            id,
            organizationId: org,
            accountId: targetAccountId,
            membershipRevision,
            jobGradeId: str('jobGradeId'),
            rate,
            effectiveFrom: num('effectiveFrom'),
          },
          now,
        )
        writeAudit('proposeCompensation', 'compensation', id, org, { rate })
        return result
      }
      case 'decideCompensation': {
        const id = str('id')
        const status = decision()
        const result = await compensation.decide(id, status, now, str('reason'))
        writeAudit('decideCompensation', 'compensation', id, undefined, { decision: status })
        return result
      }
      case 'proposeSettlement': {
        const attendanceId = str('attendanceId')
        const result = await settlement.propose(attendanceId, now)
        writeAudit('proposeSettlement', 'settlement', attendanceId)
        return result
      }
      case 'decideSettlement': {
        const attendanceId = str('attendanceId')
        const status = decision()
        const result = await settlement.decide(attendanceId, status, now, str('reason'))
        writeAudit('decideSettlement', 'settlement', attendanceId, undefined, { decision: status })
        return result
      }
      case 'paySettlement': {
        const attendanceId = str('attendanceId')
        const result = await settlement.pay(attendanceId, now)
        writeAudit('paySettlement', 'settlement', attendanceId)
        return result
      }
      default:
        throw Error('Invalid operation')
    }
  })
}
