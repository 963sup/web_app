import { enterpriseGovernance } from '../../modules/enterprise/application/enterprise-governance.dtos'
import { repositoryGovernance } from '../../modules/collaboration/application/collaboration-governance.dtos'
import { organizationGovernance } from '../../modules/organization/application/organization-governance.dtos'
import { accountGovernance } from '../../modules/identity/application/identity-governance.dtos'
import {
  attendanceEndpoints,
  readLocationPolicy,
} from '../../modules/attendance/application/attendance-api.dtos'
import { compensationEndpoints } from '../../modules/compensation/application/compensation-api.dtos'
import { payrollEndpoints } from '../../modules/payroll/application/payroll-api.dtos'
import { automationApi } from '../../modules/automation/application/automation-api.dtos'
import { collaborationApi } from '../../modules/collaboration/application/collaboration-api.dtos'
import { discussionsApi } from '../../modules/discussions/application/discussions-api.dtos'
import { positionsApi } from '../../modules/workforce/application/workforce-api.dtos'
import { documentsApi } from '../../modules/documents/application/documents-api.dtos'
import { enterpriseApi } from '../../modules/enterprise/application/enterprise-api.dtos'
import { identityApi } from '../../modules/identity/application/identity-api.dtos'
import { issuesApi } from '../../modules/issues/application/issues-api.dtos'
import { notificationsApi } from '../../modules/notifications/application/notifications-api.dtos'
import { organizationApi } from '../../modules/organization/application/organization-api.dtos'
import { projectApi } from '../../modules/project/application/project-api.dtos'
import { socialApi } from '../../modules/social/application/social-api.dtos'
import { achievementsApi } from '../../modules/achievements/application/achievements-api.dtos'
import { myWorkApi } from '../../modules/my-work/application/my-work-api.dtos'
import type { EnterpriseAuditEntry } from '../../modules/enterprise/application/enterprise-workspace.dtos'
import { readPublicProfile } from '../../modules/identity/application/identity-workspace.dtos'
import { readRepoLinkItem } from '../../modules/collaboration/application/collaboration-workspace.dtos'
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
    following: flag,
    discussionSource: optional(text),
    basePermission: optional(text),
    memberCount: optional(numeric),
    repos: list(shape({ name: text, permission: text })),
    teams: list(shape({ team: text, parent: text, role: either(nil, text), owner: flag })),
    projects: list(shape({ number: numeric, title: text, description: text, closed: flag })),
  }),
)
const readHomeSummary = shape({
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
  settlementRows: list(
    shape({ attendanceId: text, label: text, amount: numeric, canDecide: flag, canPay: flag }),
  ),
  completedAttendances: list(
    shape({ id: text, label: text, clockInAt: numeric, clockOutAt: numeric }),
  ),
  familyMode: optional(flag),
  families: optional(list(shape({ id: text, name: text, code: text }))),
  members: list(
    shape({
      id: text,
      label: text,
      job: optional(shape({ jobGradeId: text, familyId: text, title: text })),
    }),
  ),
  attendance: either(nil, shape({ organizationId: text, clockInAt: numeric })),
  grades: list(shape({ id: text, code: text, name: text })),
  bands: optional(
    list(
      shape({
        familyId: optional(text),
        jobGradeId: text,
        minimum: numeric,
        midpoint: numeric,
        maximum: numeric,
      }),
    ),
  ),
  salaryRequests: list(
    shape({
      id: text,
      familyId: optional(text),
      activate: optional(flag),
      jobGradeId: text,
      minimum: numeric,
      midpoint: numeric,
      maximum: numeric,
    }),
  ),
  compensationRequests: list(
    shape({
      id: text,
      accountId: text,
      label: text,
      familyId: optional(text),
      title: optional(text),
      jobGradeId: text,
      rate: numeric,
      effectiveFrom: numeric,
    }),
  ),
})

const workforce = {
  view: endpoint({ organizationId: text }, readWorkforceView),
  ...attendanceEndpoints,
  ...compensationEndpoints,
  ...payrollEndpoints,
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
