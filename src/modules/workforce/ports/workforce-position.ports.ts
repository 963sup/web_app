import { flag, numeric, one, shape, text } from '../../../shared/primitives/schema'
import type { Value } from '../../../shared/primitives/schema'

const core = {
  jobCode: text,
  org: text,
  code: text,
  team: text,
  generation: text,
  revision: numeric,
}
export const seat = shape({
  ...core,
  state: one('active', 'frozen', 'closed'),
  assignment: text,
  createdAt: numeric,
  createdBy: text,
  updatedAt: numeric,
})
export const assignment = shape({
  ...core,
  title: text,
  familyName: text,
  id: text,
  user: text,
  membership: text,
  assignedBy: text,
  start: numeric,
  end: numeric,
  reason: text,
  endedBy: text,
})
export type Seat = Value<typeof seat>
export type Assignment = Value<typeof assignment>
export const entry = shape({
  code: text,
  name: text,
  maxGrade: numeric,
  revision: numeric,
  active: flag,
  org: text,
})
export type PositionStore = {
  catalog: () => Promise<Array<Value<typeof entry>>>
  availableTeams: () => Promise<Array<string>>
  staffing: (code: string) => Promise<string>
  configureTeam: (
    team: string,
    code: string,
    name: string,
    revision: number,
    key: string,
    signature: string,
  ) => Promise<void>
  saveEntry: (item: Value<typeof entry>, key: string, signature: string) => void
  all: () => Promise<Array<Seat>>
  get: (code: string) => Promise<Seat | null>
  history: (code: string) => Promise<Array<Assignment>>
  current: (id: string) => Promise<Assignment>
  primary: (user: string) => Promise<string | null>
  receipt: (key: string) => Promise<{ signature: string; revision: number } | null>
  commit: (p: Seat, key: string, signature: string, a?: Assignment, prior?: Assignment) => void
}
