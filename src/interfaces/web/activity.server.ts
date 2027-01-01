import { repositoryContext } from './workspace-access.server'
import { list, numeric, one, optional, shape, text } from '../../shared/primitives/schema'
import { repositoryId } from '../../shared/kernel/repository-id'
import {
  achievementStore,
  handleIssueActivityForAchievements,
} from '../../modules/achievements/server'
import { channelBindingQuery } from '../../modules/identity/server'
import {
  handleActivity,
  notificationStore as notificationRepository,
} from '../../modules/notifications/server'
import type { DiscussionActivityEvent } from '../../modules/discussions/contracts'
import type { IssueActivityEvent } from '../../modules/issues/contracts'
import { repositoryAssigneeEligibility } from '../../modules/collaboration/server'
import { outboxWriter as createOutboxWriter } from '../../infrastructure/firebase/outbox.server'
import { firebaseTransaction } from '../../infrastructure/firebase/runtime.server'
import { enqueueOutboxEvent } from '../../platform/execution/outbox.server'
import type { OutboxEvent, OutboxWriter } from '../../platform/execution/outbox.contract'

const ACTIVITY_ISSUE_NOTIFY_TYPE = 'activity.issue.notify'
const ACTIVITY_ISSUE_ACHIEVE_TYPE = 'activity.issue.achieve'
const ACTIVITY_DISCUSSION_NOTIFY_TYPE = 'activity.discussion.notify'

/**
 * Enqueues domain activity events atomically inside the primary write transaction.
 * Separate outbox records isolate notifications and achievements retries and dead-letters.
 */
// One buffer per transaction attempt. Only the caller that accepted the command stages events.
export function transactionActivity(outbox: OutboxWriter, now: number) {
  const issues: Array<IssueActivityEvent> = []
  const discussions: Array<DiscussionActivityEvent> = []
  return {
    emitIssue: (event: IssueActivityEvent) => {
      issues.push(event)
    },
    emitDiscussion: (event: DiscussionActivityEvent) => {
      discussions.push(event)
    },
    commitActivity: () => enqueueCommittedActivity(outbox, issues, discussions, now),
  }
}
export function enqueueCommittedActivity(
  outbox: OutboxWriter,
  pendingIssueEvents: ReadonlyArray<IssueActivityEvent>,
  pendingDiscussionEvents: ReadonlyArray<DiscussionActivityEvent>,
  now: number,
): number {
  let count = 0
  for (const event of pendingIssueEvents) {
    enqueueOutboxEvent(
      outbox,
      {
        id: 'act-issue-notify-' + event.eventId,
        type: ACTIVITY_ISSUE_NOTIFY_TYPE,
        aggregateId: event.repositoryId,
        payload: { ...event },
      },
      now,
    )
    enqueueOutboxEvent(
      outbox,
      {
        id: 'act-issue-achieve-' + event.eventId,
        type: ACTIVITY_ISSUE_ACHIEVE_TYPE,
        aggregateId: event.repositoryId,
        payload: { ...event },
      },
      now,
    )
    count += 2
  }
  for (const event of pendingDiscussionEvents) {
    enqueueOutboxEvent(
      outbox,
      {
        id: 'act-discussion-notify-' + event.eventId,
        type: ACTIVITY_DISCUSSION_NOTIFY_TYPE,
        aggregateId: event.repositoryId,
        payload: { ...event },
      },
      now,
    )
    count += 1
  }
  return count
}

const common = {
  eventId: text,
  repositoryId: text,
  ownerKind: one('personal', 'organization'),
  ownerId: text,
  ownerHandle: text,
  repoName: text,
  title: text,
  actor: text,
  mentionedAccountIds: list(text),
  threadAuthor: optional(text),
  participantIds: list(text),
  summary: text,
  occurredAt: numeric,
}
const state = optional(one('open', 'closed'))
const issue = shape(
  {
    ...common,
    type: one(
      'issues.created',
      'issues.commented',
      'issues.state-changed',
      'issues.assigned',
      'issues.relation-changed',
    ),
    issueNumber: numeric,
    assignees: list(text),
    previousState: state,
    issueState: state,
    issueCreatedAt: optional(numeric),
  },
  true,
)
const discussion = shape(
  {
    ...common,
    type: one('discussions.created', 'discussions.commented', 'discussions.answered'),
    discussionNumber: numeric,
  },
  true,
)

export async function processActivityOutboxEvent(event: OutboxEvent, now: number): Promise<void> {
  const isDiscussion = event.type === ACTIVITY_DISCUSSION_NOTIFY_TYPE
  if (
    !isDiscussion &&
    event.type !== ACTIVITY_ISSUE_NOTIFY_TYPE &&
    event.type !== ACTIVITY_ISSUE_ACHIEVE_TYPE
  )
    throw Error('Unsupported activity outbox type')
  const row: unknown = JSON.parse(event.payload)
  const check = isDiscussion ? discussion : issue
  if (!check(row) || row.repositoryId !== event.aggregateId)
    throw Error(
      isDiscussion ? 'Invalid discussion activity payload' : 'Invalid issue activity payload',
    )
  const activity = { ...row, repositoryId: repositoryId(row.repositoryId) }
  await firebaseTransaction(async (db, tx) => {
    if (event.type === ACTIVITY_ISSUE_ACHIEVE_TYPE) {
      if (!('issueNumber' in activity)) throw Error('Invalid issue activity payload')
      await handleIssueActivityForAchievements(achievementStore(db, tx), activity, now)
      return
    }
    const { accounts, repositories, access, enterpriseScope, eligible } = repositoryContext([
      db,
      tx,
    ])
    await handleActivity(
      notificationRepository(db, tx),
      {
        canReadRepository: repositoryAssigneeEligibility(
          repositories,
          access,
          enterpriseScope,
          eligible,
        ),
        lookupChannel: channelBindingQuery(accounts),
        outbox: createOutboxWriter(db, tx),
      },
      activity,
      now,
    )
  })
}
