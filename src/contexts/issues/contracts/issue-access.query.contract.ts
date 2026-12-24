import type { RepositoryId } from '../../../shared/kernel/repository-id'

type IssueSummary = {
  id: string
  repositoryId: RepositoryId
  number: number
  title: string
  state: 'open' | 'closed'
  assignees?: ReadonlyArray<string>
  milestoneNumber?: number | null
}

export type IssueLookup = (
  kind: 'personal' | 'organization',
  ownerId: string,
  repo: string,
  number: number,
) => Promise<IssueSummary | null>
