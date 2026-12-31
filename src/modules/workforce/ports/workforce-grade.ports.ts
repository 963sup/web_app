export type JobBasis = {
  assignmentId: string
  position: string
  revision: number
  jobGradeId: string
  familyId: string
  title: string
}
export type JobReader = {
  basis: (org: string, user: string, membership: string, at: number) => Promise<JobBasis | null>
}
export type GradeReader = {
  familyExists: (org: string, id: string) => Promise<boolean>
  requirements: (org: string) => Promise<Array<{ jobGradeId: string; familyId: string }>>
  grade: (
    organizationId: string,
    id: string,
  ) => Promise<{ id: string; organizationId: string; archived: boolean } | null>
}
