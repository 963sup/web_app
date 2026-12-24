import { Link } from '@tanstack/react-router'
import type { ReactNode } from 'react'

export type HomeSummary = {
  userId: string
  handle: string | null
  unreadNotifications?: number
  organizations: Array<{ org: string; role: string }>
  personalRepos: Array<{ owner: string; name: string; permission: string }>
  sharedRepos: Array<{ owner: string; name: string; permission: string }>
  personalProjects: Array<{ number: number; title: string; closed: boolean }>
  enterprises: Array<string>
}

export function HomeSummaryBar({
  data,
  handleSlot,
}: {
  data: HomeSummary
  handleSlot?: ReactNode
}) {
  const selfSlug = data.handle ?? data.userId

  return (
    <div className="grid gap-3 rounded-xl border border-slate-700 bg-slate-800/60 p-4 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <strong>工作區網址</strong>
        <div className="flex items-center gap-2">
          <Link
            to="/notifications"
            className="rounded border border-slate-600 px-2.5 py-1 text-xs text-slate-200 hover:bg-slate-700"
          >
            通知{(data.unreadNotifications ?? 0) > 0 ? ` (${data.unreadNotifications})` : ''}
          </Link>
          <Link
            to="/$owner"
            params={{ owner: selfSlug }}
            className="rounded bg-slate-700 px-2.5 py-1 text-xs text-white hover:bg-slate-600"
          >
            /{selfSlug}
          </Link>
        </div>
      </div>
      {handleSlot}
      <div className="flex flex-wrap gap-1.5 text-xs">
        {data.organizations.map((o) => (
          <Link
            key={o.org}
            to="/$owner"
            params={{ owner: o.org }}
            className="rounded border border-slate-600 px-2 py-1 hover:bg-slate-700"
          >
            /{o.org}
          </Link>
        ))}
        {data.personalRepos.map((r) => (
          <Link
            key={r.owner + '/' + r.name}
            to="/$owner/$repo"
            params={{ owner: r.owner, repo: r.name }}
            className="rounded border border-slate-600 px-2 py-1 hover:bg-slate-700"
          >
            {r.owner}/{r.name}
          </Link>
        ))}
        {data.sharedRepos.map((r) => (
          <Link
            key={'s:' + r.owner + '/' + r.name}
            to="/$owner/$repo"
            params={{ owner: r.owner, repo: r.name }}
            className="rounded border border-slate-600 px-2 py-1 hover:bg-slate-700"
          >
            {r.owner}/{r.name}
          </Link>
        ))}
        {data.personalProjects.map((p) => (
          <Link
            key={'p:' + p.number}
            to="/users/$owner/projects/$number"
            params={{ owner: selfSlug, number: String(p.number) }}
            className="rounded border border-slate-600 px-2 py-1 hover:bg-slate-700"
          >
            #{p.number} {p.title}
          </Link>
        ))}
        {data.enterprises.map((ent) => (
          <Link
            key={ent}
            to="/enterprises/$enterprise"
            params={{ enterprise: ent }}
            className="rounded border border-slate-600 px-2 py-1 hover:bg-slate-700"
          >
            /enterprises/{ent}
          </Link>
        ))}
      </div>
    </div>
  )
}
