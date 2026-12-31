import { createFileRoute } from '@tanstack/react-router'
import { IssueCatalog } from '../../modules/issues/presentation/issues-catalog.components'
import { callWorkspace } from '../web/workspace-api'
import { LoadError } from '../shadcn/load-error'
import { useInvalidateWorkspace, useWorkspace } from './-workspace'

export const Route = createFileRoute('/$owner/$repo/milestones')({ component: CatalogPage })
function CatalogPage() {
  const { owner, repo } = Route.useParams()
  const scope = { op: 'milestone', owner, repo } as const
  const invalidate = useInvalidateWorkspace()
  const { data, loading, error, reload } = useWorkspace('milestones:' + owner + ':' + repo, () =>
    callWorkspace({ ...scope, action: 'list' }),
  )
  if (loading) return <p className="text-sm text-muted-foreground">載入中…</p>
  if (error || !data)
    return <LoadError message={error || '無法載入里程碑。'} actionLabel="重試" onAction={reload} />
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
