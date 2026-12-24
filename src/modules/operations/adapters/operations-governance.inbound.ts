import type { RepositoryAccess } from '../../collaboration/ports/collaboration-repository-access.ports'
import type { OrganizationAccess } from '../../organization/ports/organization-access.ports'
import { attendance } from '../application/operations-attendance.commands'
import { resources } from '../application/operations-resources.services'
import { schedule } from '../application/operations-schedule.commands'
import type { AttendanceInput } from '../ports/operations-attendance.ports'
import type { ResourceInput } from '../ports/operations-resources-input.ports'
import type { ScheduleInput } from '../ports/operations-schedule.ports'

type OperationsOrgStore = Parameters<typeof schedule>[0] & {
  resources: Parameters<typeof resources>[0]
}

export type OperationsGovernanceInput = ScheduleInput &
  AttendanceInput &
  ResourceInput & {
    op: 'resource' | 'attendance' | 'operations'
    org?: string
  }

export async function handleOperationsGovernance(
  deps: {
    schedules: (org: string) => OperationsOrgStore
    access: OrganizationAccess
    repoAccess: RepositoryAccess
    eligible: Parameters<typeof schedule>[3]
  },
  actor: string,
  input: OperationsGovernanceInput,
  nowMs: number,
) {
  const { schedules, access, repoAccess, eligible } = deps
  const org = access.scope(input.org ?? '')
  if (input.op === 'resource') {
    return resources(
      schedules(org).resources,
      access,
      repoAccess,
      eligible,
      org,
      actor,
      input,
      nowMs,
    )
  }
  if (input.op === 'attendance') {
    return attendance(schedules(org), access, repoAccess, org, actor, input, nowMs)
  }
  return schedule(schedules(org), access, repoAccess, eligible, org, actor, input, nowMs)
}

export async function handleOperationsBotAttendance(
  deps: {
    schedules: (org: string) => OperationsOrgStore
    access: OrganizationAccess
    repoAccess: RepositoryAccess
  },
  actor: string,
  command: { action: string; org: string; id: string },
  nowMs: number,
) {
  const org = deps.access.scope(command.org)
  const result = await attendance(
    deps.schedules(org),
    deps.access,
    deps.repoAccess,
    org,
    actor,
    command,
    nowMs,
  )
  if ('state' in result) return result.state
  if (result.rows)
    return (
      result.rows
        .map((r) => (r && 'at' in r ? new Date(r.at).toISOString() + ' ' + r.action : ''))
        .join('\n') || '無紀錄'
    )
  return false
}
