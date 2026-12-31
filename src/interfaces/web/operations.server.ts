import {
  attendanceLocations,
  attendanceSettlementSource,
  attendances,
  completedAttendanceChoices,
} from '../../modules/attendance/adapters/attendance-record.outbound'
import { attendanceOperations } from '../../modules/attendance/application/attendance-record.services'
import { anyRepositoryAccess } from '../../modules/collaboration/application/collaboration-repository.queries'
import {
  compensations,
  listJobGrades,
  pendingCompensations,
} from '../../modules/compensation/adapters/compensation-record.outbound'
import {
  pendingSalaryBands,
  salaryBandVersions,
} from '../../modules/compensation/adapters/compensation-salary-band-version.outbound'
import { salaryBands } from '../../modules/compensation/adapters/compensation-salary-band.outbound'
import { executeCompensation } from '../../modules/compensation/application/compensation-compensation.commands'
import { compensationRatePort } from '../../modules/compensation/application/compensation-record.services'
import { manageSalaryBand } from '../../modules/compensation/application/compensation-salary-band.commands'
import { scopeQuery } from '../../modules/enterprise/application/enterprise-scope.queries'
import { wallets } from '../../modules/finance/adapters/finance-wallet.outbound'
import {
  financeTransferPort,
  walletOperations,
} from '../../modules/finance/application/finance-wallet.services'
import { canIssueContribution } from '../../modules/finance/domain/finance-issuance.policies'
import {
  isEligibleAccount,
  loadCurrentAccountView,
} from '../../modules/identity/application/identity-account.services'
import {
  accessQuery,
  canManageOrganization,
  organizationAuthority,
} from '../../modules/organization/application/organization-access.queries'
import {
  settlementChoices,
  settlements,
} from '../../modules/payroll/adapters/payroll-settlement.outbound'
import { executePayroll } from '../../modules/payroll/application/payroll-settlement.commands'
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
import { parseWorkforce, validateWorkforceResult } from './workspace-contract'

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

// Authenticated operations compose finance, attendance, compensation, and payroll in one transaction.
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
    const organizations = registry(db, tx)
    const access = accessQuery(organizations)
    const compensationStore = compensations(db, tx)
    const checkMemberCompensation = async (request: {
      actorAccountId: string
      organizationId: string
      accountId?: string
      membershipRevision?: string
    }) =>
      request.actorAccountId === actor &&
      (await canManageOrganization(access, request.organizationId, actor)) &&
      (!request.accountId ||
        ((await isEligibleAccount(accounts, request.accountId)) &&
          (await access.membership(request.organizationId, request.accountId)) ===
            request.membershipRevision))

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
              const page = await organizations.list('org', org, cursor)
              const entries = await Promise.all(
                page.map(async ({ userId }) => {
                  const account = await loadCurrentAccountView(accounts, userId)
                  return account
                    ? { id: userId, label: account.handle ? '@' + account.handle : userId }
                    : null
                }),
              )
              for (const entry of entries) if (entry) members.push(entry)
              if (page.length < 25) {
                cursor = ''
                continue
              }
              cursor = org + '_' + page[page.length - 1].userId
            } while (cursor)
          }
          const rows = owner ? await settlementChoices(db, tx, org, actor) : []
          const completed = owner ? await completedAttendanceChoices(db, tx, org) : []
          const labels = new Map(members.map((member) => [member.id, member.label]))
          const memberLabel = (id: string) => labels.get(id) ?? id
          const settled = new Set(rows.map((entry) => entry.attendanceId))
          const compensationRequests = owner
            ? (
                await Promise.all(
                  (await pendingCompensations(db, tx, org, actor)).map(async (request) => {
                    if (
                      !(await checkMemberCompensation({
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
                      label: memberLabel(accountId),
                      jobGradeId,
                      rate,
                      effectiveFrom,
                    }
                  }),
                )
              ).filter((request) => request !== null)
            : []
          return {
            settlementRows: rows.map((entry) => ({
              attendanceId: entry.attendanceId,
              label: memberLabel(entry.accountId),
              amount: entry.amount,
              canDecide: entry.canDecide,
              canPay: entry.canPay,
            })),
            completedAttendances: completed
              .filter((entry) => !settled.has(entry.id))
              .map((entry) => ({
                id: entry.id,
                label: memberLabel(entry.accountId),
                clockInAt: entry.clockInAt,
                clockOutAt: entry.clockOutAt,
              })),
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
            compensationRequests,
          }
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
            const revision = await access.membership(org, actor)
            return (
              !!revision &&
              (!current || current.membershipRevision === revision) &&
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
        case 'createGrade':
        case 'proposeSalaryBand':
        case 'decideSalaryBand':
        case 'proposeCompensation':
        case 'decideCompensation':
          return executeCompensation(row, {
            actor,
            access,
            now,
            store: compensationStore,
            bands: salaryBands(db, tx),
            versions: salaryBandVersions(db, tx),
            permitted: checkMemberCompensation,
            writeAudit,
          })
        case 'proposeSettlement':
        case 'decideSettlement':
        case 'paySettlement':
          return executePayroll(row, {
            actor,
            now,
            payments: settlements(db, tx),
            finance: financeTransferPort(
              wallets(db, tx),
              async (request) =>
                request.action === 'transfer' &&
                request.actorAccountId === actor &&
                request.budgetId === undefined &&
                request.owner.kind === 'organization' &&
                request.target.kind === 'account' &&
                (await canManageOrganization(access, request.owner.organizationId, actor)),
            ),
            attendanceSource: attendanceSettlementSource(db, tx),
            compensationRates: compensationRatePort(compensationStore),
            permitted: async (request) =>
              request.actorAccountId === actor &&
              (await canManageOrganization(access, request.organizationId, actor)),
            writeAudit,
          })
      }
    }
    return validateWorkforceResult(row, await execute())
  })
}
