import { readOnce } from '../../shared/primitives/snapshot'
import { personalWorkday, timeOperation, timeRecords } from './time.server'

import { repositoryAccess } from './workspace-access.server'
import { jobReader } from '../../modules/workforce/server'
import { attendanceLocations, attendances, recordAttendance } from '../../modules/attendance/server'
import {
  compensationRatePort,
  compensations,
  executeCompensation,
  payView,
} from '../../modules/compensation/server'
import {
  canIssueContribution,
  financeTransferPort,
  walletOperations,
  wallets,
} from '../../modules/finance/server'
import {
  accounts as accountStore,
  isEligibleAccount,
  loadCurrentAccountView,
} from '../../modules/identity/server'
import { organizationAuthority } from '../../modules/authorization/server'
import { executePayroll, settlementChoices, settlements } from '../../modules/payroll/server'
import { recordAudit, safeAuditId, scopeFromOrg } from '../../platform/audit/record.server'
import type { AuditSummaryValue } from '../../platform/audit/sink.contract'
import { digest } from '../../platform/session/session.server'
import { resolvePrincipal } from '../../platform/session/principal.server'
import { auditSink } from '../../infrastructure/firebase/audit.server'
import { firebaseTransaction } from '../../infrastructure/firebase/runtime.server'
import { sessions } from '../../infrastructure/firebase/session.server'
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
    if (!principal) throw Error('Denied')
    const actor = principal.userId
    const context = repositoryAccess([db, tx], actor)
    const { business, accounts, organizations, access, eligible, repoAccess } = context
    if (!(await eligible(actor))) throw Error('Denied')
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
    const compensationStore = {
      ...compensations(db, tx),
      ...jobReader(db, tx, organizations.teams),
    }

    async function payrollView(org: string) {
      const rights = await business(org)

      if (!rights.payroll) throw Error('Denied')
      const manage = rights.can('payroll.manage')
      const rows = (await settlementChoices(db, tx, org, actor, rights.can)).filter(
        (r) => manage || r.canDecide || r.canPay,
      )
      const settled = new Set(rows.map((r) => r.timesheetId))
      const sheets = (manage ? await timeRecords([db, tx], org, now) : []).filter(
        (s) => !settled.has(s.id) && s.status === 'approved',
      )
      const label = readOnce(async (id) => {
        const account = await loadCurrentAccountView(accounts, id)
        return account?.handle ? '@' + account.handle : '未設定名稱'
      })
      return {
        settlementRows: await Promise.all(
          rows.map(async ({ accountId, ...entry }) => ({
            ...entry,
            label: await label(accountId),
          })),
        ),
        approvedTimesheets: await Promise.all(
          sheets.map(async ({ id, startAt, endAt, accountId }) => ({
            id,
            startAt,
            endAt,
            label: await label(accountId),
          })),
        ),
      }
    }
    async function updateAttendance(
      command: Extract<typeof row, { action: 'clockIn' | 'transferAttendance' | 'clockOut' }>,
    ) {
      const store = attendances(db, tx)
      const current = command.action === 'clockIn' ? null : await store.active(actor)
      const org = access.scope(str(command.organizationId))
      if (current && current.organizationId !== org) throw Error('Denied')
      const target =
        command.action === 'clockOut'
          ? null
          : await repoAccess('organization', org, str(command.repositoryName))
      const result = await recordAttendance({
        store,
        actor,
        org,
        current,
        target,
        now,
        action: command.action,
        location: command.location,
        locations: attendanceLocations(db, tx),
        membership: () => access.membership(org, actor),
      })
      writeAudit(command.action, 'attendance', result.id, org, {
        repositoryId: result.segments.at(-1)!.repositoryId,
      })
      return result
    }
    async function settlePayroll(
      command: Extract<
        typeof row,
        { action: 'proposeSettlement' | 'decideSettlement' | 'paySettlement' }
      >,
    ) {
      const rights = await business(command.organizationId)
      return executePayroll(command, {
        actor,
        now,
        payments: settlements(db, tx),
        finance: financeTransferPort(wallets(db, tx), (request) =>
          Promise.resolve(
            request.action === 'transfer' &&
              request.actorAccountId === actor &&
              request.budgetId === undefined &&
              request.owner.kind === 'organization' &&
              request.target.kind === 'account' &&
              request.owner.organizationId === command.organizationId &&
              rights.can('finance.pay'),
          ),
        ),
        timesheetSource: {
          approved: async (id) => {
            const org = access.scope(command.organizationId)
            if (!rights.can('payroll.manage')) throw Error('Denied')
            return (
              (await timeRecords([db, tx], org, now)).find(
                (s) => s.id === id && s.status === 'approved',
              ) ?? null
            )
          },
        },
        compensationRates: compensationRatePort(compensationStore),
        permitted: (request) =>
          Promise.resolve(
            request.actorAccountId === actor &&
              rights.can(
                request.action === 'propose'
                  ? 'payroll.manage'
                  : request.action === 'decide'
                    ? 'payroll.approve'
                    : 'finance.pay',
              ),
          ),
        writeAudit,
      })
    }
    async function execute() {
      switch (row.action) {
        case 'grantView':
          return (await business(row.organizationId)).view()
        case 'changeGrant': {
          const result = await (await business(row.organizationId)).change(row)
          writeAudit(
            row.operation + 'Business',
            'business-grant',
            actor,
            access.scope(row.organizationId),
            { decision: row.grant.permission },
          )
          return result
        }
        case 'workday':
          return personalWorkday([db, tx], context, actor, row.organizationId, now)
        case 'timeView':
        case 'planShift':
        case 'cancelShift':
        case 'requestLeave':
        case 'requestCorrection':
        case 'decideTime':
        case 'decideLeave': {
          const result = await timeOperation([db, tx], context, actor, row, now)
          if ('id' in result)
            writeAudit(row.action, 'work-time', result.id, access.scope(row.organizationId))
          return result
        }
        case 'payrollView':
          return payrollView(access.scope(row.organizationId))
        case 'view': {
          const org = access.scope(str(row.organizationId))
          const rights = await business(org)
          const active = await attendances(db, tx).active(actor)
          const members = rights.salaries
            ? await Promise.all(
                (await access.staffing!(org)).map(async (id) => ({
                  id,
                  label: await context.directory.displayUser(id),
                })),
              )
            : []
          const { jobs, ...payment } = rights.salaries
            ? await payView(compensationStore, org, access, eligible, now, actor)
            : { jobs: null }
          return {
            members: members.map((m) => {
              const job = jobs?.get(m.id)
              return job ? { ...m, job } : m
            }),
            activeLocationPolicy: active
              ? await attendanceLocations(db, tx).policy(active.segments.at(-1)!.repositoryId)
              : null,
            attendance: active
              ? { organizationId: active.organizationId, clockInAt: active.clockInAt }
              : null,
            ...payment,
            canPropose: rights.can('compensation.manage'),
            ...(!rights.can('compensation.approve') ? { pendingPolicies: [] } : {}),
          }
        }
        case 'resolveWorkplace':
        case 'locationPolicy':
        case 'configureLocationPolicy': {
          const org = access.scope(str(row.organizationId))
          const target = await repoAccess('organization', org, str(row.repositoryName))
          const { canRead, canAdmin } = await organizationAuthority(access, org, actor)
          if (!target.abilities.write || target.archived || !canRead) throw Error('Denied')
          const locations = attendanceLocations(db, tx)
          if (row.action === 'locationPolicy') return locations.policy(target.repositoryId)
          if (!canAdmin) throw Error('Denied')
          if (row.action === 'resolveWorkplace') return () => lookupWorkplace(row.address)
          const result = locations.configure(target.repositoryId, row.policy)
          writeAudit('configureLocationPolicy', 'repository', target.repositoryId, org)
          return result
        }
        case 'clockIn':
        case 'transferAttendance':
        case 'clockOut':
          return updateAttendance(row)
        case 'proposePolicy':
        case 'decidePolicy': {
          const result = await executeCompensation(
            row,
            compensationStore,
            access,
            eligible,
            actor,
            now,
            await business(row.organizationId),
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
          return settlePayroll(row)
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
