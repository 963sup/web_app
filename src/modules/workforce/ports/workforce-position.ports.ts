import type { JobGrade } from '../domain/workforce-job-grade.aggregates'
import { numeric, one, optional, shape, text } from '../../../shared/primitives/schema'
import type { Value } from '../../../shared/primitives/schema'

const core = {
  familyId: optional(text),
  jobGradeId: optional(text),
  org: text,
  code: text,
  title: text,
  team: text,
  generation: text,
  revision: numeric,
}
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
export const family = shape({
  revision: optional(numeric),
  id: text,
  code: text,
  name: text,
  organizationId: text,
})
export type PositionStore = {
  grades: () => Promise<
    Array<{ revision: number; id: string; code: string; name: string; rank: number }>
  >
  families: () => Promise<Array<Value<typeof family> & { revision: number }>>
  classification: (
    kind: 'grade' | 'family',
    code: string,
  ) => Promise<{ id: string; revision: number } | null>
  revise: (
    code: string,
    changes: { name: string; revision: number; rank?: number },
    key: string,
    signature: string,
  ) => void
  addFamily: (item: Value<typeof family>) => void
  addGrade: (item: JobGrade) => void

  all: () => Promise<Array<Position>>
  get: (code: string) => Promise<Position | null>
  history: (code: string) => Promise<Array<Assignment>>
  current: (id: string) => Promise<Assignment>
  primary: (user: string) => Promise<string | null>
  receipt: (key: string) => Promise<{ signature: string; revision: number } | null>
  commit: (p: Position, key: string, signature: string, a?: Assignment) => void
}
