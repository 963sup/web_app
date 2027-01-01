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
import type { Requests, Value } from '../../../shared/primitives/schema'

const entry = { revision: numeric, code: text, name: text, active: flag, maxGrade: numeric }
const row = shape({
  jobCode: text,
  familyName: text,
  code: text,
  title: text,
  team: text,
  state: one('active', 'frozen', 'closed'),
  revision: numeric,
  holder: text,
  label: text,
  occupied: flag,
  teamValid: flag,
})
const view = shape({
  policyId: optional(text),
  quotes: optional(list(shape({ jobCode: text, rate: numeric }))),
  owner: flag,
  catalog: list(shape(entry)),
  rows: list(row),
  people: list(shape({ id: text, label: text, previousRate: optional(numeric) })),
  teams: list(text),
})
const result = shape({ revision: numeric })
const write = { org: text, code: text, revision: numeric, key: text }
const quote = optional(
  shape({ policyId: text, previousRate: numeric, rate: numeric, consent: text }, true),
)
export const positionsApi = {
  positions: {
    configureTeam: endpoint({ ...write, team: text, name: text }, result),
    saveEntry: endpoint({ ...write, name: text, active: flag, maxGrade: numeric }, result),
    list: endpoint({ org: text }, view),
    history: endpoint(
      { org: text, code: text },
      list(
        shape({
          jobCode: text,
          familyName: text,
          label: text,
          title: text,
          team: text,
          start: numeric,
          end: numeric,
          reason: text,
        }),
      ),
    ),
    create: endpoint({ jobCode: text, ...write }, result),
    update: endpoint({ jobCode: text, ...write }, result),
    assign: endpoint({ ...write, user: text, quote }, result),
    transfer: endpoint({ ...write, jobCode: text, reason: text, quote }, result),
    end: endpoint({ ...write, reason: text }, result),
    freeze: endpoint(write, result),
    resume: endpoint(write, result),
    close: endpoint(write, result),
  },
}
export type PositionInput = Requests<typeof positionsApi>
export type Roster = Value<typeof view>
