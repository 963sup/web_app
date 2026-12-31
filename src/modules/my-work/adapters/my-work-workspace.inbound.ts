import type { Requests } from '../../../shared/primitives/schema'
import type { myWorkApi } from '../application/my-work-api.dtos'
import { queryMyWorkFeed } from '../application/my-work-feed.queries'
import type { MyWorkFeedDeps } from '../application/my-work-feed.queries'

type MyWorkWorkspaceInput = Requests<typeof myWorkApi>

export async function handleMyWorkWorkspace(
  deps: MyWorkFeedDeps,
  actor: string,
  input: MyWorkWorkspaceInput,
) {
  const { kind } = input
  return queryMyWorkFeed(deps, actor, {
    kind,
    repository: input.repository?.trim(),
    search: input.search?.trim(),
    sort: input.sort,
    cursor: input.cursor?.trim(),
    limit: input.limit,
    state: kind === 'issues' ? input.state : undefined,
    issueScope: kind === 'issues' ? input.scope : undefined,
    label: kind === 'issues' ? input.label?.trim() : undefined,
    author: input.author?.trim(),
    assignee: kind === 'issues' ? input.assignee?.trim() : undefined,
    category: kind === 'discussions' ? input.category : undefined,
    answered: kind === 'discussions' ? input.answered : undefined,
    locked: kind === 'discussions' ? input.locked : undefined,
    discussionScope:
      kind === 'discussions' ? (input.scope === 'assigned' ? undefined : input.scope) : undefined,
  })
}
