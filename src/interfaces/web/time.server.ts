import type { WorkspaceTransaction } from './workspace-context.server'
import type { repositoryAccess } from './workspace-access.server'
import { organizationAuthority } from '../../modules/authorization/server'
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

export async function timeRecords(
  [db, tx]: WorkspaceTransaction,
  org: string,
  now: number,
  user?: string,
) {
  const [work, plans, leave, reviews] = await Promise.all([
    attendanceWindows(db, tx, org, user),
    shifts(db, tx, org).list(user),
    absences(db, tx, org).list(user),
    exceptions(db, tx, org).list(user),
  ])
  return deriveTime(org, now, work, plans, leave, reviews)
}

export async function timeOperation(
  [db, tx]: WorkspaceTransaction,
  { access, organizations, accounts, eligible }: ReturnType<typeof repositoryAccess>,
  actor: string,
  row: TimeCommand | { action: 'timeView'; section: Section; organizationId: string },
  now: number,
): Promise<TimeView | { id: string }> {
  const org = access.scope(row.organizationId)
  const { canAdmin, canRead } = await organizationAuthority(access, org, actor)
  if (!canRead) throw Error('Denied')
  const plans = shifts(db, tx, org),
    leave = absences(db, tx, org),
    time = exceptions(db, tx, org)
  const teams = organizations.teams(org)
  async function current(user: string) {
    if (!(await eligible(user))) return null
    return access.membership(org, user)
  }
  async function calendar(section: Section) {
    const scope = canAdmin ? undefined : actor
    const view: TimeView = { members: [], rows: [] }
    const labels = new Map<string, string>()
    const records =
      section === 'scheduling'
        ? await plans.list(scope)
        : section === 'leave'
          ? await leave.list(scope)
          : await timeRecords([db, tx], org, now, scope)
    const users =
      canAdmin && section === 'scheduling'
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
        if (canAdmin && section === 'scheduling')
          for (const { team } of await teams.assignments(user))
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
          canDecide: canAdmin && accountId !== actor && item.status === 'pending',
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
          canCancel: canAdmin && item.startAt > now,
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
          canDecide: canAdmin && accountId !== actor && approval.status === 'pending',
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
    if (row.action === 'decideTime' && !canAdmin) throw Error('Denied')
    const line = (
      await timeRecords([db, tx], org, now, row.action === 'requestCorrection' ? actor : undefined)
    ).find((l) => l.id === row.id)
    if (!line || line.membershipRevision !== (await current(line.accountId))) throw Error('Denied')
    const reserve = await reserveCalendar(db, tx, org, line.accountId)
    const result = reviewException(line, actor, now, row)
    if (line.review) time.save(result)
    else time.create(result)
    reserve()
    return { id: line.id }
  }
  if ('id' in row) {
    if (!canAdmin) throw Error('Denied')
    if (row.action === 'cancelShift') {
      const shift = await plans.get(row.id)
      if (
        !shift ||
        shift.cancelled ||
        shift.startAt <= now ||
        shift.membershipRevision !== (await current(shift.accountId))
      )
        throw Error('Denied')
      plans.save({ ...shift, cancelled: true })
    } else {
      const item = await leave.get(row.id)
      if (!item || item.membershipRevision !== (await current(item.accountId)))
        throw Error('Denied')
      const approval = decideApproval(item.approval, row.status, actor, now, row.reason)
      leave.save({ ...item, approval })
    }
    return { id: row.id }
  }
  const user = row.action === 'planShift' ? row.accountId : actor
  if (
    row.action === 'planShift' &&
    (!canAdmin || !(await teams.find(row.team)) || !(await teams.direct(row.team, user)))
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
    plans.create(planShift(p, row.team, actor, existing, away, now))
  } else {
    const work = (await attendanceWindows(db, tx, org, user)).filter(
      (a) => a.membershipRevision === revision && a.endAt <= now,
    )
    const corrections = (await time.list(user)).filter(active)
    leave.create(requestLeave(p, row.category, row.paid, [...away, ...work, ...corrections], now))
  }
  reserve()
  return { id: p.id }
}
