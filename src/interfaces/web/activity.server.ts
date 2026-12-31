import { fanoutAchievementActivity } from '../../modules/achievements/adapters/achievements-fanout.inbound'
import { achievementStore } from '../../modules/achievements/adapters/achievements-grant.outbound'
import { channelBindingQuery } from '../../modules/identity/application/identity-channel-binding.queries'
import { fanoutWorkspaceActivity } from '../../modules/notifications/adapters/notifications-fanout.inbound'
import { outboxWriter as createOutboxWriter } from '../../infrastructure/firebase/outbox.server'
import type { DiscussionActivityEvent } from '../../modules/discussions/domain/discussions-discussion-activity.events'
import { scopeQuery } from '../../modules/enterprise/application/enterprise-scope.queries'
import { isEligibleAccount } from '../../modules/identity/application/identity-account.services'
import type { IssueActivityEvent } from '../../modules/issues/domain/issues-issue-activity.events'
import { accessQuery } from '../../modules/organization/application/organization-access.queries'
import { firebaseTransaction } from '../../infrastructure/firebase/runtime.server'
import { notificationStore as notificationRepository } from '../../modules/notifications/adapters/notifications-notification.outbound'
import { groups } from '../../modules/enterprise/adapters/enterprise-enterprise.outbound'
import { catalog } from '../../modules/collaboration/adapters/collaboration-catalog.outbound'
import { registry } from '../../modules/organization/adapters/organization-organization.outbound'
import { accounts as accountStore } from '../../modules/identity/adapters/identity-account.outbound'
import { repositoryAssigneeEligibility } from '../../modules/collaboration/application/collaboration-repository.queries'
import { enqueueOutboxEvent } from '../../platform/execution/outbox.server'
import type { OutboxEvent, OutboxWriter } from '../../platform/execution/outbox.contract'

export const ACTIVITY_ISSUE_NOTIFY_TYPE = 'activity.issue.notify'
export const ACTIVITY_ISSUE_ACHIEVE_TYPE = 'activity.issue.achieve'
export const ACTIVITY_DISCUSSION_NOTIFY_TYPE = 'activity.discussion.notify'

async function withNotificationFanoutStores<T>(
  run: (
    repository: ReturnType<typeof accountStore>,
    organizations: ReturnType<typeof registry>,
    repositories: ReturnType<typeof catalog>,
    enterprises: ReturnType<typeof groups>,
    notifications: ReturnType<typeof notificationRepository>,
    outbox: ReturnType<typeof createOutboxWriter>,
  ) => Promise<T>,
) {
  return firebaseTransaction((db, tx) =>
    run(
      accountStore(db, tx),
      registry(db, tx),
      catalog(db, tx),
      groups(db, tx),
      notificationRepository(db, tx),
      createOutboxWriter(db, tx),
    ),
  )
}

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

const issueEventTypes = new Set<IssueActivityEvent['type']>([
  'issues.created',
  'issues.commented',
  'issues.state-changed',
  'issues.assigned',
  'issues.relation-changed',
])

const discussionEventTypes = new Set<DiscussionActivityEvent['type']>([
  'discussions.created',
  'discussions.commented',
  'discussions.answered',
])

function isStringArray(value: unknown): value is Array<string> {
  return Array.isArray(value) && value.every((item) => typeof item === 'string')
}

function isIssueState(value: unknown): value is 'open' | 'closed' {
  return value === 'open' || value === 'closed'
}

function isOwnerKind(value: unknown): value is 'personal' | 'organization' {
  return value === 'personal' || value === 'organization'
}

function parseJsonRecord(payload: string, label: string): Record<string, unknown> {
  const parsed: unknown = JSON.parse(payload)
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Invalid ' + label)
  }
  return Object.fromEntries(Object.entries(parsed))
}

