import { approvalTasks, notificationsApi } from '../../modules/notifications/contracts'
import { businessEndpoints } from '../../modules/authorization/contracts'
import { teamApi } from '../../modules/team/contracts'
import { enterpriseApi, enterpriseGovernance } from '../../modules/enterprise/contracts'
import {
  collaborationApi,
  readRepoLinkItem,
  repositoryGovernance,
} from '../../modules/collaboration/contracts'
import { organizationApi, organizationGovernance } from '../../modules/organization/contracts'
import { accountGovernance, identityApi, readPublicProfile } from '../../modules/identity/contracts'
import { attendanceEndpoints, readLocationPolicy } from '../../modules/attendance/contracts'
import { compensationEndpoints, memberPay, policyView } from '../../modules/compensation/contracts'
import { timeEndpoints } from '../../modules/timesheet/contracts'
import { payrollEndpoints } from '../../modules/payroll/contracts'
import { automationApi } from '../../modules/automation/contracts'
import { discussionsApi } from '../../modules/discussions/contracts'
import { positionsApi } from '../../modules/workforce/contracts'
import { documentsApi } from '../../modules/documents/contracts'
import { issuesApi } from '../../modules/issues/contracts'
import { projectApi } from '../../modules/project/contracts'
import { socialApi } from '../../modules/social/contracts'
import { achievementsApi } from '../../modules/achievements/contracts'
import { myWorkApi } from '../../modules/my-work/contracts'
import type { EnterpriseAuditEntry } from '../../modules/enterprise/contracts'
import {
  dictionary,
  either,
  endpoint,
  flag,
  list,
  nil,
  numeric,
  object,
  one,
  optional,
  shape,
  text,
} from '../../shared/primitives/schema'
import type { Check, Commands, Requests } from '../../shared/primitives/schema'

const readEnterpriseAuditEntry: Check<EnterpriseAuditEntry> = shape({
  id: text,
  actorLabel: text,
  action: text,
  outcome: one('allowed', 'denied'),
  targetKind: text,
  targetId: text,
  occurredAtMs: numeric,
  summary: dictionary(either(nil, text, numeric, flag)),
})
const readOwnerView = either(
  shape({
    canCreateRepository: flag,
    canCreateProject: flag,
    kind: one('user'),
    profile: optional(readPublicProfile),
    handle: text,
    isSelf: flag,
    repos: list(shape({ name: text, permission: text })),
    projects: list(shape({ number: numeric, title: text, description: text, closed: flag })),
  }),
  shape({
    canCreateRepository: flag,
    canCreateProject: flag,
    kind: one('organization'),
    org: text,
    name: text,
    role: text,
    canAdmin: flag,
    salaries: optional(flag),
    payroll: optional(flag),
    following: flag,
    discussionSource: optional(text),
    basePermission: optional(text),
    memberCount: optional(numeric),
    repos: list(shape({ name: text, permission: text })),
    teams: list(
      shape({
        team: text,
        code: optional(text),
        name: optional(text),
        parent: text,
        role: either(nil, text),
        owner: flag,
      }),
    ),
    projects: list(shape({ number: numeric, title: text, description: text, closed: flag })),
  }),
)
const readHomeSummary = shape({
  approvals: optional(approvalTasks),
  profile: optional(readPublicProfile),
  feedback: optional(shape({ owner: text, repo: text })),
  unreadNotifications: numeric,
  userId: text,
  handle: either(nil, text),
  organizations: list(shape({ org: text, role: text })),
  personalRepos: list(readRepoLinkItem),
  sharedRepos: list(readRepoLinkItem),
  personalProjects: list(shape({ number: numeric, title: text, closed: flag })),
  enterprises: list(text),
})
const readActivity = either(
  shape({ owner: text, name: text, createdAt: numeric, kind: one('star'), user: text }),
  shape({
    owner: text,
    name: text,
    createdAt: numeric,
    kind: one('discussion'),
    number: numeric,
    title: text,
  }),
)
const webApi = {
  approvalQueue: { '': endpoint({}, shape({ approvals: approvalTasks })) },
  home: { '': endpoint({}, readHomeSummary) },
  owner: { '': endpoint({ owner: text }, readOwnerView) },
  activityFeed: { '': endpoint({}, shape({ items: list(readActivity) })) },
  audit: {
    '': endpoint(
      { scopeKind: one('organization', 'enterprise'), scopeId: text, limit: optional(numeric) },
      list(readEnterpriseAuditEntry),
    ),
  },
}

