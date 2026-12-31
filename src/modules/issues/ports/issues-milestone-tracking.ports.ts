export type MilestoneTracking = {
  options: () => Promise<{
    milestones: Array<{ id: string; number: number; title: string }>
    labels: Array<string>
  }>
  eligible: (id: string) => Promise<boolean>
  current: (id: string, transition: number) => Promise<boolean | null>
  inspect: (
    id: string,
    labels: Array<string>,
    write: boolean,
    assignees?: ReadonlyArray<string>,
  ) => Promise<{
    count: number
    outcome: 'clear' | 'preview' | 'existing' | 'closed' | 'created'
    number: number | null
  }>
}
