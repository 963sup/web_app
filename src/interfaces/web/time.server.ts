import { compensations } from '../../modules/compensation/server'
import { settlementChoices } from '../../modules/payroll/server'
import type { WorkspaceTransaction } from './workspace-context.server'
import type { repositoryAccess } from './workspace-access.server'
import { positionStore } from '../../modules/workforce/server'
import type { WorkPeriod } from '../../shared/kernel/work-period'
import { planShift, shifts } from '../../modules/scheduling/server'
import { absences, requestLeave } from '../../modules/leave/server'
import {
  deriveTime,
  exceptions,
  reserveCalendar,
  reviewException,
} from '../../modules/timesheet/server'
import type { Section, TimeCommand, TimeView } from '../../modules/timesheet/contracts'
import { attendanceWindows } from '../../modules/attendance/server'
import { loadCurrentAccountView } from '../../modules/identity/server'
import { decideApproval } from '../../shared/kernel/approval'
import { overlaps } from '../../shared/kernel/work-period'

type Context = ReturnType<typeof repositoryAccess>
function assignmentScope([db, tx]: WorkspaceTransaction, org: string, context: Context) {
  const positions = positionStore(db, tx, org, context.organizations.teams(org))
  const jobs = new Map<string, ReturnType<typeof positions.history>>()
  return async (
    p: WorkPeriod,
    plans: Array<WorkPeriod & { cancelled: boolean; teamKey: string }>,
    at?: number,
  ) => {
    const keys = new Set(
      plans
        .filter(
          (s) =>
            !s.cancelled &&
            s.accountId === p.accountId &&
            s.membershipRevision === p.membershipRevision &&
            overlaps(s, p),
        )
        .map((s) => s.teamKey),
    )
    if (keys.size) return [...keys]
    const history = jobs.get(p.accountId) ?? positions.history(p.accountId)
    jobs.set(p.accountId, history)
    const primary = (await history).filter(
      (j) =>
        j.membership === p.membershipRevision &&
        j.start <= (at ?? p.startAt) &&
        (!j.end || j.end >= (at ?? p.endAt)),
    )
    if (primary.length !== 1) return []
    const rights = await context.business(org)
    return [await rights.teamKey(primary[0].team)]
  }
}

export async function timeRecords(
  [db, tx]: WorkspaceTransaction,
  org: string,
  now: number,
  user?: string,
  context?: Context,
  existingLeave?: Awaited<ReturnType<ReturnType<typeof absences>['list']>>,
  pendingOnly = false,
) {
  const [work, plans, leave, reviews] = await Promise.all([
    attendanceWindows(db, tx, org, user),
    shifts(db, tx, org).list(user),
    existingLeave ?? absences(db, tx, org).list(user),
    exceptions(db, tx, org).list(user),
  ])
  const scope = context && assignmentScope([db, tx], org, context)
  const leaveScopes = new Map(
    leave.map((l) => ['leave-' + l.id + '-' + l.startAt + '-' + l.endAt, l.scopes]),
  )
  return Promise.all(
    deriveTime(org, now, work, plans, leave, reviews)
      .filter((l) => !pendingOnly || l.status === 'pending')
      .map(async (line) => ({
        ...line,
        scopes: leaveScopes.get(line.id) ?? (scope ? await scope(line, plans) : []),
      })),
  )
}