function parseIssueEvent(payload: string): IssueActivityEvent {
  const row = parseJsonRecord(payload, 'issue activity payload')
  const type = row.type
  if (
    typeof row.eventId !== 'string' ||
    typeof type !== 'string' ||
    !issueEventTypes.has(type as IssueActivityEvent['type']) ||
    typeof row.repositoryId !== 'string' ||
    !isOwnerKind(row.ownerKind) ||
    typeof row.ownerId !== 'string' ||
    typeof row.ownerHandle !== 'string' ||
    typeof row.repoName !== 'string' ||
    typeof row.issueNumber !== 'number' ||
    typeof row.title !== 'string' ||
    typeof row.actor !== 'string' ||
    !isStringArray(row.assignees) ||
    !isStringArray(row.mentionedAccountIds) ||
    (row.threadAuthor !== undefined && typeof row.threadAuthor !== 'string') ||
    !isStringArray(row.participantIds) ||
    typeof row.summary !== 'string' ||
    typeof row.occurredAt !== 'number' ||
    (row.previousState !== undefined && !isIssueState(row.previousState)) ||
    (row.issueState !== undefined && !isIssueState(row.issueState)) ||
    (row.issueCreatedAt !== undefined && typeof row.issueCreatedAt !== 'number')
  ) {
    throw new Error('Invalid issue activity payload')
  }
  return {
    eventId: row.eventId,
    type: type as IssueActivityEvent['type'],
    repositoryId: row.repositoryId as IssueActivityEvent['repositoryId'],
    ownerKind: row.ownerKind,
    ownerId: row.ownerId,
    ownerHandle: row.ownerHandle,
    repoName: row.repoName,
    issueNumber: row.issueNumber,
    title: row.title,
    actor: row.actor,
    assignees: row.assignees,
    mentionedAccountIds: row.mentionedAccountIds,
    ...(row.threadAuthor !== undefined ? { threadAuthor: row.threadAuthor } : {}),
    participantIds: row.participantIds,
    summary: row.summary,
    occurredAt: row.occurredAt,
    ...(row.previousState !== undefined ? { previousState: row.previousState } : {}),
    ...(row.issueState !== undefined ? { issueState: row.issueState } : {}),
    ...(row.issueCreatedAt !== undefined ? { issueCreatedAt: row.issueCreatedAt } : {}),
  }
}

function parseDiscussionEvent(payload: string): DiscussionActivityEvent {
  const row = parseJsonRecord(payload, 'discussion activity payload')
  const type = row.type
  if (
    typeof row.eventId !== 'string' ||
    typeof type !== 'string' ||
    !discussionEventTypes.has(type as DiscussionActivityEvent['type']) ||
    typeof row.repositoryId !== 'string' ||
    !isOwnerKind(row.ownerKind) ||
    typeof row.ownerId !== 'string' ||
    typeof row.ownerHandle !== 'string' ||
    typeof row.repoName !== 'string' ||
    typeof row.discussionNumber !== 'number' ||
    typeof row.title !== 'string' ||
    typeof row.actor !== 'string' ||
    !isStringArray(row.mentionedAccountIds) ||
    (row.threadAuthor !== undefined && typeof row.threadAuthor !== 'string') ||
    !isStringArray(row.participantIds) ||
    typeof row.summary !== 'string' ||
    typeof row.occurredAt !== 'number'
  ) {
    throw new Error('Invalid discussion activity payload')
  }
  return {
    eventId: row.eventId,
    type: type as DiscussionActivityEvent['type'],
    repositoryId: row.repositoryId as DiscussionActivityEvent['repositoryId'],
    ownerKind: row.ownerKind,
    ownerId: row.ownerId,
    ownerHandle: row.ownerHandle,
    repoName: row.repoName,
    discussionNumber: row.discussionNumber,
    title: row.title,
    actor: row.actor,
    mentionedAccountIds: row.mentionedAccountIds,
    ...(row.threadAuthor !== undefined ? { threadAuthor: row.threadAuthor } : {}),
    participantIds: row.participantIds,
    summary: row.summary,
    occurredAt: row.occurredAt,
  }
}

async function runNotificationFanout(
  issueEvents: ReadonlyArray<IssueActivityEvent>,
  discussionEvents: ReadonlyArray<DiscussionActivityEvent>,
  now: number,
) {
  await withNotificationFanoutStores(
    async (accounts, organizations, repositories, enterprises, notifications, outbox) => {
      const eligible = (id: string) => isEligibleAccount(accounts, id)
      const access = accessQuery(organizations)
      const enterpriseScope = scopeQuery(enterprises, access)
      const canReadRepository = repositoryAssigneeEligibility(
        repositories,
        access,
        enterpriseScope,
        eligible,
      )
      const lookupChannel = channelBindingQuery(accounts)
      await fanoutWorkspaceActivity(
        { notifications, canReadRepository, lookupChannel, outbox },
        { issueEvents, discussionEvents, now },
      )
    },
  )
}

/**
 * Processes a single durable activity outbox record.
 * Throws on failure so the outbox dispatcher applies exponential backoff retries and dead-lettering.
 */
export async function processActivityOutboxEvent(event: OutboxEvent, now: number): Promise<void> {
  if (event.type === ACTIVITY_ISSUE_NOTIFY_TYPE) {
    const issueEvent = parseIssueEvent(event.payload)
    await runNotificationFanout([issueEvent], [], now)
    return
  }
  if (event.type === ACTIVITY_DISCUSSION_NOTIFY_TYPE) {
    const discussionEvent = parseDiscussionEvent(event.payload)
    await runNotificationFanout([], [discussionEvent], now)
    return
  }
  if (event.type === ACTIVITY_ISSUE_ACHIEVE_TYPE) {
    const issueEvent = parseIssueEvent(event.payload)
    await firebaseTransaction((db, tx) =>
      fanoutAchievementActivity(achievementStore(db, tx), [issueEvent], now),
    )
    return
  }
  throw new Error('Unsupported activity outbox type')
}
