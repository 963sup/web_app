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

export const readActionsView = shape({
  repositoryId: text,
  archived: flag,
  canWrite: flag,
  flows: list(
    shape({
      closed: optional(flag),
      needsApproval: optional(flag),
      approved: optional(flag),
      blocked: optional(flag),
      approver: either(nil, text),
      people: optional(list(shape({ id: text, label: text }))),
      id: text,
      revision: numeric,
      generation: numeric,
      canRun: flag,
      nextEnabled: either(nil, flag),
      approvalAction: either(nil, one('approve', 'revoke')),
      enabled: flag,
      name: text,
      milestone: text,
      labels: list(text),
      target: text,
    }),
  ),
  runs: list(
    shape({
      event: optional(shape({ id: text })),
      reason: optional(text),
      id: text,
      actor: text,
      flow: shape({
        closed: optional(flag),
        approver: either(nil, text),
        people: optional(list(shape({ id: text, label: text }))),
        id: text,
        revision: numeric,
        name: text,
        milestone: text,
        labels: list(text),
        target: text,
      }),
      started: numeric,
      preview: flag,
      status: text,
      conclusion: either(nil, text),
      failure: either(nil, text),
      canResume: flag,
      result: either(
        nil,
        shape({
          count: either(nil, numeric),
          number: either(nil, numeric),
          outcome: one('closed', 'expired', 'clear', 'preview', 'existing', 'created'),
        }),
      ),
    }),
  ),
  milestones: list(shape({ number: numeric, title: text, id: text })),
  labels: list(text),
})
export type ActionsView = Value<typeof readActionsView>
export type Flow = ActionsView['flows'][number]
export type Run = ActionsView['runs'][number]
export type Person = NonNullable<Flow['people']>[number]
