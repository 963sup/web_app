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
  repositoryAssigneeEligibility,
  workflowApproval,
} from '../../modules/collaboration/application/collaboration-repository.queries'
import { enqueueOutboxEvent } from '../../platform/execution/outbox.server'
import type { OutboxEvent, OutboxWriter } from '../../platform/execution/outbox.contract'
import { ACTIONS_BOT_ID } from '../../modules/automation/domain/automation-workflow.aggregates'
import {
  deliverClosure,
  executeClosure,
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
    const { id, revision, generation, grantId } = target ?? {}
    const [operation, reason] = event.split(':')
    recordAudit(
      sink,
      { requestId: run ?? crypto.randomUUID(), principal: { userId: actor } },
      {
        id: crypto.randomUUID(),
        channel: 'web',
        scope: { kind: 'repository', id: repo },
        action: 'actions.' + operation,
        outcome:
          operation === 'rejected' || operation === 'failed' || operation === 'uncertain'
            ? 'denied'
            : 'allowed',
        target: id ? { kind: 'workflow', id, revision } : { kind: 'repository', id: repo },
        summary: {
          ...(generation ? { generation } : {}),
          ...(grantId ? { grantId } : {}),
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

export function reconcileManual(
  apply: (store: ReturnType<typeof workflowStore>) => Promise<{ runId: string }>,
) {
  return firebaseTransaction((db, tx) => apply(actionsStore(db, tx)))
}

export async function enqueueClosure(
  store: ReturnType<typeof workflowStore>,
  outbox: OutboxWriter,
  event: Closure,
  authorized: Parameters<typeof matchClosure>[2],
) {
  const matches = await matchClosure(store, event, authorized)
  const messages = matches.length ? matches : [event]
  for (const payload of messages) {
    enqueueOutboxEvent(
      outbox,
      {
        id: 'closure-' + event.event + '-' + ('workflow' in payload ? payload.workflow : 'none'),
        type: 'actions.milestone.closed',
        aggregateId: event.repository,
        payload: { ...payload },
      },
      event.at,
    )
  }
}

export async function processClosure(message: OutboxEvent) {
  try {
    const dispatch = JSON.parse(message.payload) as Dispatch
    if (dispatch.repository !== message.aggregateId || message.type !== 'actions.milestone.closed')
      throw Error('Invalid closure')
    if (!dispatch.workflow) return
    await executeClosure((phase) => {
      const now = Date.now()
      return firebaseTransaction(async (db, tx) => {
        const actions = actionsStore(db, tx)
        const events: Array<IssueActivityEvent> = []
        const more = await deliverClosure(actions, dispatch, phase, now, async (by, scope) => {
          const accounts = accountStore(db, tx)
          const access = accessQuery(registry(db, tx))
          const repositories = catalog(db, tx)
          const enterprise = scopeQuery(groups(db, tx), access)
          const eligible = (id: string) => isEligibleAccount(accounts, id)
          const delegated = await workflowApproval(
            repositories,
            access,
            enterprise,
            eligible,
            dispatch,
          )(by, scope)
          if (!delegated) return null
          return milestoneTracking(
            issueStore(db, tx),
            sequences(db, tx),
            delegated,
            ACTIONS_BOT_ID,
            dispatch,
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
        })
        enqueueCommittedActivity(createOutboxWriter(db, tx), events, [], now)
        return more
      })
    })
  } catch {
    throw Error('actions_delivery_failed')
  }
}
