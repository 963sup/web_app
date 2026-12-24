import { Link } from '@tanstack/react-router'
import { useState } from 'react'

export type TeamView = {
  isOwner: boolean
  canManage: boolean
  roster: Array<{ team: string; userId: string; label: string; role: 'member' | 'maintainer' }>
}

export type OwnerTeamItem = {
  team: string
  parent: string
  role: string | null
  owner: boolean
}

function formValue(form: HTMLFormElement, name: string) {
  const value = new FormData(form).get(name)
  return typeof value === 'string' ? value.trim() : ''
}

export function OrganizationTeamDetail({
  org,
  team,
  data,
  onMutate,
}: {
  org: string
  team: string
  data: TeamView | null
  onMutate: (action: string, target: string) => Promise<void>
}) {
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')

  async function act(action: string, target: string) {
    setBusy(true)
    setNote('')
    try {
      await onMutate(action, target)
    } catch {
      setNote('操作失敗，請確認目標帳號已加入組織且您具管理權限。')
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <h1 className="text-2xl font-bold">
        {org} / {team}
      </h1>
      {note && <p className="text-sm text-amber-300">{note}</p>}
      {data?.canManage && (
        <form
          className="flex gap-2 rounded-xl border border-slate-800 bg-slate-900 p-4"
          onSubmit={(e) => {
            e.preventDefault()
            const form = e.currentTarget
            void act('add', formValue(form, 'target'))
            form.reset()
          }}
        >
          <input
            name="target"
            required
            placeholder="加入成員（@handle 或 UUID）"
            className="min-w-0 flex-1 rounded border border-slate-700 bg-slate-950 px-3 py-1.5 text-sm"
          />
          <button
            disabled={busy}
            className="rounded bg-white px-3 py-1.5 text-sm font-medium text-slate-950"
          >
            加入團隊
          </button>
        </form>
      )}
      <div className="grid gap-2">
        {(data?.roster ?? []).map((m) => (
          <div
            key={m.userId}
            className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-900 px-4 py-2.5 text-sm"
          >
            <span>
              {m.label} · <span className="text-slate-400">{m.role}</span>
            </span>
            {(data?.isOwner || (data?.canManage && m.role === 'member')) && (
              <div className="flex gap-2 text-xs">
                {data.isOwner && (
                  <button
                    disabled={busy}
                    onClick={() =>
                      void act(m.role === 'maintainer' ? 'demote' : 'promote', m.userId)
                    }
                    className="rounded border border-slate-700 px-2 py-1 hover:bg-slate-800"
                  >
                    {m.role === 'maintainer' ? '降為成員' : '升為維護者'}
                  </button>
                )}
                <button
                  disabled={busy}
                  onClick={() => void act('drop', m.userId)}
                  className="rounded border border-slate-700 px-2 py-1 text-rose-300 hover:bg-slate-800"
                >
                  移出
                </button>
              </div>
            )}
          </div>
        ))}
        {data && !data.roster.length && <p className="text-sm text-slate-500">尚無直接成員。</p>}
      </div>
    </>
  )
}

export function OrganizationOwnerTeamsSection({
  org,
  teams,
  canAdmin,
  busy,
  onCreate,
}: {
  org: string
  teams: ReadonlyArray<OwnerTeamItem>
  canAdmin: boolean
  busy: boolean
  onCreate: (payload: { team: string; parent: string }) => void
}) {
  return (
    <section className="grid gap-3 rounded-xl border border-slate-800 bg-slate-900 p-4">
      <h2 className="font-semibold">團隊 Teams</h2>
      <div className="flex flex-wrap gap-2">
        {teams.map((t) => (
          <Link
            key={t.team}
            to="/orgs/$org/teams/$team"
            params={{ org, team: t.team }}
            className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-sm text-sky-300 hover:border-slate-500"
          >
            {t.parent ? `${t.parent} → ${t.team}` : t.team}
            {t.role ? ` · ${t.role}` : ''}
          </Link>
        ))}
        {!teams.length && <p className="text-sm text-slate-500">尚無團隊。</p>}
      </div>
      {canAdmin && (
        <form
          className="flex flex-wrap gap-2 pt-2"
          onSubmit={(e) => {
            e.preventDefault()
            const form = e.currentTarget
            onCreate({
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
  )
}
