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

function parseIssueEvent(payload: string): IssueActivityEvent {
  const parsed: unknown = JSON.parse(payload)
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Invalid issue activity payload')
  }
  const event = parsed as Partial<IssueActivityEvent>
  if (
    typeof event.eventId !== 'string' ||
    typeof event.repositoryId !== 'string' ||
    typeof event.type !== 'string'
  ) {
    throw new Error('Invalid issue activity payload')
  }
  return parsed as IssueActivityEvent
}

function parseDiscussionEvent(payload: string): DiscussionActivityEvent {
  const parsed: unknown = JSON.parse(payload)
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Invalid discussion activity payload')
  }
  const event = parsed as Partial<DiscussionActivityEvent>
  if (
    typeof event.eventId !== 'string' ||
    typeof event.repositoryId !== 'string' ||
    typeof event.type !== 'string'
  ) {
    throw new Error('Invalid discussion activity payload')
  }
  return parsed as DiscussionActivityEvent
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
