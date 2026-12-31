import { createFileRoute } from '@tanstack/react-router'
import { IssueCatalog } from '../../modules/issues/presentation/issues-catalog.components'
import { callWorkspace } from '../web/workspace-api'
import { useInvalidateWorkspace, useWorkspace } from './-workspace'

export const Route = createFileRoute('/$owner/$repo/milestones')({ component: CatalogPage })
function CatalogPage() {
  const { owner, repo } = Route.useParams()
  const scope = { op: 'milestone', owner, repo } as const
  const invalidate = useInvalidateWorkspace()
  const { data, error } = useWorkspace('milestones:' + owner + ':' + repo, () =>
    callWorkspace({ ...scope, action: 'list' }),
  )
  if (error || !data) return <p role="status">{error || '載入中…'}</p>
  return (
    <IssueCatalog
      key={owner + '/' + repo}
      owner={owner}
      repo={repo}
      data={data}
      save={async (payload) => {
        await callWorkspace({ owner, repo, ...payload })
        invalidate()
      }}
    />
  )
}
