import type { JobGrade } from '../domain/compensation-job-grade.aggregates'
import type { Compensation } from '../domain/compensation-record.aggregates'

export type CompensationStore = {
  gradeByCode: (organizationId: string, code: string) => Promise<JobGrade | null>
  grade: (organizationId: string, id: string) => Promise<JobGrade | null>
  createGrade: (grade: JobGrade) => void
  load: (id: string) => Promise<Compensation | null>
  create: (value: Compensation) => void
  save: (value: Compensation) => void
  versions: (organizationId: string, accountId: string) => Promise<ReadonlyArray<Compensation>>
}

export type CompensationAuthorization = (request: {
  actorAccountId: string
  organizationId: string
  accountId?: string
  membershipRevision?: string
  action: 'grade' | 'propose' | 'decide'
}) => Promise<boolean>
