import { IssueCatalog } from '../../modules/issues/ui'
import { createFileRoute } from '@tanstack/react-router'
import { LoadError } from '../shadcn/load-error'
import { useCatalog } from './-catalog'

export const Route = createFileRoute('/$owner/$repo/labels')({ component: CatalogPage })
function CatalogPage() {
  const { owner, repo } = Route.useParams()
  const { data, loading, error, reload, save } = useCatalog(owner, repo, 'issue')
  if (loading) return <p className="text-sm text-muted-foreground">載入中…</p>
  if (error || !data)
    return <LoadError message={error || '無法載入標籤。'} actionLabel="重試" onAction={reload} />
  return <IssueCatalog key={owner + '/' + repo} {...{ owner, repo, data, save }} />
}
