import {
  endpoint,
  flag,
  list,
  numeric,
  one,
  optional,
  shape,
  text,
} from '../../../shared/primitives/schema'
import type { Commands, Value } from '../../../shared/primitives/schema'
import type { CatalogEntry } from '../../../shared/kernel/job-code'

const rules = {
  bases: list(
    shape(
      {
        family: text,
        allowSecondary: optional(flag),
        secondaryBps: optional(numeric),
        positionBps: numeric,
        gradeBps: numeric,
        base: numeric,
        overrides: optional(list(shape({ code: text, formula: text }, true))),
      },
      true,
    ),
  ),
}
export const policyView = shape({
  ...rules,
  rates: list(shape({ jobCode: text, rate: numeric, allowance: optional(numeric) })),
  id: text,
  previous: text,
  requestedBy: text,
})
export const memberPay = shape({
  accountId: text,
  secondary: optional(list(text)),
  assignmentId: text,
  jobCode: text,
  rate: numeric,
})
const result = shape({ id: text })
export const compensationEndpoints = {
  proposePolicy: endpoint({ organizationId: text, previous: text, ...rules }, result),
  decidePolicy: endpoint(
    {
      organizationId: text,
      id: text,
      status: one('approved', 'rejected'),
      reason: text,
      consent: text,
      review: list(memberPay),
    },
    result,
  ),
}
export type PayCommand = Commands<typeof compensationEndpoints, never>
export type CompensationViewProjection = {
  canPropose?: boolean
  catalog?: ReadonlyArray<CatalogEntry>
  members: ReadonlyArray<{ id: string; label: string; job?: { jobCode: string; title: string } }>
  policy?: Value<typeof policyView>
  pendingPolicies?: ReadonlyArray<Value<typeof policyView>>
  pay?: ReadonlyArray<Value<typeof memberPay>>
}
