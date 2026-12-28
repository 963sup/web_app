import { Button } from '@/interfaces/shadcn/button'
import { NativeSelect, NativeSelectOption } from '@/interfaces/shadcn/native-select'
import { Input } from '@/interfaces/shadcn/input'
import { Link } from '@tanstack/react-router'
import { useState } from 'react'

export type TeamView = {
  isOwner: boolean
  canManage: boolean
  candidates: Array<{ userId: string; label: string }>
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
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-bold">
          {org} / {team}
        </h1>
        {data?.isOwner && !data.roster.length && (
          <Button
            type="button"
            variant="destructive"
            size="sm"
            disabled={busy}
            onClick={() => void act('delete', '')}
          >
            刪除空團隊
          </Button>
        )}
      </div>
      {note && <p className="text-sm text-amber-300">{note}</p>}
      {data?.canManage && (
        <form
          className="flex gap-2 rounded-xl border border-border bg-card p-4"
          onSubmit={(e) => {
            e.preventDefault()
            const form = e.currentTarget
            void act('add', formValue(form, 'target'))
            form.reset()
          }}
        >
          <NativeSelect
            name="target"
            aria-label="選擇成員"
            required
            defaultValue=""
            className="min-w-0 flex-1"
          >
            <NativeSelectOption value="">選擇成員</NativeSelectOption>
            {data.candidates.map((member) => (
              <NativeSelectOption key={member.userId} value={member.userId}>
                {member.label}
              </NativeSelectOption>
            ))}
          </NativeSelect>
          <Button
            type="submit"
            disabled={busy || !data.candidates.length}
            className="rounded bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground"
          >
            加入團隊
          </Button>
        </form>
      )}
      <div className="grid gap-2">
        {(data?.roster ?? []).map((m) => (
          <div
            key={m.userId}
            className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-card px-4 py-2.5 text-sm"
          >
            <span>
              {m.label} · <span className="text-muted-foreground">{m.role}</span>
            </span>
            {(data?.isOwner || (data?.canManage && m.role === 'member')) && (
              <div className="flex gap-2 text-xs">
                {data.isOwner && (
                  <Button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      void act(m.role === 'maintainer' ? 'demote' : 'promote', m.userId)
                    }
                    className="rounded border border-border px-2 py-1 hover:bg-muted"
                  >
                    {m.role === 'maintainer' ? '降為成員' : '升為維護者'}
                  </Button>
                )}
                <Button
                  type="button"
                  disabled={busy}
                  onClick={() => void act('drop', m.userId)}
                  className="rounded border border-border px-2 py-1 text-rose-300 hover:bg-muted"
                >
                  移出
                </Button>
              </div>
            )}
          </div>
        ))}
        {data && !data.roster.length && (
          <p className="text-sm text-muted-foreground">尚無直接成員。</p>
        )}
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
    <section className="grid gap-3 rounded-xl border border-border bg-card p-4">
      <h2 className="font-semibold">團隊 Teams</h2>
      <div className="flex flex-wrap gap-2">
        {teams.map((t) => (
          <Link
            key={t.team}
            to="/orgs/$org/teams/$team"
            params={{ org, team: t.team }}
            className="rounded-lg border border-border bg-background px-3 py-1.5 text-sm text-sky-300 hover:border-slate-500"
          >
            {t.parent ? `${t.parent} → ${t.team}` : t.team}
            {t.role ? ` · ${t.role}` : ''}
          </Link>
        ))}
        {!teams.length && <p className="text-sm text-muted-foreground">尚無團隊。</p>}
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
          <Input
            name="team"
            required
            placeholder="新團隊 slug（如 platform）"
            className="min-w-40 flex-1 rounded border border-border bg-background px-3 py-1.5 text-sm"
          />
          <NativeSelect name="parent" aria-label="上層團隊" className="min-w-36 flex-1">
            <NativeSelectOption value="">無（頂層）</NativeSelectOption>
            {teams.map((team) => (
              <NativeSelectOption key={team.team} value={team.team}>
                {team.team}
              </NativeSelectOption>
            ))}
          </NativeSelect>
          <Button
            type="submit"
            disabled={busy}
            className="rounded bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground"
          >
            建立團隊
          </Button>
        </form>
      )}
    </section>
  )
}
