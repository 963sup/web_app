import type { AnyRepositoryAccess } from '../../collaboration/contracts/repository-access.query.contract'
import type { IssueLookup } from '../contracts/issue-access.query.contract'
import { issueNumber } from '../domain/issues-issue.aggregates'
import type { IssueStore } from '../domain/issues-issue.repositories'

export function issueLookup(store: IssueStore, repoAccess: AnyRepositoryAccess): IssueLookup {
  return async (kind, ownerId, repoName, num) => {
    try {
      const repo = await repoAccess(kind, ownerId, repoName)
      const found = await store.byNumber(repo.repositoryId, issueNumber(num))
      if (!found) return null
      return {
        id: found.id,
        repositoryId: found.repositoryId,
        number: found.number,
        title: found.title,
        state: found.state,
        assignees: found.assignees,
        milestoneNumber: found.milestoneNumber,
      }
    } catch {
      return null
    }
  }
}
