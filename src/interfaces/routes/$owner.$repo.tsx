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
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
        <h1 className="text-xl font-bold">
          {owner}/{repo}
        </h1>
        <nav className="flex gap-2 text-sm">
          <Link
            to="/$owner/$repo"
            params={{ owner, repo }}
            activeOptions={{ exact: true }}
            activeProps={{ className: 'rounded bg-muted px-3 py-1.5 font-medium text-foreground' }}
            inactiveProps={{
              className: 'rounded px-3 py-1.5 text-muted-foreground hover:text-foreground',
            }}
          >
            總覽
          </Link>
          <Link
            to="/$owner/$repo/issues"
            params={{ owner, repo }}
            activeProps={{ className: 'rounded bg-muted px-3 py-1.5 font-medium text-foreground' }}
            inactiveProps={{
              className: 'rounded px-3 py-1.5 text-muted-foreground hover:text-foreground',
            }}
          >
            Issues
          </Link>
          <Link
            to="/$owner/$repo/discussions"
            params={{ owner, repo }}
            activeProps={{ className: 'rounded bg-muted px-3 py-1.5 font-medium text-foreground' }}
            inactiveProps={{
              className: 'rounded px-3 py-1.5 text-muted-foreground hover:text-foreground',
            }}
          >
            Discussions
          </Link>
          <Link
            to="/$owner/$repo/projects"
            params={{ owner, repo }}
            activeProps={{ className: 'rounded bg-muted px-3 py-1.5 font-medium text-foreground' }}
            inactiveProps={{
              className: 'rounded px-3 py-1.5 text-muted-foreground hover:text-foreground',
            }}
          >
            Projects
          </Link>
        </nav>
      </div>
      <Outlet />
    </PageLayout>
  )
}
