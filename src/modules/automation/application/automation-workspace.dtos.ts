import type { Value } from '../../../shared/primitives/schema'
import {
  either,
  flag,
  list,
  nil,
  numeric,
  one,
  optional,
  shape,
  text,
} from '../../../shared/primitives/schema'

const readStep = shape({
  id: one('inspect', 'track', 'summary'),
  action: one('issues/list@v1', 'issues/create@v1', 'summary/record@v1'),
  status: one('pending', 'running', 'completed', 'skipped', 'failed', 'uncertain'),
  startedAt: either(nil, numeric),
  endedAt: either(nil, numeric),
  errorKind: either(nil, one('retryable', 'terminal', 'uncertain')),
  summary: either(nil, text),
})

export const readActionsView = shape({
  repositoryId: text,
  archived: flag,
  canWrite: flag,
  flows: list(
    shape({
      id: text,
      name: text,
      revision: numeric,
      generation: numeric,
      enabled: flag,
      template: one('milestone@1'),
      closed: flag,
      approvalStatus: one('none', 'active', 'needs_reapproval', 'blocked'),
      approvalAction: either(nil, one('approve', 'revoke')),
      approver: either(nil, text),
      canRun: flag,
      nextEnabled: either(nil, flag),
      milestone: text,
      target: text,
      labels: list(text),
      people: list(shape({ id: text, label: text })),
    }),
  ),
  runs: list(
    shape({
      id: text,
      number: numeric,
      workflowId: text,
      rerunOf: either(nil, text),
      actor: text,
      attempt: numeric,
      started: numeric,
      ended: either(nil, numeric),
      preview: flag,
      status: one('queued', 'in_progress', 'needs_reconciliation', 'completed'),
      conclusion: either(nil, one('success', 'failure')),
      failure: either(nil, one('inspect', 'track')),
      errorKind: either(nil, one('retryable', 'terminal', 'uncertain')),
      reason: either(nil, text),
      canResume: flag,
      canRerun: flag,
      canReconcile: flag,
      event: optional(shape({ id: text, kind: one('milestone.closed') })),
      flow: shape({
        id: text,
        name: text,
        revision: numeric,
        closed: flag,
        approver: either(nil, text),
        milestone: text,
        target: text,
        labels: list(text),
        people: list(shape({ id: text, label: text })),
      }),
      result: either(
        nil,
        shape({
          count: either(nil, numeric),
          number: either(nil, numeric),
          outcome: one('closed', 'expired', 'clear', 'preview', 'existing', 'created'),
        }),
      ),
      steps: list(readStep),
    }),
  ),
  milestones: list(shape({ number: numeric, title: text, id: text })),
  labels: list(text),
})

export const readRevisionHistory = shape({
  revisions: list(
    shape({
      revision: numeric,
      name: text,
      closed: flag,
      target: text,
      labels: list(text),
      people: list(shape({ id: text, label: text })),
    }),
  ),
})

export type ActionsView = Value<typeof readActionsView>
export type Flow = ActionsView['flows'][number]
export type Run = ActionsView['runs'][number]
export type Step = Run['steps'][number]
export type Person = Flow['people'][number]
export type RevisionItem = Value<typeof readRevisionHistory>['revisions'][number]
