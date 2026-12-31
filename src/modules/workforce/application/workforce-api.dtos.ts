import { endpoint, flag, list, numeric, one, shape, text } from '../../../shared/primitives/schema'
import type { Requests, Value } from '../../../shared/primitives/schema'

const row = shape({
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
  owner: flag,
  rows: list(row),
  people: list(shape({ id: text, label: text })),
  teams: list(text),
})
const result = shape({ revision: numeric })
const write = { org: text, code: text, revision: numeric, key: text }
export const positionsApi = {
  positions: {
    list: endpoint({ org: text }, view),
    history: endpoint(
      { org: text, code: text },
      list(
        shape({ label: text, title: text, team: text, start: numeric, end: numeric, reason: text }),
      ),
    ),
    create: endpoint({ ...write, title: text, team: text }, result),
    update: endpoint({ ...write, title: text, team: text }, result),
    assign: endpoint({ ...write, user: text }, result),
    end: endpoint({ ...write, reason: text }, result),
    freeze: endpoint(write, result),
    resume: endpoint(write, result),
    close: endpoint(write, result),
  },
}
export type PositionInput = Requests<typeof positionsApi>
export type Roster = Value<typeof view>
