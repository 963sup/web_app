import { Link, createFileRoute } from '@tanstack/react-router'
import { callWorkspace } from '../features/workspace/api'
import { useWorkspace } from '../features/workspace/hooks/use-workspace'
import { Shell } from '../features/workspace/shell'

type EnterpriseDetail = {
  name: string
  admin: boolean
  links: Array<{ org: string; active: boolean; id: string | null }>
  teams: Array<string>
}

export const Route = createFileRoute('/enterprises/$enterprise')({ component: EnterprisePage })

function EnterprisePage() {
  const { enterprise } = Route.useParams()
  const { data, loading, error } = useWorkspace<EnterpriseDetail>('enterprise:' + enterprise, () =>
    callWorkspace<EnterpriseDetail>({ op: 'enterprise', enterprise, action: 'details' }),
  )

  return (
    <Shell
      crumbs={[{ label: 'enterprises' }, { label: enterprise }]}
      loading={loading}
      error={error}
    >
      {data && (
        <>
          <h1 className="text-2xl font-bold">{data.name}</h1>
          <section className="grid gap-2 rounded-xl border border-slate-800 bg-slate-900 p-4">
            <h2 className="font-semibold">所屬組織</h2>
            <div className="flex flex-wrap gap-2">
              {data.links.map((l) => (
                <Link
                  key={l.org}
                  to="/$owner"
                  params={{ owner: l.org }}
                  className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-sm text-sky-300 hover:border-slate-500"
                >
                  /{l.org} · {l.active ? '已加入' : '待核准'}
                </Link>
              ))}
              {!data.links.length && <p className="text-sm text-slate-500">尚無關聯組織。</p>}
            </div>
          </section>
          <section className="grid gap-2 rounded-xl border border-slate-800 bg-slate-900 p-4">
            <h2 className="font-semibold">企業團隊</h2>
            <div className="flex flex-wrap gap-2">
              {data.teams.map((t) => (
                <span
                  key={t}
                  className="rounded-lg border border-slate-800 bg-slate-950 px-3 py-1.5 text-sm"
                >
                  {t}
                </span>
              ))}
              {!data.teams.length && <p className="text-sm text-slate-500">尚無企業團隊。</p>}
            </div>
          </section>
        </>
      )}
    </Shell>
  )
}
