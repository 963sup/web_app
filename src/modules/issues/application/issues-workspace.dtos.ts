import type { Value } from '../../../shared/primitives/schema'
import {
  dictionary,
  either,
  flag,
  list,
  nil,
  numeric,
  one,
  readonlyList,
  shape,
  text,
} from '../../../shared/primitives/schema'

export const readIssueListView = shape({
  repositoryId: text,
  labelCatalog: dictionary(shape({ name: text, color: text, description: text })),
  canManageLabels: flag,
  canTriage: flag,
  canWrite: flag,
  items: list(
    shape({
      id: text,
      number: numeric,
      title: text,
      state: one('closed', 'open'),
      authorLabel: text,
      labels: readonlyList(text),
      assigneeEntries: list(shape({ id: text, label: text })),
      milestoneNumber: either(nil, numeric),
      milestoneTitle: either(nil, text),
      updatedAt: numeric,
      commentCount: numeric,
    }),
  ),
})
export const readIssueDetailView = shape({
  reactions: list(shape({ kind: one('thumbsUp', 'heart'), count: numeric, active: flag })),
  issue: shape({
    id: text,
    number: numeric,
    title: text,
    body: text,
    state: one('closed', 'open'),
    stateReason: either(nil, text),
    labels: readonlyList(text),
    assignees: readonlyList(text),
    assigneeEntries: list(shape({ id: text, label: text })),
    milestoneNumber: either(nil, numeric),
    author: text,
    authorLabel: text,
    createdAt: numeric,
  }),
  milestone: either(nil, shape({ number: numeric, title: text, state: one('closed', 'open') })),
  comments: list(
    shape({ id: text, author: text, authorLabel: text, body: text, createdAt: numeric }),
  ),
  canWrite: flag,
  stateAction: either(
    nil,
    shape({ state: one('closed'), reason: one('completed') }),
    shape({ state: one('open'), reason: one('reopened') }),
  ),
  canTriage: flag,
  canComment: flag,
})
const relationItem = shape({
  removeAction: either(nil, one('removeSubIssue', 'removeBlockedBy')),
  issueId: text,
  redacted: flag,
  title: text,
  state: either(nil, one('closed', 'open')),
  ref: either(nil, shape({ ownerHandle: text, repo: text, number: numeric })),
})
export const readIssueRelationView = shape({
  canWrite: flag,
  parent: either(nil, relationItem),
  subIssues: list(relationItem),
  blockedBy: list(relationItem),
  blocking: list(relationItem),
})
export const readMilestoneListView = shape({
  repositoryId: text,
  assignable: list(shape({ number: numeric, title: text })),
  canWrite: flag,
  milestones: list(
    shape({
      number: numeric,
      title: text,
      description: text,
      dueOn: either(nil, numeric),
      canDelete: flag,
      nextState: either(nil, one('closed', 'open')),
      openIssues: numeric,
      closedIssues: numeric,
      state: one('closed', 'open'),
    }),
  ),
})

export type IssueListView = Value<typeof readIssueListView>
export type IssueDetailView = Value<typeof readIssueDetailView>
export type IssueRelationView = Value<typeof readIssueRelationView>
export type MilestoneListView = Value<typeof readMilestoneListView>
export type RelationItem = Value<typeof relationItem>
export type LabelCatalog = IssueListView['labelCatalog']
export type IssueMilestoneOption = Pick<
  MilestoneListView['milestones'][number],
  'number' | 'title' | 'state'
>
