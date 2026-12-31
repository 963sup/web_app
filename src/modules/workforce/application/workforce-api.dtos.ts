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

const classification = { familyId: optional(text), jobGradeId: optional(text) }
const entry = { revision: numeric, id: text, code: text, name: text }
const row = shape({
  ...classification,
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
  familyMode: optional(flag),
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
  owner: flag,
  families: list(shape(entry)),
  grades: list(shape({ ...entry, rank: numeric })),
  rows: list(row),
  people: list(shape({ id: text, label: text })),
  teams: list(text),
})
const result = shape({ revision: numeric })
const write = { org: text, code: text, revision: numeric, key: text }
const change = { ...write, id: text, name: text }
export const positionsApi = {
  positions: {
    updateFamily: endpoint(change, result),
    updateGrade: endpoint({ ...change, rank: numeric }, result),
    createGrade: endpoint(
      { org: text, code: text, name: text, rank: numeric },
      shape({ id: text }),
    ),
    createFamily: endpoint({ org: text, code: text, name: text }, shape({ id: text })),
    list: endpoint({ org: text }, view),
    history: endpoint(
      { org: text, code: text },
      list(
        shape({
          ...classification,
          label: text,
          title: text,
          team: text,
          start: numeric,
          end: numeric,
          reason: text,
        }),
      ),
    ),
    create: endpoint({ ...classification, ...write, title: text, team: text }, result),
    update: endpoint({ ...classification, ...write, title: text, team: text }, result),
    assign: endpoint({ ...write, user: text }, result),
    end: endpoint({ ...write, reason: text }, result),
    freeze: endpoint(write, result),
    resume: endpoint(write, result),
    close: endpoint(write, result),
  },
}
export type PositionInput = Requests<typeof positionsApi>
export type Roster = Value<typeof view>
