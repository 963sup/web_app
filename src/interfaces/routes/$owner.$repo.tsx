import { Link, Outlet, createFileRoute } from '@tanstack/react-router'
import { PageLayout } from './-shell'

export const Route = createFileRoute('/$owner/$repo')({ component: RepoLayout })

function RepoLayout() {
  const { owner, repo } = Route.useParams()
  return (
    <PageLayout
      crumbs={[
        { label: owner, to: '/' + owner },
        { label: repo, to: '/' + owner + '/' + repo },
      ]}
    >
      <header className="grid gap-2 border-b border-border">
        <h1 className="text-2xl font-semibold tracking-tight">
          {owner}/{repo}
        </h1>
        <nav
          aria-label="儲存庫導覽"
          className="-mx-4 flex items-center gap-1 overflow-x-auto px-4 text-sm sm:mx-0 sm:px-0"
        >
          <Link
            to="/$owner/$repo"
            params={{ owner, repo }}
            activeOptions={{ exact: true }}
            activeProps={{
              className:
                'shrink-0 whitespace-nowrap border-b-2 border-primary px-3 py-2.5 font-medium text-foreground',
            }}
            inactiveProps={{
              className:
                'shrink-0 whitespace-nowrap border-b-2 border-transparent px-3 py-2.5 text-muted-foreground transition-colors hover:text-foreground',
            }}
          >
            總覽
          </Link>
          <Link
            to="/$owner/$repo/issues"
            params={{ owner, repo }}
            activeProps={{
              className:
                'shrink-0 whitespace-nowrap border-b-2 border-primary px-3 py-2.5 font-medium text-foreground',
            }}
            inactiveProps={{
              className:
                'shrink-0 whitespace-nowrap border-b-2 border-transparent px-3 py-2.5 text-muted-foreground transition-colors hover:text-foreground',
            }}
          >
            議題
          </Link>
          <Link
            to="/$owner/$repo/discussions"
            params={{ owner, repo }}
            activeProps={{
              className:
                'shrink-0 whitespace-nowrap border-b-2 border-primary px-3 py-2.5 font-medium text-foreground',
            }}
            inactiveProps={{
              className:
                'shrink-0 whitespace-nowrap border-b-2 border-transparent px-3 py-2.5 text-muted-foreground transition-colors hover:text-foreground',
            }}
          >
            討論
          </Link>
          <Link
            to="/$owner/$repo/projects"
            params={{ owner, repo }}
            activeProps={{
              className:
                'shrink-0 whitespace-nowrap border-b-2 border-primary px-3 py-2.5 font-medium text-foreground',
            }}
            inactiveProps={{
              className:
                'shrink-0 whitespace-nowrap border-b-2 border-transparent px-3 py-2.5 text-muted-foreground transition-colors hover:text-foreground',
            }}
          >
            專案
          </Link>
        </nav>
      </header>
      <Outlet />
    </PageLayout>
  )
}
