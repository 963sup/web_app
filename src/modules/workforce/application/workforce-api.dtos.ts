import {
  endpoint,
  flag,
  list,
  numeric,
  optional,
  shape,
  text,
} from '../../../shared/primitives/schema'
import type { Requests, Value } from '../../../shared/primitives/schema'

const entry = { revision: numeric, code: text, name: text, active: flag, maxGrade: numeric }
const current = shape({
  secondary: optional(list(text)),
  user: text,
  team: text,
  id: text,
  jobCode: text,
  title: text,
  label: text,
})
const view = shape({
  policyId: optional(text),
  quotes: optional(list(shape({ jobCode: text, rate: numeric, allowance: optional(numeric) }))),
  canManage: flag,
  catalog: list(shape(entry)),
  assignments: list(current),
  departments: list(shape({ team: text, code: text })),
  previousRates: optional(list(shape({ user: text, rate: numeric }))),
  teams: list(text),
})
const result = shape({ revision: numeric })
const write = { org: text, code: text, revision: numeric, key: text }
const quote = optional(
  shape({ policyId: text, previousRate: numeric, rate: numeric, consent: text }, true),
)
const change = { org: text, user: text, team: text, key: text }
export const positionsApi = {
  positions: {
    configureTeam: endpoint({ ...write, team: text, name: text }, result),
    saveEntry: endpoint({ ...write, name: text, active: flag, maxGrade: numeric }, result),
    list: endpoint({ org: text }, view),
    history: endpoint(
      { org: text, user: text },
      list(
        shape({
          jobCode: text,
          familyName: text,
          secondary: optional(list(text)),
          label: text,
          title: text,
          team: text,
          start: numeric,
          end: numeric,
          reason: text,
        }),
      ),
    ),
    assign: endpoint({ ...change, jobCode: text, secondary: optional(list(text)), quote }, result),
    transfer: endpoint(
      {
        ...change,
        join: optional(flag),
        assignmentId: text,
        jobCode: text,
        secondary: optional(list(text)),
        reason: text,
        quote,
      },
      result,
    ),
    end: endpoint({ ...change, assignmentId: text, reason: text }, result),
  },
}
export type PositionInput = Requests<typeof positionsApi>
export type Roster = Value<typeof view>
