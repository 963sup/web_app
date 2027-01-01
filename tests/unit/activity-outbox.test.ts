import { expect, test } from 'vitest'
import {
  enqueueCommittedActivity,
  processActivityOutboxEvent,
  transactionActivity,
} from '../../src/interfaces/web/activity.server'
import type { DiscussionActivityEvent } from '../../src/modules/discussions/domain/discussions-discussion-activity.events'
import type { IssueActivityEvent } from '../../src/modules/issues/domain/issues-issue-activity.events'
import type { OutboxEvent } from '../../src/platform/execution/outbox.contract'
import type { RepositoryId } from '../../src/shared/kernel/repository-id'

const repoId = 'repo-1' as RepositoryId
const issueEvent: IssueActivityEvent = {
  eventId: '11111111-1111-4111-8111-111111111111',
  type: 'issues.created',
  repositoryId: repoId,
  ownerKind: 'organization',
  ownerId: 'acme',
  ownerHandle: 'acme',
  repoName: 'web',
  issueNumber: 42,
  title: 'Fix outbox loss',
  actor: '22222222-2222-4222-8222-222222222222',
  assignees: [],
  mentionedAccountIds: [],
  participantIds: [],
  summary: 'opened',
  occurredAt: 1000,
}

const discussionEvent: DiscussionActivityEvent = {
  eventId: '33333333-3333-4333-8333-333333333333',
  type: 'discussions.created',
  repositoryId: repoId,
  ownerKind: 'organization',
  ownerId: 'acme',
  ownerHandle: 'acme',
  repoName: 'web',
  discussionNumber: 7,
  title: 'Architecture note',
  actor: '22222222-2222-4222-8222-222222222222',
  mentionedAccountIds: [],
  participantIds: [],
  summary: 'started',
  occurredAt: 2000,
}

test('enqueueCommittedActivity writes isolated notify and achieve outbox records atomically', () => {
  const enqueued: Array<OutboxEvent> = []
  const count = enqueueCommittedActivity(
    { enqueue: (event) => enqueued.push(event) },
    [issueEvent],
    [discussionEvent],
    5000,
  )
  expect(count).toBe(3)
  expect(enqueued.map((e) => e.id)).toEqual([
    'act-issue-notify-' + issueEvent.eventId,
    'act-issue-achieve-' + issueEvent.eventId,
    'act-discussion-notify-' + discussionEvent.eventId,
  ])
  expect(enqueued.map((e) => e.type)).toEqual([
    'activity.issue.notify',
    'activity.issue.achieve',
    'activity.discussion.notify',
  ])
  expect(enqueued.every((e) => e.status === 'pending' && e.aggregateId === 'repo-1')).toBe(true)
})

test('processActivityOutboxEvent fails loudly on unsupported type or corrupt payload', async () => {
  const base: OutboxEvent = {
    id: 'evt-1',
    type: 'activity.unknown.event',
    aggregateId: 'repo-1',
    payload: '{}',
    status: 'pending',
    attempts: 0,
    createdAtMs: 1000,
    availableAtMs: 1000,
    deliveredAtMs: null,
    lastError: null,
  }
  await expect(processActivityOutboxEvent(base, 1000)).rejects.toThrow(
    'Unsupported activity outbox type',
  )
  await expect(
    processActivityOutboxEvent({ ...base, type: 'activity.issue.notify', payload: '{}' }, 1000),
  ).rejects.toThrow('Invalid issue activity payload')
  await expect(
    processActivityOutboxEvent(
      {
        ...base,
        type: 'activity.issue.notify',
        aggregateId: crypto.randomUUID(),
        payload: JSON.stringify(issueEvent),
      },
      1000,
    ),
  ).rejects.toThrow('Invalid issue activity payload')
  await expect(
    processActivityOutboxEvent(
      {
        ...base,
        type: 'activity.discussion.notify',
        payload: JSON.stringify({ ...discussionEvent, issueNumber: 1 }),
      },
      1000,
    ),
  ).rejects.toThrow('Invalid discussion activity payload')
})

test('aborted channel attempt never leaks into a retry', () => {
  const staged: Array<OutboxEvent> = []
  const sink = { enqueue: (event: OutboxEvent) => staged.push(event) }
  transactionActivity(sink, 1).emitIssue(issueEvent)
  expect(staged).toHaveLength(0)
  const retry = transactionActivity(sink, 2)
  retry.emitDiscussion(discussionEvent)
  expect(retry.commitActivity()).toBe(1)
  expect(staged.map((e) => e.type)).toEqual(['activity.discussion.notify'])
})
