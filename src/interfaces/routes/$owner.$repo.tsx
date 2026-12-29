import { Outlet, createFileRoute, useMatchRoute } from '@tanstack/react-router'
import { PageLayout } from './-shell'

export const Route = createFileRoute('/$owner/$repo')({ component: RepoLayout })

function RepoLayout() {
  const { owner, repo } = Route.useParams()
  const matchRoute = useMatchRoute()
  const isHub = Boolean(matchRoute({ to: '/$owner/$repo', params: { owner, repo }, fuzzy: false }))

  if (isHub) {
    return (
      <main className="mx-auto grid w-full max-w-5xl min-w-0 gap-5 px-4 py-3 text-foreground sm:px-6 sm:py-5">
        <Outlet />
      </main>
    )
  }

  return (
    <PageLayout
      crumbs={[
        { label: owner, to: '/' + owner },
        { label: repo, to: '/' + owner + '/' + repo },
      ]}
    >
      <Outlet />
    </PageLayout>
  )
}
