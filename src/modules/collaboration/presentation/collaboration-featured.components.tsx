import { permissionLabels } from './collaboration-repository-overview.components'
import type { OwnerRepoItem } from '../application/collaboration-workspace.dtos'
import { Link } from '@tanstack/react-router'
import { Card, CardDescription, CardHeader, CardTitle } from '@/interfaces/shadcn/card'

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
      <div className="-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0">
        {repos.slice(0, 6).map((repo) => (
          <Link
            key={repo.name}
            to="/$owner/$repo"
            params={{ owner: slug, repo: repo.name }}
            className="w-60 shrink-0 snap-start"
          >
            <Card
              size="sm"
              className="h-full border border-border/80 bg-card/70 transition-colors hover:bg-muted/50"
            >
              <CardHeader>
                <CardTitle className="truncate">{repo.name}</CardTitle>
                <CardDescription>
                  {permissionLabels[repo.permission] ?? repo.permission}
                </CardDescription>
              </CardHeader>
            </Card>
          </Link>
        ))}
      </div>
    </section>
  )
}
