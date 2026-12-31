import { uuidV4 } from '../../../shared/primitives/values'

/** Canonical logical principal identifier for repository Actions Bot executions. */
export const ACTIONS_BOT_ID = '00000000-0000-4000-8000-000000000001'

/** Registered step declaration stored inside an immutable workflow revision. */
export type WorkflowStepSpec = {
  id: 'inspect' | 'track' | 'summary'
  action: 'issues/list@v1' | 'issues/create@v1' | 'summary/record@v1'
  sideEffect: 'read' | 'write'
}

/** Canonical ordered step pipeline for the `milestone@1` workflow template. */
export const MILESTONE_WORKFLOW_STEPS: ReadonlyArray<WorkflowStepSpec> = [
  { id: 'inspect', action: 'issues/list@v1', sideEffect: 'read' },
  { id: 'track', action: 'issues/create@v1', sideEffect: 'write' },
  { id: 'summary', action: 'summary/record@v1', sideEffect: 'read' },
]

/** Event trigger configuration owned by an immutable workflow revision. */
export type MilestoneClosedTrigger = {
  kind: 'milestone.closed'
  milestone: string
  target: string
}

/** Immutable definition snapshot published each time workflow configuration changes. */
export type WorkflowRevision = {
  id: string
  name: string
  revision: number
  template: 'milestone@1'
  triggers: {
    manual: true
    event: MilestoneClosedTrigger | null
  }
  config: {
    milestone: string
    target: string
    labels: Array<string>
    assignees: Array<string>
  }
  permissions: {
    issues: 'write'
  }
  steps: Array<WorkflowStepSpec>
}

/**
 * Stateful workflow aggregate root.
 *
 * `revision` numbers immutable {@link WorkflowRevision} definitions.
 * `generation` guards concurrent management writes (edit, toggle, approve, revoke).
 * `activeGrantId` points to an independent Grant aggregate; null means unapproved.
 */
export type Workflow = {
  id: string
  enabled: boolean
  revision: number
  generation: number
  activeGrantId: string | null
  definition: WorkflowRevision
}

/** Extracts a defensive copy of the immutable {@link WorkflowRevision}. */
export function snapshotRevision(revision: WorkflowRevision): WorkflowRevision {
  return {
    id: revision.id,
    name: revision.name,
    revision: revision.revision,
    template: revision.template,
    triggers: {
      manual: true,
      event: revision.triggers.event ? { ...revision.triggers.event } : null,
    },
    config: {
      milestone: revision.config.milestone,
      target: revision.config.target,
      labels: [...revision.config.labels],
      assignees: [...revision.config.assignees],
    },
    permissions: { issues: revision.permissions.issues },
    steps: revision.steps.map((step) => ({ ...step })),
  }
}

/** Compares two definitions using normalized names and set equality for labels/assignees. */
export function sameDefinition(a: WorkflowRevision, b: WorkflowRevision): boolean {
  const equalSet = (x: Array<string>, y: Array<string>) =>
    x.length === y.length && x.every((item) => y.includes(item))
  return (
    a.name === b.name &&
    a.config.milestone === b.config.milestone &&
    Boolean(a.triggers.event) === Boolean(b.triggers.event) &&
    (a.triggers.event?.milestone ?? null) === (b.triggers.event?.milestone ?? null) &&
    equalSet(a.config.labels, b.config.labels) &&
    equalSet(a.config.assignees, b.config.assignees)
  )
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

/** Validates an immutable {@link WorkflowRevision} and rejects legacy or malformed shapes. */
export function checkRevision(value: unknown): WorkflowRevision {
  if (!isRecord(value)) throw Error('Invalid workflow revision')
  if (
    'approval' in value ||
    'enabled' in value ||
    'generation' in value ||
    'version' in value ||
    'activeGrantId' in value
  )
    throw Error('Invalid revision snapshot')
  if (
    typeof value.id !== 'string' ||
    value.template !== 'milestone@1' ||
    typeof value.revision !== 'number' ||
    !Number.isSafeInteger(value.revision) ||
    value.revision < 1 ||
    typeof value.name !== 'string' ||
    !value.name.trim() ||
    value.name.length > 120 ||
    !isRecord(value.triggers) ||
    value.triggers.manual !== true ||
    !isRecord(value.permissions) ||
    value.permissions.issues !== 'write' ||
    !Array.isArray(value.steps) ||
    value.steps.length === 0
  )
    throw Error('Invalid workflow revision')
  if (!isRecord(value.config)) throw Error('Invalid workflow config')
  const config = value.config
  if (
    typeof config.milestone !== 'string' ||
    typeof config.target !== 'string' ||
    !config.target ||
    !Array.isArray(config.labels) ||
    config.labels.length > 10 ||
    config.labels.some((label) => typeof label !== 'string' || !label || label.includes(',')) ||
    new Set(config.labels).size !== config.labels.length ||
    !Array.isArray(config.assignees) ||
    config.assignees.length > 10 ||
    new Set(config.assignees).size !== config.assignees.length
  )
    throw Error('Invalid workflow config')
  uuidV4(value.id)
  uuidV4(config.milestone)
  for (const assignee of config.assignees) {
    if (typeof assignee !== 'string') throw Error('Invalid workflow config')
    uuidV4(assignee)
  }
  const event = value.triggers.event
  if (event !== null) {
    if (
      !isRecord(event) ||
      event.kind !== 'milestone.closed' ||
      event.milestone !== config.milestone ||
      typeof event.target !== 'string' ||
      !event.target
    )
      throw Error('Invalid workflow trigger')
  }
  const validStepIds = new Set(['inspect', 'track', 'summary'])
  const validActions = new Set(['issues/list@v1', 'issues/create@v1', 'summary/record@v1'])
  for (const step of value.steps) {
    if (
      !isRecord(step) ||
      typeof step.id !== 'string' ||
      typeof step.action !== 'string' ||
      !validStepIds.has(step.id) ||
      !validActions.has(step.action) ||
      (step.sideEffect !== 'read' && step.sideEffect !== 'write')
    )
      throw Error('Invalid workflow step spec')
  }
  return value as WorkflowRevision
}

/** Validates a stateful {@link Workflow} aggregate root. */
export function checkWorkflow(value: unknown): Workflow {
  if (!isRecord(value)) throw Error('Invalid workflow')
  if ('approval' in value || 'version' in value) throw Error('Legacy workflow rejected')
  if (typeof value.id !== 'string') throw Error('Invalid workflow')
  uuidV4(value.id)
  const definition = checkRevision(value.definition)
  if (
    definition.id !== value.id ||
    definition.revision !== value.revision ||
    typeof value.enabled !== 'boolean' ||
    typeof value.generation !== 'number' ||
    !Number.isSafeInteger(value.generation) ||
    value.generation < definition.revision
  )
    throw Error('Invalid workflow state')
  if (value.activeGrantId !== null) {
    if (typeof value.activeGrantId !== 'string') throw Error('Invalid workflow grant link')
    uuidV4(value.activeGrantId)
    if (!definition.triggers.event) throw Error('Invalid grant on manual workflow')
  }
  return value as Workflow
}
