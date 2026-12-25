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
      <header className="grid gap-3 border-b border-border pb-4">
        <h1 className="text-2xl font-semibold tracking-tight">
          {owner}/{repo}
        </h1>
        <nav
          aria-label="儲存庫導覽"
          className="flex items-center gap-1 overflow-x-auto rounded-lg bg-muted/60 p-1 text-sm"
        >
          <Link
            to="/$owner/$repo"
            params={{ owner, repo }}
            activeOptions={{ exact: true }}
            activeProps={{
              className:
                'shrink-0 whitespace-nowrap rounded-md bg-background px-3 py-1.5 font-medium text-foreground shadow-xs',
            }}
            inactiveProps={{
              className:
                'shrink-0 whitespace-nowrap rounded-md px-3 py-1.5 text-muted-foreground transition-colors hover:text-foreground',
            }}
          >
            總覽
          </Link>
          <Link
            to="/$owner/$repo/issues"
            params={{ owner, repo }}
            activeProps={{
              className:
                'shrink-0 whitespace-nowrap rounded-md bg-background px-3 py-1.5 font-medium text-foreground shadow-xs',
            }}
            inactiveProps={{
              className:
                'shrink-0 whitespace-nowrap rounded-md px-3 py-1.5 text-muted-foreground transition-colors hover:text-foreground',
            }}
          >
            議題
          </Link>
          <Link
            to="/$owner/$repo/discussions"
            params={{ owner, repo }}
            activeProps={{
              className:
                'shrink-0 whitespace-nowrap rounded-md bg-background px-3 py-1.5 font-medium text-foreground shadow-xs',
            }}
            inactiveProps={{
              className:
                'shrink-0 whitespace-nowrap rounded-md px-3 py-1.5 text-muted-foreground transition-colors hover:text-foreground',
            }}
          >
            討論
          </Link>
          <Link
            to="/$owner/$repo/projects"
            params={{ owner, repo }}
            activeProps={{
              className:
                'shrink-0 whitespace-nowrap rounded-md bg-background px-3 py-1.5 font-medium text-foreground shadow-xs',
            }}
            inactiveProps={{
              className:
                'shrink-0 whitespace-nowrap rounded-md px-3 py-1.5 text-muted-foreground transition-colors hover:text-foreground',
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
