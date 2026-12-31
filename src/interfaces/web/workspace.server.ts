import { drainOutboxAfterCommit } from './notifications.server'
import { executeManual } from '../../modules/automation/application/automation-workflow.services'
import type {
  ManualExecution,
  WorkflowPhase,
} from '../../modules/automation/application/automation-workflow.services'
import { actionsStore } from './actions.server'
import { parseWorkspace, validateWorkspaceResult } from './workspace-contract'
import type { WorkspaceRequest } from './workspace-contract'
import { digest } from '../../platform/session/session.server'
import { firebaseTransaction } from '../../infrastructure/firebase/runtime.server'
import { workspaceContext } from './workspace-context.server'
import type { WorkspaceContext, WorkspaceTransaction } from './workspace-context.server'
import { dispatchOverview } from './workspace-overview.server'
import { dispatchTracking } from './workspace-tracking.server'
import { dispatchDirectory } from './workspace-directory.server'
import { dispatchResources } from './workspace-resources.server'

export async function workspace(token: string, payload: unknown) {
  const input = parseWorkspace(payload)
  const key = await digest(token)
  if (input.op !== 'actions' || input.action !== 'run')
    return executeWorkspace(key, input, 'accept', {})
  return validateWorkspaceResult(
    input,
    await executeManual(
      input,
      (phase, context) => executeWorkspace(key, input, phase, context),
      (apply) => firebaseTransaction((db, tx) => apply(actionsStore(db, tx))),
    ),
  )
}

async function executeWorkspace(
  key: string,
  input: WorkspaceRequest,
  phase: WorkflowPhase,
  context: ManualExecution,
) {
  const now = Date.now()

  const { result, enqueuedCount } = await firebaseTransaction(async (db, tx) => {
    const transaction: WorkspaceTransaction = [db, tx]
    const session = await workspaceContext(key, now, transaction)
    // Each transaction attempt owns its event count. Only the committed attempt is drained.
    let count = 0
    const value = await dispatch(transaction, session, input, phase, context, (n) => {
      count += n
    })
    const intermediate =
      input.op === 'actions' &&
      input.action === 'run' &&
      phase !== 'finish' &&
      typeof value === 'object' &&
      value !== null &&
      'pending' in value &&
      value.pending === true
    if (!intermediate) validateWorkspaceResult(input, value)
    return { result: value, enqueuedCount: count }
  })

  if (enqueuedCount > 0)
    await drainOutboxAfterCommit(
      now,
      25,
      input.op === 'milestone' && input.action === 'state' && input.state === 'closed',
    )
  return result
}
function dispatch(
  transaction: WorkspaceTransaction,
  session: WorkspaceContext,
  input: WorkspaceRequest,
  phase: WorkflowPhase,
  context: ManualExecution,
  enqueue: (n: number) => void,
) {
  switch (input.op) {
    case 'actions':
    case 'issue':
    case 'milestone':
    case 'issueRelation':
    case 'discussion':
      return dispatchTracking(transaction, session, input, phase, context, enqueue)
    case 'home':
    case 'owner':
    case 'activityFeed':
      return dispatchOverview(transaction, session, input)
    case 'updatePublicProfile':
    case 'pins':
    case 'claimHandle':
    case 'directorySearch':
    case 'followOrganization':
    case 'social':
    case 'achievements':
    case 'audit':
    case 'team':
    case 'enterprise':
      return dispatchDirectory(transaction, session, input)
    case 'myWork':
    case 'star':
    case 'weeklyTrending':
    case 'recommendedRepos':
    case 'stars':
    case 'repo':
    case 'repoProjects':
    case 'project':
    case 'projectField':
    case 'notification':
    case 'subscription':
      return dispatchResources(transaction, session, input)
    default:
      input satisfies never
      throw Error('Unknown workspace operation')
  }
}
