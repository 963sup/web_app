import type { ApprovalTasks } from '../../modules/notifications/contracts'
import { readOnce } from '../../shared/primitives/snapshot'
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
import { attendanceWindows, attendances } from '../../modules/attendance/server'
import { loadCurrentAccountView } from '../../modules/identity/server'
import { decideApproval } from '../../shared/kernel/approval'
import { overlaps } from '../../shared/kernel/work-period'

type Context = ReturnType<typeof repositoryAccess>
function assignmentScope([db, tx]: WorkspaceTransaction, org: string, context: Context) {
  const positions = positionStore(db, tx, org, context.organizations.teams(org))
  const jobs = readOnce((user) => positions.history(user))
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
    const primary = (await jobs(p.accountId)).filter(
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
  return Promise.all(
    deriveTime(org, now, work, plans, leave, reviews)
      .filter((l) => !pendingOnly || l.status === 'pending')
      .map(async (line) => ({
        ...line,
        scopes: line.scopes ?? (scope ? await scope(line, plans) : []),
      })),
  )
}

/** Scope every source to the authenticated member, including for managers. */
export async function personalWorkday(
  [db, tx]: WorkspaceTransaction,
  context: Context,
  actor: string,
  organizationId: string,
  now: number,
) {
  const org = context.access.scope(organizationId)
  const revision = await (await context.business(org)).current(actor)
  if (!revision) throw Error('Denied')
  const [active, work, plans, leave, reviews] = await Promise.all([
    attendances(db, tx).active(actor),
    attendanceWindows(db, tx, org, actor),
    shifts(db, tx, org).list(actor),
    absences(db, tx, org).list(actor),
    exceptions(db, tx, org).list(actor),
  ])
  const current = (item: WorkPeriod) =>
    item.accountId === actor && item.membershipRevision === revision
  const next = plans
    .filter((s) => current(s) && !s.cancelled && s.endAt > now)
    .sort((a, b) => a.startAt - b.startAt)
    .at(0)
  const missing = deriveTime(org, now, work, plans, leave, reviews).filter(
    (r) => current(r) && r.status === 'missing',
  ).length
  return {
    clockInAt:
      active?.organizationId === org && active.membershipRevision === revision
        ? active.clockInAt
        : null,
    elsewhere:
      !!active && (active.organizationId !== org || active.membershipRevision !== revision),
    shift: next
      ? {
          startAt: next.startAt,
          endAt: next.endAt,
          team: next.team,
          away: leave.some(
            (l) => current(l) && l.approval.status === 'approved' && overlaps(l, next),
          ),
        }
      : null,
    missing,
  }
}

export async function timeOperation(
  [db, tx]: WorkspaceTransaction,
  context: Context,
  actor: string,
  row: TimeCommand | { action: 'timeView'; section: Section; organizationId: string },
  now: number,
): Promise<TimeView | { id: string }> {
  const { access, organizations, accounts } = context
  const org = access.scope(row.organizationId)
  const rights = await context.business(org)
  const plans = shifts(db, tx, org),
    leave = absences(db, tx, org),
    time = exceptions(db, tx, org)
  const teams = organizations.teams(org)
  const { current } = rights
  async function calendar(section: Section) {
    const permission =
      section === 'scheduling'
        ? 'scheduling.manage'
        : section === 'leave'
          ? 'leave.approve'
          : 'timesheet.approve'
    const scope = rights.any(permission) ? undefined : actor
    const view: TimeView = { members: [], rows: [] }
    const members = new Map<string, { revision: string; label: string }>()
    const source =
      section === 'scheduling'
        ? await plans.list(scope)
        : section === 'leave'
          ? await leave.list(scope)
          : await timeRecords([db, tx], org, now, scope, context)
    const allowed = (r: (typeof source)[number]) =>
      rights.can(permission, 'team' in r ? [r.teamKey] : r.scopes)
    const records = source.filter((r) => r.accountId === actor || allowed(r))
    const scheduling = section === 'scheduling' && !scope
    const users = scheduling
      ? await access.staffing!(org)
      : [...new Set([actor, ...records.map((r) => r.accountId)])]

    await Promise.all(
      users.map(async (user) => {
        const revision = await current(user)
        if (!revision) return

        const account = await loadCurrentAccountView(accounts, user)
        const label = account?.handle
          ? '@' + account.handle
          : user === actor
            ? '本人'
            : '未設定名稱'
        members.set(user, { revision, label })
        if (scheduling)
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
      const { id, startAt, endAt, accountId, membershipRevision } = item
      const member = members.get(accountId)
      if (member?.revision !== membershipRevision) continue
      const base = {
        id,
        startAt,
        endAt,
        label: member.label,
        canCorrect: false,
        canDecide: false,
        canCancel: false,
      }
      if ('team' in item) {
        if (item.cancelled) continue
        view.rows.push({
          ...base,
          detail: item.team,
          status: approvedLeave.some(
            (l) =>
              l.accountId === accountId &&
              l.membershipRevision === item.membershipRevision &&
              overlaps(item, l),
          )
            ? 'away'
            : 'planned',
          canCancel: allowed(item) && startAt > now,
        })
        continue
      }
      const isLeave = 'approval' in item
      const status = isLeave ? item.approval.status : item.status
      const detail = isLeave
        ? item.category +
          (item.paid ? ' · 有薪' : ' · 無薪') +
          (item.approval.status === 'pending' ? '' : ' · ' + item.approval.reason)
        : item.detail
      view.rows.push({
        ...base,
        status,
        detail,
        canCorrect: actor === accountId && status === 'missing',
        canDecide: rights.canReview(permission, item.scopes, accountId, status),
      })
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
        const tasks: ApprovalTasks = []
        if (rights.any('leave.approve') || rights.any('timesheet.approve')) {
          const leave = await absences(...transaction, org).list()
          async function countActive(section: 'leave' | 'timesheet', items: Array<WorkPeriod>) {
            const current = await Promise.all(
              items.map(async (r) => r.membershipRevision === (await rights.current(r.accountId))),
            )
            const count = current.filter(Boolean).length
            if (count) tasks.push({ org, section, count })
          }
          if (rights.any('leave.approve'))
            await countActive(
              'leave',
              leave.filter((r) =>
                rights.canReview('leave.approve', r.scopes, r.accountId, r.approval.status),
              ),
            )
          if (rights.any('timesheet.approve')) {
            const rows = await timeRecords(transaction, org, now, undefined, context, leave, true)
            await countActive(
              'timesheet',
              rows.filter((r) =>
                rights.canReview('timesheet.approve', r.scopes, r.accountId, r.status),
              ),
            )
          }
        }
        if (rights.can('compensation.approve')) {
          const count = (await compensations(...transaction).policies(org)).filter(
            (p) => p.approval.status === 'pending' && p.approval.requestedBy !== actor,
          ).length
          if (count) tasks.push({ org, section: 'compensation', count })
        }
        if (rights.can('payroll.approve') || rights.can('finance.pay')) {
          const count = (await settlementChoices(...transaction, org, actor, rights.can)).filter(
            (r) => r.canDecide || r.canPay,
          ).length
          if (count) tasks.push({ org, section: 'settlement', count })
        }
        return tasks
      }),
    )
  ).flat()
}
