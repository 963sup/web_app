export type MilestoneTracking = {
  options: () => Promise<{
    milestones: Array<{ id: string; number: number; title: string }>
    labels: Array<string>
  }>
  inspect: (
    id: string,
    labels: Array<string>,
    write: boolean,
  ) => Promise<{
    count: number
    outcome: 'clear' | 'preview' | 'existing' | 'closed' | 'created'
    number: number | null
  }>
}
