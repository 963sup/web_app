import { Link, Outlet, createFileRoute } from '@tanstack/react-router'
import { Shell } from '../components/workspace-shell'

export const Route = createFileRoute('/$owner/$repo')({ component: RepoLayout })

function RepoLayout() {
  const { owner, repo } = Route.useParams()
  return (
    <Shell
      crumbs={[
        { label: owner, to: '/' + owner },
        { label: repo, to: '/' + owner + '/' + repo },
      ]}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
        <h1 className="text-xl font-bold">
          {owner}/{repo}
        </h1>
        <nav className="flex gap-2 text-sm">
          <Link
            to="/$owner/$repo"
            params={{ owner, repo }}
            activeOptions={{ exact: true }}
            activeProps={{ className: 'rounded bg-slate-800 px-3 py-1.5 font-medium text-white' }}
            inactiveProps={{ className: 'rounded px-3 py-1.5 text-slate-400 hover:text-white' }}
          >
            總覽
          </Link>
          <Link
            to="/$owner/$repo/issues"
            params={{ owner, repo }}
            activeProps={{ className: 'rounded bg-slate-800 px-3 py-1.5 font-medium text-white' }}
            inactiveProps={{ className: 'rounded px-3 py-1.5 text-slate-400 hover:text-white' }}
          >
            Issues
          </Link>
          <Link
            to="/$owner/$repo/discussions"
            params={{ owner, repo }}
            activeProps={{ className: 'rounded bg-slate-800 px-3 py-1.5 font-medium text-white' }}
            inactiveProps={{ className: 'rounded px-3 py-1.5 text-slate-400 hover:text-white' }}
          >
            Discussions
          </Link>
          <Link
            to="/$owner/$repo/projects"
            params={{ owner, repo }}
            activeProps={{ className: 'rounded bg-slate-800 px-3 py-1.5 font-medium text-white' }}
            inactiveProps={{ className: 'rounded px-3 py-1.5 text-slate-400 hover:text-white' }}
          >
            Projects
          </Link>
        </nav>
      </div>
      <Outlet />
    </Shell>
  )
}
