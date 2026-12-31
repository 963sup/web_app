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
  bands: optional(
    list(shape({ jobCode: text, minimum: numeric, midpoint: numeric, maximum: numeric })),
  ),
  owner: flag,
  catalog: list(shape(entry)),
  rows: list(row),
  people: list(shape({ id: text, label: text })),
  teams: list(text),
})
const result = shape({ revision: numeric })
const write = { org: text, code: text, revision: numeric, key: text }
export const positionsApi = {
  positions: {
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
    create: endpoint({ jobCode: text, ...write, team: text }, result),
    update: endpoint({ jobCode: text, ...write, team: text }, result),
    assign: endpoint({ ...write, user: text }, result),
    end: endpoint({ ...write, reason: text }, result),
    freeze: endpoint(write, result),
    resume: endpoint(write, result),
    close: endpoint(write, result),
  },
}
export type PositionInput = Requests<typeof positionsApi>
export type Roster = Value<typeof view>
