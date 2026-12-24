export type JobGrade = Readonly<{
  id: string
  organizationId: string
  code: string
  name: string
  rank: number
  description: string
  archived: boolean
}>

export function jobGrade(input: Omit<JobGrade, 'archived'>): JobGrade {
  if (
    ![input.id, input.organizationId, input.code, input.name].every((value) => value.trim()) ||
    !Number.isSafeInteger(input.rank) ||
    input.rank < 1
  )
    throw Error('Invalid job grade')
  return { ...input, code: input.code.trim(), archived: false }
}

export function archiveJobGrade(grade: JobGrade): JobGrade {
  return { ...grade, archived: true }
}
