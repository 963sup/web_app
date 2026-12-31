import type { WorkforceView } from './operations-workspace.dtos'
import type { Attendance } from '../domain/operations-attendance.aggregates'
import type { workforcePermission } from './operations-workforce.services'

type Request = Omit<WorkforceView['compensationRequests'][number], 'label'> & {
  membershipRevision: string
}
type Settlement = Omit<WorkforceView['settlementRows'][number], 'label'> & { accountId: string }
type Completed = Omit<WorkforceView['completedAttendances'][number], 'label'> & {
  accountId: string
}
export async function workforceView(
  actor: string,
  org: string,
  permitted: ReturnType<typeof workforcePermission>,
  read: {
    authority: () => Promise<{ canRead: boolean; canAdmin: boolean }>
    active: () => Promise<Attendance | null>
    policy: (
      id: Attendance['segments'][number]['repositoryId'],
    ) => Promise<WorkforceView['activeLocationPolicy']>
    page: (cursor: string) => Promise<ReadonlyArray<{ userId: string }>>
    account: (id: string) => Promise<{ handle?: string } | null | undefined>
    settlements: () => Promise<Array<Settlement>>
    completed: () => Promise<Array<Completed>>
    grades: () => Promise<WorkforceView['grades']>
    bands: () => Promise<ReadonlyArray<NonNullable<WorkforceView['bands']>[number]>>
    salaries: () => Promise<WorkforceView['salaryRequests']>
    requests: () => Promise<Array<Request>>
  },
) {
  const { canRead, canAdmin: owner } = await read.authority()
  if (!canRead) throw Error('Denied')
  const active = await read.active()
  const members: Array<{ id: string; label: string }> = []
  if (owner) {
    let cursor = ''
    do {
      const page = await read.page(cursor)
      const entries = await Promise.all(
        page.map(async ({ userId }) => {
          const account = await read.account(userId)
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
  const settlementRows = owner ? await read.settlements() : []
  const completed = owner ? await read.completed() : []
  const labels = new Map(members.map((member) => [member.id, member.label]))
  const memberLabel = (id: string) => labels.get(id) ?? id
  const settled = new Set(settlementRows.map((entry) => entry.attendanceId))
  return {
    settlementRows: settlementRows.map((entry) => ({
      ...entry,
      label: memberLabel(entry.accountId),
    })),
    completedAttendances: completed
      .filter((entry) => !settled.has(entry.id))
      .map((entry) => ({ ...entry, label: memberLabel(entry.accountId) })),
    members,
    activeLocationPolicy: active ? await read.policy(active.segments.at(-1)!.repositoryId) : null,
    attendance: active
      ? { organizationId: active.organizationId, clockInAt: active.clockInAt }
      : null,
    grades: owner ? await read.grades() : [],
    bands: owner ? await read.bands() : [],
    salaryRequests: owner ? await read.salaries() : [],
    compensationRequests: owner
      ? (
          await Promise.all(
            (await read.requests()).map(async (request) => {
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
                label: memberLabel(accountId),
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
