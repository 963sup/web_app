import { queryMyWorkFeed } from '../application/my-work-feed.queries'
import type { MyWorkFeedDeps } from '../application/my-work-feed.queries'
import type {
  MyWorkDiscussionAnswered,
  MyWorkDiscussionCategory,
  MyWorkDiscussionLocked,
  MyWorkDiscussionScope,
  MyWorkIssueScope,
  MyWorkIssueState,
  MyWorkSort,
} from '../application/my-work-feed.dtos'

export type MyWorkWorkspaceInput = {
  op: 'myWork'
  kind?: unknown
  repository?: unknown
  search?: unknown
  sort?: unknown
  cursor?: unknown
  limit?: unknown
  state?: unknown
  scope?: unknown
  label?: unknown
  author?: unknown
  assignee?: unknown
  category?: unknown
  answered?: unknown
  locked?: unknown
}

function asString(value: unknown) {
  return typeof value === 'string' ? value.trim() : undefined
}

function parseIssueState(value: unknown): MyWorkIssueState | undefined {
  return value === 'open' || value === 'closed' || value === 'all' ? value : undefined
}

function parseIssueScope(value: unknown): MyWorkIssueScope | undefined {
  return value === 'all' || value === 'created' || value === 'assigned' ? value : undefined
}

function parseDiscussionScope(value: unknown): MyWorkDiscussionScope | undefined {
  return value === 'all' || value === 'created' ? value : undefined
}

function parseDiscussionCategory(value: unknown): MyWorkDiscussionCategory | undefined {
  return value === 'all' ||
    value === 'general' ||
    value === 'qna' ||
    value === 'ideas' ||
    value === 'announcements'
    ? value
    : undefined
}

function parseDiscussionAnswered(value: unknown): MyWorkDiscussionAnswered | undefined {
  return value === 'all' || value === 'answered' || value === 'unanswered' ? value : undefined
}

function parseDiscussionLocked(value: unknown): MyWorkDiscussionLocked | undefined {
  return value === 'all' || value === 'locked' || value === 'unlocked' ? value : undefined
}

function parseSort(value: unknown): MyWorkSort | undefined {
  return value === 'updated' || value === 'created' ? value : undefined
}

export async function handleMyWorkWorkspace(
  deps: MyWorkFeedDeps,
  actor: string,
  input: MyWorkWorkspaceInput,
) {
  const kind = input.kind === 'issues' || input.kind === 'discussions' ? input.kind : undefined
  if (!kind) throw Error('Invalid myWork kind')

  return queryMyWorkFeed(deps, actor, {
    kind,
    repository: asString(input.repository),
    search: asString(input.search),
    sort: parseSort(input.sort),
    cursor: asString(input.cursor),
    limit: typeof input.limit === 'number' ? input.limit : undefined,
    state: kind === 'issues' ? parseIssueState(input.state) : undefined,
    issueScope: kind === 'issues' ? parseIssueScope(input.scope) : undefined,
    label: kind === 'issues' ? asString(input.label) : undefined,
    author: asString(input.author),
    assignee: kind === 'issues' ? asString(input.assignee) : undefined,
    category: kind === 'discussions' ? parseDiscussionCategory(input.category) : undefined,
    answered: kind === 'discussions' ? parseDiscussionAnswered(input.answered) : undefined,
    locked: kind === 'discussions' ? parseDiscussionLocked(input.locked) : undefined,
    discussionScope: kind === 'discussions' ? parseDiscussionScope(input.scope) : undefined,
  })
}