const operations = {
  ...automationApi,
  ...collaborationApi,
  ...discussionsApi,
  ...documentsApi,
  ...positionsApi,
  ...enterpriseApi,
  ...identityApi,
  ...issuesApi,
  ...notificationsApi,
  ...organizationApi,
  ...teamApi,
  ...projectApi,
  ...socialApi,
  ...achievementsApi,
  ...myWorkApi,
  ...webApi,
}
type Registry = typeof operations
export type WorkspaceRequest = Requests<Registry>
export type WorkspaceResult<TRequest extends WorkspaceRequest> = TRequest extends {
  op: infer TOp extends keyof Registry
}
  ? Registry[TOp][(TRequest extends { action: infer TAction } ? TAction : '') &
      keyof Registry[TOp]] extends {
      response: Check<infer V>
    }
    ? V
    : never
  : never

function lookup(op: string, action: string) {
  const table: {
    [key: string]: { [key: string]: { request: Check<unknown>; response: Check<unknown> } }
  } = operations
  if (!Object.hasOwn(table, op) || !Object.hasOwn(table[op], action))
    throw Error('Unknown workspace operation')
  return table[op][action]
}
export function parseWorkspace(value: unknown): WorkspaceRequest {
  if (!object(value) || !text(value.op)) throw Error('Invalid operation')
  const { op, action, ...body } = value
  if (action !== undefined && (!text(action) || !action)) throw Error('Invalid action')
  if (!lookup(op, action ?? '').request(body)) throw Error('Invalid workspace request')
  return value as WorkspaceRequest
}
export function validateWorkspaceResult(request: WorkspaceRequest, value: unknown) {
  if (!lookup(request.op, request.action ?? '').response(value))
    throw Error('Invalid workspace response')
  return value
}

export function parseGovernance(input: unknown) {
  if (
    accountGovernance(input) ||
    organizationGovernance(input) ||
    repositoryGovernance(input) ||
    enterpriseGovernance(input)
  )
    return input
  throw Error('Invalid governance operation')
}

const readWorkforceView = shape({
  activeLocationPolicy: either(nil, readLocationPolicy),
  catalog: optional(
    list(shape({ code: text, name: text, revision: numeric, maxGrade: numeric, active: flag })),
  ),
  members: list(
    shape({
      id: text,
      label: text,
      job: optional(shape({ jobCode: text, title: text })),
    }),
  ),
  attendance: either(nil, shape({ organizationId: text, clockInAt: numeric })),
  policy: optional(policyView),
  canPropose: optional(flag),
  pendingPolicies: optional(list(policyView)),
  pay: optional(list(memberPay)),
})

const workforce = {
  workday: endpoint(
    { organizationId: text },
    shape(
      {
        clockInAt: either(nil, numeric),
        elsewhere: flag,
        shift: either(
          nil,
          shape({ startAt: numeric, endAt: numeric, team: text, away: flag }, true),
        ),
        missing: numeric,
      },
      true,
    ),
  ),
  view: endpoint({ organizationId: text }, readWorkforceView),
  ...attendanceEndpoints,
  ...compensationEndpoints,
  ...payrollEndpoints,
  ...timeEndpoints,
  ...businessEndpoints,
}

type WorkforceCommand = Commands<typeof workforce, never>
type WorkforceResult<TCommand extends WorkforceCommand> =
  (typeof workforce)[TCommand['action']]['response'] extends Check<infer TResult> ? TResult : never

export function parseWorkforce(input: unknown): WorkforceCommand {
  if (!object(input) || !text(input.action) || !Object.hasOwn(workforce, input.action))
    throw Error('Invalid operation')
  const { action, ...body } = input
  if (!workforce[action as keyof typeof workforce].request(body))
    throw Error('Invalid workforce request')
  return input as WorkforceCommand
}

export function validateWorkforceResult(input: WorkforceCommand, value: unknown) {
  if (!workforce[input.action].response(value)) throw Error('Invalid workforce response')
  return value
}

export type WorkforceTransport = <T extends WorkforceCommand>(
  command: T,
) => Promise<WorkforceResult<T>>
export async function checkedWorkforce<T extends WorkforceCommand>(
  command: T,
  send: (command: WorkforceCommand) => Promise<unknown>,
): Promise<WorkforceResult<T>> {
  const parsed = parseWorkforce(command)
  return validateWorkforceResult(parsed, await send(parsed)) as WorkforceResult<T>
}
export type { CatalogCommand } from '../../modules/issues/contracts'
export type { BoardCommand } from '../../modules/project/contracts'
