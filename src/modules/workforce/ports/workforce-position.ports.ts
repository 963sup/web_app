import { numeric, one, shape, text } from '../../../shared/primitives/schema'
import type { Value } from '../../../shared/primitives/schema'

const core = { org: text, code: text, title: text, team: text, generation: text, revision: numeric }
export const position = shape({
  ...core,
  state: one('active', 'frozen', 'closed'),
  assignment: text,
  createdAt: numeric,
  createdBy: text,
  updatedAt: numeric,
})
export const assignment = shape({
  ...core,
  id: text,
  user: text,
  membership: text,
  assignedBy: text,
  start: numeric,
  end: numeric,
  reason: text,
  endedBy: text,
})
export type Position = Value<typeof position>
export type Assignment = Value<typeof assignment>
export type PositionStore = {
  all: () => Promise<Array<Position>>
  get: (code: string) => Promise<Position | null>
  history: (code: string) => Promise<Array<Assignment>>
  current: (id: string) => Promise<Assignment>
  primary: (user: string) => Promise<string | null>
  receipt: (key: string) => Promise<{ signature: string; revision: number } | null>
  commit: (p: Position, key: string, signature: string, a?: Assignment) => void
}
