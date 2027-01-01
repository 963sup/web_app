import { IssueCatalog } from '../../modules/issues/ui'
import { createFileRoute } from '@tanstack/react-router'
import { callWorkspace } from '../web/workspace-api'
import { WorkspaceStatus } from './-shell'
import { useInvalidateWorkspace, useWorkspace } from './-workspace'

export const Route = createFileRoute('/$owner/$repo/milestones')({ component: CatalogPage })
function CatalogPage() {
  const { owner, repo } = Route.useParams()
  const scope = { op: 'milestone', owner, repo } as const
  const invalidate = useInvalidateWorkspace()
  const { data, loading, error, reload } = useWorkspace('milestones:' + owner + ':' + repo, () =>
    callWorkspace({ ...scope, action: 'list' }),
  )
  if (!data) return <WorkspaceStatus {...{ loading, error, reload }} />
  return (
    <IssueCatalog
      key={owner + '/' + repo}
      {...{ owner, repo, data }}
      save={async (payload) => {
        await callWorkspace({ owner, repo, ...payload })
        invalidate()
      }}
    />
  )
}
