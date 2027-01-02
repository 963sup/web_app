import { flag, list, numeric, optional, shape, text } from '../../../shared/primitives/schema'
import type { Value } from '../../../shared/primitives/schema'

export const assignment = shape({
  jobCode: text,
  secondary: optional(list(text)),
  secondaryTeams: optional(list(text)),
  org: text,
  team: text,
  revision: numeric,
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
  active: () => Promise<Array<Assignment>>
  direct: (team: string, user: string) => Promise<boolean>
  departments: () => Promise<Array<{ code: string; team: string }>>
  history: (user: string) => Promise<Array<Assignment>>
  current: (id: string) => Promise<Assignment>
  primary: (user: string) => Promise<string | null>
  receipt: (key: string) => Promise<{ signature: string; revision: number } | null>
  commit: (key: string, signature: string, a: Assignment, prior?: Assignment) => void
}
