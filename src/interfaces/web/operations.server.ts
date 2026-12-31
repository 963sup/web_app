import {
  parseWorkforce,
  validateWorkforceResult,
} from '../../modules/operations/application/operations-api.dtos'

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
import { scopeQuery } from '../../modules/enterprise/application/enterprise-scope.queries'
import {
  isEligibleAccount,
  loadCurrentAccountView,
} from '../../modules/identity/application/identity-account.services'
import {
  accessQuery,
  canManageOrganization,
  organizationAuthority,
} from '../../modules/organization/application/organization-access.queries'
import { recordAudit } from '../../platform/audit/record.server'
import type { AuditScope, AuditSummaryValue } from '../../platform/audit/sink.contract'
import { digest } from '../../platform/session/session.server'
import { resolvePrincipal } from '../../platform/session/principal.server'
import { auditSink } from '../../infrastructure/firebase/audit.server'
import { firebaseTransaction } from '../../infrastructure/firebase/runtime.server'
import { accounts as accountStore } from '../../modules/identity/adapters/identity-account.outbound'
import { sessions } from '../../infrastructure/firebase/session.server'
import { registry } from '../../modules/organization/adapters/organization-organization.outbound'
import { catalog } from '../../modules/collaboration/adapters/collaboration-catalog.outbound'
import { groups } from '../../modules/enterprise/adapters/enterprise-enterprise.outbound'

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

function str(value: string) {
  if (!value.trim() || value.length > 2000) throw Error('Invalid input')
  return value
}
function num(value: number) {
  if (!Number.isSafeInteger(value) || value < 0) throw Error('Invalid input')
  return value
}
// Authenticated operations use the existing organization authority and a single transaction.
export async function workforceOperation(token: string, input: unknown) {
  const row = parseWorkforce(input)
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
        (await canManageOrganization(access, request.organizationId, actor)) &&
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
    async function execute() {
      switch (row.action) {
        case 'view': {
          const org = access.scope(str(row.organizationId))
          const { canRead, canAdmin: owner } = await organizationAuthority(access, org, actor)
          if (!canRead) throw Error('Denied')
          const active = await attendances(db, tx).active(actor)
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
          const memberLabel = (id: string) =>
            members.find((member) => member.id === id)?.label ?? id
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
                        label:
                          members.find((member) => member.id === accountId)?.label ?? accountId,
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
            const id = str(row.id)
            const status = row.status
            const result = await operations.decide(id, status, now, str(row.reason))
            writeAudit('decideSalaryBand', 'salary-band', id, undefined, { decision: status })
            return result
          }
          const org = access.scope(str(row.organizationId))
          const id = crypto.randomUUID()
          const result = await operations.propose(
            id,
            {
              organizationId: org,
              jobGradeId: str(row.jobGradeId),
              minimum: num(row.minimum),
              midpoint: num(row.midpoint),
              maximum: num(row.maximum),
            },
            now,
          )
          writeAudit('proposeSalaryBand', 'salary-band', id, org)
          return result
        }
        case 'locationPolicy':
        case 'configureLocationPolicy': {
          const org = access.scope(str(row.organizationId))
          const repoAccess = anyRepositoryAccess(
            catalog(db, tx),
            access,
            actor,
            scopeQuery(groups(db, tx), access),
          )
          const target = await repoAccess('organization', org, str(row.repositoryName))
          if (!target.abilities.write || target.archived || !(await access.membership(org, actor)))
            throw Error('Denied')
          const locations = attendanceLocations(db, tx)
          if (row.action === 'locationPolicy') return locations.policy(target.repositoryId)
          if (!(await canManageOrganization(access, org, actor))) throw Error('Denied')
          const result = locations.configure(target.repositoryId, row.policy)
          writeAudit('configureLocationPolicy', 'repository', target.repositoryId, org)
          return result
        }
        case 'clockIn':
        case 'transferAttendance':
        case 'clockOut': {
          const store = attendances(db, tx)
          const current = row.action === 'clockIn' ? null : await store.active(actor)
          const org = current?.organizationId ?? access.scope(str(row.organizationId))
          const repoAccess = anyRepositoryAccess(
            catalog(db, tx),
            access,
            actor,
            scopeQuery(groups(db, tx), access),
          )
          const target =
            row.action === 'clockOut'
              ? null
              : await repoAccess('organization', org, str(row.repositoryName))
          const operations = attendanceOperations(store, actor, async (request) => {
            if (request.accountId !== actor || request.organizationId !== org) return false
            if (request.action === 'clockOut') return true
            return (
              !!(await access.membership(org, actor)) &&
              (!current || current.membershipRevision === (await access.membership(org, actor))) &&
              !!target &&
              target.repositoryId === request.repositoryId &&
              target.abilities.write &&
              !target.archived
            )
          })
          const repositoryId =
            row.action === 'clockOut'
              ? current?.segments.at(-1)?.repositoryId
              : target?.repositoryId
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
          const org = access.scope(str(row.organizationId))
          const id = crypto.randomUUID()
          const result = await compensation.createGrade({
            id,
            organizationId: org,
            code: str(row.code),
            name: str(row.name),
            rank: num(row.rank),
            description: typeof row.description === 'string' ? row.description : '',
          })
          writeAudit('createGrade', 'job-grade', id, org)
          return result
        }
        case 'proposeCompensation': {
          const org = access.scope(str(row.organizationId))
          const targetAccountId = str(row.accountId)
          const membershipRevision = await access.membership(org, targetAccountId)
          if (!membershipRevision) throw Error('Denied')
          const id = crypto.randomUUID()
          const rate = num(row.rate)
          const result = await compensation.propose(
            {
              id,
              organizationId: org,
              accountId: targetAccountId,
              membershipRevision,
              jobGradeId: str(row.jobGradeId),
              rate,
              effectiveFrom: num(row.effectiveFrom),
            },
            now,
          )
          writeAudit('proposeCompensation', 'compensation', id, org, { rate })
          return result
        }
        case 'decideCompensation': {
          const id = str(row.id)
          const status = row.status
          const result = await compensation.decide(id, status, now, str(row.reason))
          writeAudit('decideCompensation', 'compensation', id, undefined, { decision: status })
          return result
        }
        case 'proposeSettlement': {
          const attendanceId = str(row.attendanceId)
          const result = await settlement.propose(attendanceId, now)
          writeAudit('proposeSettlement', 'settlement', attendanceId)
          return result
        }
        case 'decideSettlement': {
          const attendanceId = str(row.attendanceId)
          const status = row.status
          const result = await settlement.decide(attendanceId, status, now, str(row.reason))
          writeAudit('decideSettlement', 'settlement', attendanceId, undefined, {
            decision: status,
          })
          return result
        }
        case 'paySettlement': {
          const attendanceId = str(row.attendanceId)
          const result = await settlement.pay(attendanceId, now)
          writeAudit('paySettlement', 'settlement', attendanceId)
          return result
        }
        default:
          throw Error('Invalid operation')
      }
    }
    return validateWorkforceResult(row, await execute())
  })
}
