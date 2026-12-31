import { outboxWriter as createOutboxWriter } from '../../infrastructure/firebase/outbox.server'
import { scopeQuery } from '../../modules/enterprise/application/enterprise-scope.queries'
import { isEligibleAccount } from '../../modules/identity/application/identity-account.services'
import type { IssueActivityEvent } from '../../modules/issues/domain/issues-issue-activity.events'
import { accessQuery } from '../../modules/organization/application/organization-access.queries'
import { firebaseTransaction } from '../../infrastructure/firebase/runtime.server'
import { groups } from '../../modules/enterprise/adapters/enterprise-enterprise.outbound'
import { catalog } from '../../modules/collaboration/adapters/collaboration-catalog.outbound'
import { registry } from '../../modules/organization/adapters/organization-organization.outbound'
import { accounts as accountStore } from '../../modules/identity/adapters/identity-account.outbound'
import {
  anyRepositoryAccess,
  repositoryAssigneeEligibility,
} from '../../modules/collaboration/application/collaboration-repository.queries'
import { enqueueOutboxEvent } from '../../platform/execution/outbox.server'
import type { OutboxEvent, OutboxWriter } from '../../platform/execution/outbox.contract'
import {
  deliverClosure,
  matchClosure,
} from '../../modules/automation/application/automation-workflow.services'
import type {
  Closure,
  Dispatch,
} from '../../modules/automation/application/automation-workflow.services'
import { workflowStore } from '../../modules/automation/adapters/automation-workflow.outbound'
import { issueStore } from '../../modules/issues/adapters/issues-issue.outbound'
import { milestoneTracking } from '../../modules/issues/application/issues-milestone-tracking.services'
import { sequences } from '../../infrastructure/firebase/sequence.server'
import { auditSink } from '../../infrastructure/firebase/audit.server'
import { recordAudit } from '../../platform/audit/record.server'
import { enqueueCommittedActivity } from './activity.server'

export function actionsStore(
  db: Parameters<typeof auditSink>[0],
  tx: Parameters<typeof auditSink>[1],
) {
  const sink = auditSink(db, tx)
  return workflowStore(db, tx, (repo, actor, event, at, target, run, issue, eventId) => {
    const { id, revision, generation, grant } = target ?? {}
    const [operation, reason] = event.split(':')
    recordAudit(
      sink,
      { requestId: run ?? crypto.randomUUID(), principal: { userId: actor } },
      {
        id: crypto.randomUUID(),
        channel: 'web',
        scope: { kind: 'repository', id: repo },
        action: 'actions.' + operation,
        outcome: operation === 'rejected' || operation === 'failed' ? 'denied' : 'allowed',
        target: id ? { kind: 'workflow', id, revision } : { kind: 'repository', id: repo },
        summary: {
          ...(generation ? { generation } : {}),
          ...(grant ? { grant } : {}),
          ...(eventId ? { eventId, executor: 'Actions Bot' } : {}),
          run: run ?? null,
          issue: issue ?? null,
          reason: reason || null,
        },
      },
      at,
    )
  })
}

export async function enqueueClosure(
  store: ReturnType<typeof workflowStore>,
  outbox: OutboxWriter,
  event: Closure,
  authorized: Parameters<typeof matchClosure>[2],
) {
  const matches = await matchClosure(store, event, authorized)
  const messages = matches.length ? matches : [event]
  for (const payload of messages)
    enqueueOutboxEvent(
      outbox,
      {
        id: crypto.randomUUID(),
        type: 'actions.milestone.closed',
        aggregateId: event.repository,
        payload: { ...payload },
      },
      event.at,
    )
  return messages.length
}

export async function processClosure(message: OutboxEvent) {
  try {
    const e = JSON.parse(message.payload) as Dispatch
    if (e.repository !== message.aggregateId || message.type !== 'actions.milestone.closed')
      throw Error('Invalid closure')
    if (!e.workflow) return
    for (const phase of ['accept', 'start', 'finish'] as const) {
      const pending = await firebaseTransaction(async (db, tx) => {
        const now = Date.now(),
          actions = actionsStore(db, tx),
          events: Array<IssueActivityEvent> = []
        const more = await deliverClosure(actions, e, phase, now, async (by, scope) => {
          const accounts = accountStore(db, tx),
            access = accessQuery(registry(db, tx)),
            repositories = catalog(db, tx),
            enterprise = scopeQuery(groups(db, tx), access)
          const eligible = (id: string) => isEligibleAccount(accounts, id)
          if (!(await eligible(by))) return null
          const check = anyRepositoryAccess(repositories, access, by, enterprise)
          try {
            const repo = await check(e.kind, e.ownerId, e.name)
            if (
              repo.repositoryId !== e.repository ||
              repo.approvalScope !== scope ||
              !repo.canApproveActions
            )
              return null
            // The job has no session. Only the tracking service receives this transaction-bound capability.
            return milestoneTracking(
              issueStore(db, tx),
              sequences(db, tx),
              (kind, owner, name) => {
                if (kind !== e.kind || owner !== e.ownerId || name !== e.name) throw Error('Denied')
                return Promise.resolve({
                  ...repo,
                  abilities: {
                    admin: false,
                    maintain: false,
                    write: false,
                    moderate: false,
                    editIssue: false,
                    createIssue: true,
                    triage: true,
                  },
                })
              },
              '00000000-0000-4000-8000-000000000001',
              e,
              now,
              {
                assigneeEligible: repositoryAssigneeEligibility(
                  repositories,
                  access,
                  enterprise,
                  eligible,
                ),
                emitActivity: (event) => events.push(event),
              },
              () => {},
            )
          } catch (error) {
            if (error instanceof Error && ['Denied', 'Not found'].includes(error.message))
              return null
            throw error
          }
        })
        enqueueCommittedActivity(createOutboxWriter(db, tx), events, [], now)
        return more
      })
      if (!pending) return
    }
  } catch {
    throw Error('actions_delivery_failed')
  }
}
