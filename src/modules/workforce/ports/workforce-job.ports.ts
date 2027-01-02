type JobBasis = {
  assignmentId: string
  revision: number
  jobCode: string
  secondary?: Array<string> | undefined
  title: string
}
export type JobReader = {
  basis: (org: string, user: string, membership: string, at: number) => Promise<JobBasis | null>
}
