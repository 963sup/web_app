import { jobReader } from '../../modules/workforce/adapters/workforce-position.outbound'
import {
  attendanceLocations,
  attendanceSettlementSource,
  attendances,
  completedAttendanceChoices,
} from '../../modules/attendance/adapters/attendance-record.outbound'
import { recordAttendance } from '../../modules/attendance/application/attendance-record.services'
import { anyRepositoryAccess } from '../../modules/collaboration/application/collaboration-repository.queries'
import { compensations } from '../../modules/compensation/adapters/compensation-record.outbound'
import {
  executeCompensation,
  payView,
} from '../../modules/compensation/application/compensation-compensation.commands'
import { compensationRatePort } from '../../modules/compensation/application/compensation-record.services'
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
import { recordAudit, safeAuditId, scopeFromOrg } from '../../platform/audit/record.server'
import type { AuditSummaryValue } from '../../platform/audit/sink.contract'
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

function toAuditActionSegment(value: string): string {
  const kebab = value.replaceAll(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase()
  return /^[a-z][a-z0-9-]*$/.test(kebab) ? kebab : 'unknown'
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

function str(value: string) {
  if (!value.trim() || value.length > 2000) throw Error('Invalid input')
  return value
}

// Authenticated operations compose finance, attendance, compensation, and payroll in one transaction.
export async function workforceOperation(token: string, input: unknown) {
  const row = parseWorkforce(input)
  const key = await digest(token)
  const outcome = await firebaseTransaction(async (db, tx) => {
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
    const compensationStore = { ...compensations(db, tx), ...jobReader(db, tx) }
    const eligible = (user: string) => isEligibleAccount(accounts, user)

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
          const { jobs, ...payment } = owner
            ? await payView(compensationStore, org, access, eligible, now, actor)
            : { jobs: null }
          const settled = new Set(rows.map((entry) => entry.attendanceId))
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
            members: members.map((m) => {
              const job = jobs?.get(m.id)
              return job ? { ...m, job } : m
            }),
            ...(owner
              ? {
                  catalog: await compensationStore.catalog(org),
                }
              : {}),
            activeLocationPolicy: active
              ? await attendanceLocations(db, tx).policy(active.segments.at(-1)!.repositoryId)
              : null,
            attendance: active
              ? { organizationId: active.organizationId, clockInAt: active.clockInAt }
              : null,
            ...payment,
          }
        }
        case 'resolveWorkplace':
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
          if (row.action === 'resolveWorkplace') return () => lookupWorkplace(row.address)
          const result = locations.configure(target.repositoryId, row.policy)
          writeAudit('configureLocationPolicy', 'repository', target.repositoryId, org)
          return result
        }
        case 'clockIn':
        case 'transferAttendance':
        case 'clockOut': {
          const store = attendances(db, tx)
          const current = row.action === 'clockIn' ? null : await store.active(actor)
          const org = access.scope(str(row.organizationId))
          if (current && current.organizationId !== org) throw Error('Denied')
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
          const result = await recordAttendance({
            store,
            actor,
            org,
            current,
            target,
            now,
            action: row.action,
            location: row.location,
            locations: attendanceLocations(db, tx),
            membership: () => access.membership(org, actor),
          })
          writeAudit(row.action, 'attendance', result.id, org, {
            repositoryId: result.segments.at(-1)!.repositoryId,
          })
          return result
        }
        case 'proposePolicy':
        case 'decidePolicy': {
          const result = await executeCompensation(
            row,
            compensationStore,
            access,
            eligible,
            actor,
            now,
          )
          writeAudit(
            row.action,
            'pay-policy',
            result.id,
            access.scope(row.organizationId),
            row.action === 'decidePolicy' ? { decision: row.status } : {},
          )
          return result
        }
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
    const answer = await execute()
    return typeof answer === 'function' ? answer : validateWorkforceResult(row, answer)
  })
  return typeof outcome === 'function' ? validateWorkforceResult(row, await outcome()) : outcome
}

// External reads run after authorization and outside Firestore transaction retries.
async function lookupWorkplace(raw: string) {
  const address = raw.trim()
  const key = process.env.GOOGLE_MAPS_API_KEY
  if (!key || !address || address.length > 240 || /[\r\n]/.test(address))
    throw Error('Invalid workplace lookup')
  const url = new URL('https://maps.googleapis.com/maps/api/geocode/json')
  url.search = new URLSearchParams({ address, key, language: 'zh-TW' }).toString()
  const response = await fetch(url, {
    signal: AbortSignal.timeout(8000),
    redirect: 'error',
    cache: 'no-store',
  }).catch(() => null)
  if (!response?.ok) throw Error('Address lookup failed')
  const payload: unknown = await response.json()
  if (
    !payload ||
    typeof payload !== 'object' ||
    !('status' in payload) ||
    payload.status !== 'OK' ||
    !('results' in payload) ||
    !Array.isArray(payload.results) ||
    payload.results.length !== 1
  )
    throw Error('Address not unique')
  const match = payload.results[0] as {
    partial_match?: boolean
    formatted_address?: string
    geometry?: { location_type?: string; location?: { lat?: number; lng?: number } }
  } | null
  const latitude = match?.geometry?.location?.lat
  const longitude = match?.geometry?.location?.lng
  if (
    !match?.formatted_address ||
    match.partial_match ||
    match.geometry?.location_type === 'APPROXIMATE' ||
    typeof latitude !== 'number' ||
    typeof longitude !== 'number' ||
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    Math.abs(latitude) > 90 ||
    Math.abs(longitude) > 180
  )
    throw Error('Invalid address result')
  return { latitude, longitude, formattedAddress: match.formatted_address }
}
