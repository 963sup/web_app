import { CollaborationRepoLinks } from './collaboration-repository-list.components'
import type { OwnerRepoItem } from '../application/collaboration-workspace.dtos'

export function FeaturedRepositories({
  slug,
  repos,
}: {
  slug: string
  repos: ReadonlyArray<OwnerRepoItem>
}) {
  if (!repos.length) return null
  return (
    <section aria-label="精選儲存庫" className="grid gap-2">
      <h2 className="text-sm font-semibold text-foreground">精選儲存庫</h2>
      <div className="grid rounded-xl border sm:grid-cols-2">
        <CollaborationRepoLinks
          compact
          repos={repos.slice(0, 6).map((r) => ({ ...r, owner: slug }))}
        />
      </div>
    </section>
  )
}
