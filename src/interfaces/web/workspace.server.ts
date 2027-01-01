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
  switch (input.op) {
    case 'actions':
    case 'issue':
    case 'milestone':
    case 'issueRelation':
    case 'discussion':
      return dispatchTracking(key, input)
    default: {
      const now = Date.now()
      return firebaseTransaction(async (db, tx) => {
        const transaction: WorkspaceTransaction = [db, tx]
        const session = await workspaceContext(key, now, transaction)
        return validateWorkspaceResult(input, await dispatch(transaction, session, input))
      })
    }
  }
}
function dispatch(
  transaction: WorkspaceTransaction,
  session: WorkspaceContext,
  input: Exclude<
    WorkspaceRequest,
    { op: 'actions' | 'issue' | 'milestone' | 'issueRelation' | 'discussion' }
  >,
) {
  switch (input.op) {
    case 'approvalQueue':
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
    case 'positions':
    case 'documents':
    case 'notification':
    case 'subscription':
      return dispatchResources(transaction, session, input)
    default:
      input satisfies never
      throw Error('Unknown workspace operation')
  }
}