export async function timeOperation(
  [db, tx]: WorkspaceTransaction,
  context: Context,
  actor: string,
  row: TimeCommand | { action: 'timeView'; section: Section; organizationId: string },
  now: number,
): Promise<TimeView | { id: string }> {
  const { access, organizations, accounts, eligible } = context
  const org = access.scope(row.organizationId)
  const rights = await context.business(org)
  const plans = shifts(db, tx, org),
    leave = absences(db, tx, org),
    time = exceptions(db, tx, org)
  const teams = organizations.teams(org)
  async function current(user: string) {
    if (!(await eligible(user))) return null
    return access.membership(org, user)
  }
  async function calendar(section: Section) {
    const permission =
      section === 'scheduling'
        ? 'scheduling.manage'
        : section === 'leave'
          ? 'leave.approve'
          : 'timesheet.approve'
    const scope = rights.any(permission) ? undefined : actor
    const view: TimeView = { members: [], rows: [] }
    const labels = new Map<string, string>()
    const source =
      section === 'scheduling'
        ? await plans.list(scope)
        : section === 'leave'
          ? await leave.list(scope)
          : await timeRecords([db, tx], org, now, scope, context)
    const allowed = (r: (typeof source)[number]) =>
      rights.can(permission, 'team' in r ? [r.teamKey] : r.scopes)
    const records = source.filter((r) => r.accountId === actor || allowed(r))
    const users =
      rights.any('scheduling.manage') && section === 'scheduling'
        ? await access.staffing!(org)
        : [...new Set([actor, ...records.map((r) => r.accountId)])]
    const revisions = new Map<string, string>()
    await Promise.all(
      users.map(async (user) => {
        const revision = await current(user)
        if (!revision) return
        revisions.set(user, revision)
        const account = await loadCurrentAccountView(accounts, user)
        const label = account?.handle
          ? '@' + account.handle
          : user === actor
            ? '本人'
            : '未設定名稱'
        labels.set(user, label)
        if (rights.any('scheduling.manage') && section === 'scheduling')
          for (const { team } of await teams.assignments(user))
            if (rights.can('scheduling.manage', [await rights.teamKey(team)]))
              view.members.push({ team, accountId: user, label })
      }),
    )
    view.members.sort((a, b) => (a.team + a.label).localeCompare(b.team + b.label))
    const approvedLeave =
      section === 'scheduling'
        ? (await leave.list(scope)).filter((l) => l.approval.status === 'approved')
        : []
    for (const item of records) {
      if (revisions.get(item.accountId) !== item.membershipRevision) continue
      const { id, startAt, endAt, accountId } = item
      const label = labels.get(accountId)!
      if ('detail' in item) {
        view.rows.push({
          id,
          startAt,
          endAt,
          label,
          detail: item.detail,
          status: item.status,
          canCancel: false,
          canCorrect: actor === accountId && item.status === 'missing',
          canDecide: rights.canReview(
            'timesheet.approve',
            item.scopes,
            accountId,
            actor,
            item.status,
          ),
        })
      } else if ('team' in item) {
        if (item.cancelled) continue
        view.rows.push({
          id,
          startAt,
          endAt,
          label,
          detail: item.team,
          status: approvedLeave.some(
            (l) =>
              l.accountId === accountId &&
              l.membershipRevision === item.membershipRevision &&
              overlaps(item, l),
          )
            ? 'away'
            : 'planned',
          canCorrect: false,
          canCancel: allowed(item) && item.startAt > now,
          canDecide: false,
        })
      } else {
        const { approval } = item
        const summary = item.category + (item.paid ? ' · 有薪' : ' · 無薪')
        view.rows.push({
          id,
          startAt,
          endAt,
          label,
          detail: summary + (approval.status === 'pending' ? '' : ' · ' + approval.reason),
          status: approval.status,
          canDecide: rights.canReview(
            'leave.approve',
            item.scopes,
            accountId,
            actor,
            approval.status,
          ),
          canCancel: false,
          canCorrect: false,
        })
      }
    }
    view.rows.sort((a, b) => a.startAt - b.startAt)
    return view
  }
  if (row.action === 'timeView') return calendar(row.section)
  if (row.action === 'requestCorrection' || row.action === 'decideTime') {
    if (row.action === 'decideTime' && !rights.any('timesheet.approve')) throw Error('Denied')
    const line = (
      await timeRecords(
        [db, tx],
        org,
        now,
        row.action === 'requestCorrection' ? actor : undefined,
        context,
      )
    ).find((l) => l.id === row.id)
    if (
      !line ||
      (row.action === 'decideTime' && !rights.can('timesheet.approve', line.scopes)) ||
      line.membershipRevision !== (await current(line.accountId))
    )
      throw Error('Denied')
    const reserve = await reserveCalendar(db, tx, org, line.accountId)
    const result = reviewException(line, actor, now, row)
    if (line.review) time.save(result)
    else time.create(result)
    reserve()
    return { id: line.id }
  }
  if ('id' in row) {
    if (row.action === 'cancelShift') {
      const shift = await plans.get(row.id)
      if (
        !shift ||
        !rights.can('scheduling.manage', [shift.teamKey]) ||
        shift.cancelled ||
        shift.startAt <= now ||
        shift.membershipRevision !== (await current(shift.accountId))
      )
        throw Error('Denied')
      plans.save({ ...shift, cancelled: true })
    } else {
      const item = await leave.get(row.id)
      if (
        !item ||
        !rights.can('leave.approve', item.scopes) ||
        item.membershipRevision !== (await current(item.accountId))
      )
        throw Error('Denied')
      const approval = decideApproval(item.approval, row.status, actor, now, row.reason)
      leave.save({ ...item, approval })
    }
    return { id: row.id }
  }
  const user = row.action === 'planShift' ? row.accountId : actor
  if (
    row.action === 'planShift' &&
    (!rights.can('scheduling.manage', [await rights.teamKey(row.team)]) ||
      !(await teams.find(row.team)) ||
      !(await teams.direct(row.team, user)))
  )
    throw Error('Denied')
  const revision = await current(user)
  if (!revision) throw Error('Denied')
  const p = {
    id: crypto.randomUUID(),
    organizationId: org,
    accountId: user,
    membershipRevision: revision,
    startAt: row.startAt,
    endAt: row.endAt,
  }
  const active = <T extends { membershipRevision: string; approval: { status: string } }>(s: T) =>
    s.membershipRevision === revision && s.approval.status !== 'rejected'
  const reserve = await reserveCalendar(db, tx, org, user)
  const away = (await leave.list(user)).filter(active)
  if (row.action === 'planShift') {
    const existing = (await plans.list(user)).filter((s) => s.membershipRevision === revision)
    plans.create({
      ...planShift(p, row.team, actor, existing, away, now),
      teamKey: await rights.teamKey(row.team),
    })
  } else {
    const work = (await attendanceWindows(db, tx, org, user)).filter(
      (a) => a.membershipRevision === revision && a.endAt <= now,
    )
    const corrections = (await time.list(user)).filter(active)
    const scopes = await assignmentScope([db, tx], org, context)(p, await plans.list(user), now)
    leave.create({
      ...requestLeave(p, row.category, row.paid, [...away, ...work, ...corrections], now),
      scopes,
    })
  }
  reserve()
  return { id: p.id }
}
export async function pendingWork(
  transaction: WorkspaceTransaction,
  context: Context,
  actor: string,
  now: number,
  orgs: Array<string>,
) {
  return (
    await Promise.all(
      orgs.map(async (org) => {
        const rights = await context.business(org)
        const tasks: Array<{
          org: string
          section: Section | 'positions' | 'settlement'
          count: number
        }> = []
        if (rights.any('leave.approve') || rights.any('timesheet.approve')) {
          const leave = await absences(...transaction, org).list()
          async function countActive(section: 'leave' | 'timesheet', items: Array<WorkPeriod>) {
            const current = await Promise.all(
              items.map(
                async (r) =>
                  r.membershipRevision === (await context.access.membership(org, r.accountId)) &&
                  (await context.eligible(r.accountId)),
              ),
            )
            const count = current.filter(Boolean).length
            if (count) tasks.push({ org, section, count })
          }
          if (rights.any('leave.approve'))
            await countActive(
              'leave',
              leave.filter((r) =>
                rights.canReview('leave.approve', r.scopes, r.accountId, actor, r.approval.status),
              ),
            )
          if (rights.any('timesheet.approve')) {
            const rows = await timeRecords(transaction, org, now, undefined, context, leave, true)
            await countActive(
              'timesheet',
              rows.filter((r) =>
                rights.canReview('timesheet.approve', r.scopes, r.accountId, actor, r.status),
              ),
            )
          }
        }
        if (rights.can('compensation.approve')) {
          const count = (await compensations(...transaction).policies(org)).filter(
            (p) => p.approval.status === 'pending' && p.approval.requestedBy !== actor,
          ).length
          if (count) tasks.push({ org, section: 'positions', count })
        }
        if (rights.can('payroll.approve') || rights.can('finance.pay')) {
          const count = (await settlementChoices(...transaction, org, actor)).filter(
            (r) =>
              (r.canDecide && rights.can('payroll.approve')) ||
              (r.canPay && rights.can('finance.pay')),
          ).length
          if (count) tasks.push({ org, section: 'settlement', count })
        }
        return tasks
      }),
    )
  ).flat()
}
