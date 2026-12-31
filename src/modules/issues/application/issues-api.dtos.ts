import {
  readIssueDetailView,
  readIssueListView,
  readIssueRelationView,
  readMilestoneListView,
} from './issues-workspace.dtos'
import type { Commands } from '../../../shared/primitives/schema'
import {
  either,
  endpoint,
  flag,
  list,
  nil,
  numeric,
  one,
  optional,
  shape,
  text,
} from '../../../shared/primitives/schema'

const repo = { owner: text, repo: text }
const number = either(numeric, text)
const thread = { ...repo, number }
const created = shape({ number: numeric, id: text })
const numbered = shape({ number: numeric })
const identified = shape({ id: text })
const transition = one('open', 'closed')
const optionalText = optional(text)
const stringList = list(text)
const due = optional(either(number, nil))
const issueContent = { title: optionalText, body: optionalText, labels: optionalText }
const label = { ...repo, title: text, color: optionalText, description: optionalText }
const relation = {
  ...thread,
  targetOwner: optionalText,
  targetRepo: optionalText,
  targetNumber: number,
}
const assigned = shape({ number: numeric, assignees: stringList })
const ms = { ...repo, title: text, description: optionalText, dueOn: due }
export const issuesApi = {
  issue: {
    list: endpoint(repo, readIssueListView),
    view: endpoint(thread, readIssueDetailView),
    create: endpoint(
      {
        ...repo,
        ...issueContent,
        title: text,
        assignees: optional(stringList),
        milestoneNumber: due,
      },
      created,
    ),
    edit: endpoint({ ...thread, ...issueContent }, numbered),
    createLabel: endpoint(label, shape({ label: text })),
    editLabel: endpoint({ ...label, labels: text }, shape({ label: text })),
    deleteLabel: endpoint({ ...repo, labels: text }, shape({ label: nil })),
    comment: endpoint({ ...thread, body: text }, identified),
    react: endpoint(
      { ...thread, reaction: one('thumbsUp', 'heart'), active: flag },
      shape({ kind: text, active: flag }),
    ),
    state: endpoint(
      { ...thread, state: transition, reason: optionalText },
      shape({ number: numeric, state: transition }),
    ),
    assign: endpoint({ ...thread, assignee: text }, assigned),
    unassign: endpoint({ ...thread, assignee: text }, assigned),
    setAssignees: endpoint({ ...thread, assignees: stringList }, assigned),
    setMilestone: endpoint(
      { ...thread, milestoneNumber: either(number, nil) },
      shape({ number: numeric, milestoneNumber: either(numeric, nil) }),
    ),
  },
  issueRelation: {
    view: endpoint(thread, readIssueRelationView),
    addSubIssue: endpoint(relation, shape({ parentIssueId: text, childIssueId: text })),
    removeSubIssue: endpoint(relation, shape({ removed: flag, childIssueId: text })),
    addBlockedBy: endpoint(relation, identified),
    removeBlockedBy: endpoint(relation, shape({ removed: flag })),
  },
  milestone: {
    list: endpoint(repo, readMilestoneListView),
    create: endpoint(ms, created),
    edit: endpoint({ ...ms, number }, numbered),
    state: endpoint(
      { ...thread, state: transition },
      shape({ number: numeric, state: transition }),
    ),
    delete: endpoint(thread, shape({ number: numeric, deleted: flag })),
  },
}
type ItemScope = 'owner' | 'repo' | 'number'
export type IssueCommand =
  | Commands<
      typeof issuesApi.issue,
      ItemScope,
      'edit' | 'state' | 'assign' | 'unassign' | 'comment' | 'react' | 'setMilestone'
    >
  | ({ op: 'issueRelation' } & Commands<
      typeof issuesApi.issueRelation,
      ItemScope,
      Exclude<keyof typeof issuesApi.issueRelation, 'view'>
    >)
export type CatalogCommand =
  | ({ op: 'issue' } & Commands<
      typeof issuesApi.issue,
      'owner' | 'repo',
      'createLabel' | 'editLabel' | 'deleteLabel'
    >)
  | ({ op: 'milestone' } & Commands<
      typeof issuesApi.milestone,
      'owner' | 'repo',
      Exclude<keyof typeof issuesApi.milestone, 'list'>
    >)
