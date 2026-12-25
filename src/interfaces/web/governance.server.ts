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
import { withIdentityStores } from '../../modules/identity/infrastructure/identity-store.di'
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
import { digest } from '../../platform/session/session.server'
import { authorizeRequest } from '../../platform/authorization/gate.server'
import { resolvePrincipal } from '../../platform/session/principal.server'
import { firebaseTransaction } from '../../infrastructure/firebase/runtime.server'
import { accounts as accountStore } from '../../modules/identity/adapters/identity-account.outbound'
import { sessions } from '../../infrastructure/firebase/session.server'
import { registry } from '../../modules/organization/adapters/organization-organization.outbound'
import { catalog } from '../../modules/collaboration/adapters/collaboration-catalog.outbound'
import { groups } from '../../modules/enterprise/adapters/enterprise-enterprise.outbound'

async function withGovernanceStores<T>(
  run: (
    repository: ReturnType<typeof accountStore>,
    store: ReturnType<typeof sessions>,
    organizations: ReturnType<typeof registry>,
    repositories: ReturnType<typeof catalog>,
    enterprises: ReturnType<typeof groups>,
  ) => Promise<T>,
) {
  return firebaseTransaction((db, tx) =>
    run(accountStore(db, tx), sessions(db, tx), registry(db, tx), catalog(db, tx), groups(db, tx)),
  )
}

// Trusted operations only. No public route accepts status changes.
export async function changeStatus(userId: string, status: 'active' | 'suspended') {
  await withIdentityStores((accounts, store) =>
    changeAccountStatus(accounts, sessionPort(store), userId, status, Date.now()),
  )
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
    return withIdentityStores(async (accounts, store) => {
      const now = Date.now()
      const snapshot = await store.read(key)
      const request = await authorizeRequest(
        crypto.randomUUID(),
        resolvePrincipal(snapshot, now),
        (p) => isEligibleAccount(accounts, p.userId),
      )
      if (!request?.principal) throw Error('Denied')
      const actor = request.principal.userId
      const sessionAccess = sessionPort(store)
      if (op === 'methods' || op === 'unlink')
        return handleAccountMethods(accounts, sessionAccess, actor, key, op, id, now)
      return handleAccountSessions(sessionAccess, actor, key, op, id, now)
    })
  }
  return withGovernanceStores(async (accounts, store, organizations, repositories, enterprises) => {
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

    if (op === 'enterprise') {
      return handleEnterpriseGovernance(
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
    }
    if (op === 'repository') {
      return handleCollaborationGovernance(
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
    }
    return handleOrganizationGovernance(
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
  })
}

// Trusted server entry only; no public route exposes issuance.
export async function issueContribution(token: string, transactionId: string, amount: number) {
  const key = await digest(token)
  return firebaseTransaction(async (db, tx) => {
    const principal = resolvePrincipal(await sessions(db, tx).read(key), Date.now())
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
    return walletOperations(wallets(db, tx), (request) =>
      Promise.resolve(request.action === 'issue' && request.actorAccountId === actor),
    ).issue(transactionId, amount, actor)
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
    const principal = resolvePrincipal(await sessions(db, tx).read(key), now)
    const accounts = accountStore(db, tx)
    if (!principal || !(await isEligibleAccount(accounts, principal.userId))) throw Error('Denied')
    const actor = principal.userId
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
        if (row.action === 'decideSalaryBand')
          return operations.decide(str('id'), decision(), now, str('reason'))
        return operations.propose(
          crypto.randomUUID(),
          {
            organizationId: access.scope(str('organizationId')),
            jobGradeId: str('jobGradeId'),
            minimum: num('minimum'),
            midpoint: num('midpoint'),
            maximum: num('maximum'),
          },
          now,
        )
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
        return locations.configure(target.repositoryId, row.policy)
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
          return result
        }
        const result = await operations.transfer(crypto.randomUUID(), target.repositoryId, now)
        locations.record(result.id, 'transferAttendance', repositoryId, now, policy, evidence)
        return result
      }
      case 'createGrade':
        return compensation.createGrade({
          id: crypto.randomUUID(),
          organizationId: access.scope(str('organizationId')),
          code: str('code'),
          name: str('name'),
          rank: num('rank'),
          description: typeof row.description === 'string' ? row.description : '',
        })
      case 'proposeCompensation': {
        const membershipRevision = await access.membership(
          access.scope(str('organizationId')),
          str('accountId'),
        )
        if (!membershipRevision) throw Error('Denied')
        return compensation.propose(
          {
            id: crypto.randomUUID(),
            organizationId: access.scope(str('organizationId')),
            accountId: str('accountId'),
            membershipRevision,
            jobGradeId: str('jobGradeId'),
            rate: num('rate'),
            effectiveFrom: num('effectiveFrom'),
          },
          now,
        )
      }
      case 'decideCompensation':
        return compensation.decide(str('id'), decision(), now, str('reason'))
      case 'proposeSettlement':
        return settlement.propose(str('attendanceId'), now)
      case 'decideSettlement':
        return settlement.decide(str('attendanceId'), decision(), now, str('reason'))
      case 'paySettlement':
        return settlement.pay(str('attendanceId'), now)
      default:
        throw Error('Invalid operation')
    }
  })
}
