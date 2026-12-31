type JobBasis = {
  assignmentId: string
  seat: string
  revision: number
  jobCode: string
  title: string
}
export type JobReader = {
  basis: (org: string, user: string, membership: string, at: number) => Promise<JobBasis | null>
}
