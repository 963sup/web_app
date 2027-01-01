import type { WorkspaceTransaction } from './workspace-context.server'
import type { repositoryAccess } from './workspace-access.server'
import { organizationAuthority } from '../../modules/authorization/server'
import { planShift, shifts } from '../../modules/scheduling/server'
import { absences, requestLeave } from '../../modules/leave/server'
import { reserveCalendar, submitTime, timesheets } from '../../modules/timesheet/server'
import type { Section, TimeCommand, TimeView } from '../../modules/timesheet/contracts'
import { completedSegments } from '../../modules/attendance/server'
import { loadCurrentAccountView } from '../../modules/identity/server'
import { decideApproval } from '../../shared/kernel/approval'
import { overlaps } from '../../shared/kernel/work-period'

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
    time = timesheets(db, tx, org)
  const teams = organizations.teams(org)
  async function current(user: string) {
    if (!(await eligible(user))) return null
    return access.membership(org, user)
  }
  async function calendar(section: Section) {
    const scope = canAdmin ? undefined : actor
    const view: TimeView = { members: [], rows: [], suggestions: [] }
    const labels = new Map<string, string>()
    const records =
      section === 'scheduling'
        ? await plans.list(scope)
        : section === 'leave'
          ? await leave.list(scope)
          : await time.list(scope)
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
      if ('team' in item) {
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
          canCancel: canAdmin,
          canDecide: false,
        })
      } else {
        const { approval } = item
        const summary =
          'category' in item
            ? item.category + (item.paid ? ' · 有薪' : ' · 無薪')
            : item.leaveId
              ? '有薪假'
              : item.note || '工作'
        view.rows.push({
          id,
          startAt,
          endAt,
          label,
          detail: summary + (approval.status === 'pending' ? '' : ' · ' + approval.reason),
          status: approval.status,
          canDecide: canAdmin && accountId !== actor && approval.status === 'pending',
          canCancel: false,
        })
      }
    }
    view.rows.sort((a, b) => a.startAt - b.startAt)
    if (section === 'timesheet') {
      const revision = revisions.get(actor)!
      const own = records.filter(
        (s) =>
          s.accountId === actor &&
          s.membershipRevision === revision &&
          'approval' in s &&
          s.approval.status !== 'rejected',
      )
      const away = (await leave.list(actor)).filter(
        (l) => l.membershipRevision === revision && l.approval.status !== 'rejected',
      )
      const free = (p: { startAt: number; endAt: number }) => !own.some((s) => overlaps(p, s))
      for (const p of await completedSegments(db, tx, org, actor, revision))
        if (free(p) && !away.some((l) => overlaps(p, l)))
          view.suggestions.push({ ...p, label: '出勤', leaveId: '' })
      for (const p of away)
        if (p.paid && p.approval.status === 'approved' && p.endAt <= now && free(p))
          view.suggestions.push({
            startAt: p.startAt,
            endAt: p.endAt,
            leaveId: p.id,
            label: '有薪假',
          })
      for (const p of await plans.list(actor))
        if (
          !p.cancelled &&
          p.membershipRevision === revision &&
          p.endAt <= now &&
          free(p) &&
          !away.some((l) => overlaps(p, l)) &&
          !view.suggestions.some((s) => overlaps(p, s))
        )
          view.suggestions.push({
            startAt: p.startAt,
            endAt: p.endAt,
            leaveId: '',
            label: '排班 · ' + p.team,
          })
    }
    return view
  }
  if (row.action === 'timeView') return calendar(row.section)
  if ('id' in row) {
    if (!canAdmin) throw Error('Denied')
    if (row.action === 'cancelShift') {
      const shift = await plans.get(row.id)
      if (
        !shift ||
        shift.cancelled ||
        shift.membershipRevision !== (await current(shift.accountId))
      )
        throw Error('Denied')
      plans.save({ ...shift, cancelled: true })
    } else {
      const item = row.action === 'decideLeave' ? await leave.get(row.id) : await time.get(row.id)
      if (!item || item.membershipRevision !== (await current(item.accountId)))
        throw Error('Denied')
      const approval = decideApproval(item.approval, row.status, actor, now, row.reason)
      if ('category' in item) leave.save({ ...item, approval })
      else time.save({ ...item, approval })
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
    const sheets = (await time.list(user)).filter(active)
    if (row.action === 'requestLeave')
      leave.create(requestLeave(p, row.category, row.paid, [...away, ...sheets], now))
    else time.create(submitTime(p, row.leaveId, row.note, sheets, away, now))
  }
  reserve()
  return { id: p.id }
}
