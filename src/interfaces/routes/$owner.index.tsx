import { Link, createFileRoute } from '@tanstack/react-router'
import { useState } from 'react'
import { callWorkspace, formValue } from '../features/workspace/api'
import { useWorkspace } from '../features/workspace/hooks/use-workspace'
import { Shell } from '../features/workspace/shell'

type OwnerView =
  | {
      kind: 'user'
      handle: string
      isSelf: boolean
      repos: Array<{ name: string; permission: string }>
      projects: Array<{ number: number; title: string; description: string; closed: boolean }>
    }
  | {
      kind: 'organization'
      org: string
      name: string
      role: string
      canAdmin: boolean
      repos: Array<{ name: string; permission: string }>
      teams: Array<{ team: string; parent: string; role: string | null; owner: boolean }>
      projects: Array<{ number: number; title: string; description: string; closed: boolean }>
    }

export const Route = createFileRoute('/$owner/')({ component: OwnerPage })

function OwnerPage() {
  const { owner } = Route.useParams()
  const { data, loading, error, reload } = useWorkspace<OwnerView>('owner:' + owner, () =>
    callWorkspace<OwnerView>({ op: 'owner', owner }),
  )
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')

  async function run(op: Record<string, string | number | undefined>) {
    setBusy(true)
    setNote('')
    try {
      await callWorkspace(op)
      reload()
    } catch {
      setNote('操作失敗，請確認名稱格式與存取權限。')
    } finally {
      setBusy(false)
    }
  }

  const slug = data ? (data.kind === 'user' ? data.handle : data.org) : owner
  const canCreate = data ? (data.kind === 'user' ? data.isSelf : data.canAdmin) : false
  const canCreateProject = data ? (data.kind === 'user' ? data.isSelf : true) : false

  return (
    <Shell crumbs={[{ label: slug }]} loading={loading} error={error}>
      {data && (
        <>
          <header className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <h1 className="text-2xl font-bold">
                {data.kind === 'organization' ? data.name : '@' + data.handle}
              </h1>
              <p className="text-xs text-slate-400">
                {data.kind === 'organization' ? `組織 /${data.org} · ${data.role}` : '個人空間'}
              </p>
            </div>
          </header>
          {note && <p className="text-sm text-amber-300">{note}</p>}

          <section className="grid gap-3 rounded-xl border border-slate-800 bg-slate-900 p-4">
            <h2 className="font-semibold">儲存庫 Repositories</h2>
            <div className="grid gap-2">
              {data.repos.map((r) => (
                <Link
                  key={r.name}
                  to="/$owner/$repo"
                  params={{ owner: slug, repo: r.name }}
                  className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-sm hover:border-slate-600"
                >
                  <span className="font-medium text-sky-300">
                    {slug}/{r.name}
                  </span>
                  <span className="text-xs text-slate-400">{r.permission}</span>
                </Link>
              ))}
              {!data.repos.length && <p className="text-sm text-slate-500">尚無儲存庫。</p>}
            </div>
            {canCreate && (
              <form
                className="flex flex-wrap gap-2 pt-2"
                onSubmit={(e) => {
                  e.preventDefault()
                  const form = e.currentTarget
                  void run({
                    op: 'repoAction',
                    owner: slug,
                    action: 'create',
                    repo: formValue(form, 'repo'),
                  })
                  form.reset()
                }}
              >
                <input
                  name="repo"
                  required
                  placeholder="新儲存庫名稱（如 core-api）"
                  className="min-w-44 flex-1 rounded border border-slate-700 bg-slate-950 px-3 py-1.5 text-sm"
                />
                <button
                  disabled={busy}
                  className="rounded bg-white px-3 py-1.5 text-sm font-medium text-slate-950"
                >
                  建立儲存庫
                </button>
              </form>
            )}
          </section>

          <section className="grid gap-3 rounded-xl border border-slate-800 bg-slate-900 p-4">
            <h2 className="font-semibold">專案看板 Projects</h2>
            <div className="grid gap-2">
              {data.projects.map((p) =>
                data.kind === 'organization' ? (
                  <Link
                    key={p.number}
                    to="/orgs/$org/projects/$number"
                    params={{ org: data.org, number: String(p.number) }}
                    className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-sm hover:border-slate-600"
                  >
                    <span className="font-medium text-sky-300">
                      #{p.number} {p.title} {p.closed ? '（已關閉）' : ''}
                    </span>
                    {p.description && (
                      <span className="text-xs text-slate-400">{p.description}</span>
                    )}
                  </Link>
                ) : (
                  <Link
                    key={p.number}
                    to="/users/$owner/projects/$number"
                    params={{ owner: slug, number: String(p.number) }}
                    className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-sm hover:border-slate-600"
                  >
                    <span className="font-medium text-sky-300">
                      #{p.number} {p.title} {p.closed ? '（已關閉）' : ''}
                    </span>
                    {p.description && (
                      <span className="text-xs text-slate-400">{p.description}</span>
                    )}
                  </Link>
                ),
              )}
              {!data.projects.length && <p className="text-sm text-slate-500">尚無專案。</p>}
            </div>
            {canCreateProject && (
              <form
                className="flex flex-wrap gap-2 pt-2"
                onSubmit={(e) => {
                  e.preventDefault()
                  const form = e.currentTarget
                  void run({
                    op: 'project',
                    owner: slug,
                    action: 'create',
                    title: formValue(form, 'title'),
                    description: formValue(form, 'description'),
                  })
                  form.reset()
                }}
              >
                <input
                  name="title"
                  required
                  placeholder="新專案名稱（自動編號 #1, #2…）"
                  className="min-w-44 flex-1 rounded border border-slate-700 bg-slate-950 px-3 py-1.5 text-sm"
                />
                <input
                  name="description"
                  placeholder="說明（選填）"
                  className="min-w-44 flex-1 rounded border border-slate-700 bg-slate-950 px-3 py-1.5 text-sm"
                />
                <button
                  disabled={busy}
                  className="rounded bg-white px-3 py-1.5 text-sm font-medium text-slate-950"
                >
                  建立專案
                </button>
              </form>
            )}
          </section>

          {data.kind === 'organization' && (
            <section className="grid gap-3 rounded-xl border border-slate-800 bg-slate-900 p-4">
              <h2 className="font-semibold">團隊 Teams</h2>
              <div className="flex flex-wrap gap-2">
                {data.teams.map((t) => (
                  <Link
                    key={t.team}
                    to="/orgs/$org/teams/$team"
                    params={{ org: data.org, team: t.team }}
                    className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-sm text-sky-300 hover:border-slate-500"
                  >
                    {t.parent ? `${t.parent} → ${t.team}` : t.team}
                    {t.role ? ` · ${t.role}` : ''}
                  </Link>
                ))}
                {!data.teams.length && <p className="text-sm text-slate-500">尚無團隊。</p>}
              </div>
              {data.canAdmin && (
                <form
                  className="flex flex-wrap gap-2 pt-2"
                  onSubmit={(e) => {
                    e.preventDefault()
                    const form = e.currentTarget
                    void run({
                      op: 'team',
                      org: data.org,
                      action: 'create',
                      team: formValue(form, 'team'),
                      parent: formValue(form, 'parent'),
                    })
                    form.reset()
                  }}
                >
                  <input
                    name="team"
                    required
                    placeholder="新團隊 slug（如 platform）"
                    className="min-w-40 flex-1 rounded border border-slate-700 bg-slate-950 px-3 py-1.5 text-sm"
                  />
                  <input
                    name="parent"
                    placeholder="上層團隊（選填）"
                    className="min-w-36 flex-1 rounded border border-slate-700 bg-slate-950 px-3 py-1.5 text-sm"
                  />
                  <button
                    disabled={busy}
                    className="rounded bg-white px-3 py-1.5 text-sm font-medium text-slate-950"
                  >
                    建立團隊
                  </button>
                </form>
              )}
            </section>
          )}
        </>
      )}
    </Shell>
  )
}
