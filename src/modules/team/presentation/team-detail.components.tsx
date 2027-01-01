import type { ReactNode } from 'react'
import { useMutation } from '@tanstack/react-query'
import type { OwnerTeamItem, TeamView } from '../application/team-api.dtos'
import { Button } from '@/interfaces/shadcn/button'
import { NativeSelect, NativeSelectOption } from '@/interfaces/shadcn/native-select'
import { Input, formValue } from '@/interfaces/shadcn/input'
import { Link } from '@tanstack/react-router'

export function OrganizationTeamDetail({
  renderJob,
  occupied,
  team,
  data,
  onMutate,
}: {
  team: string
  renderJob: (id: string, label: string) => ReactNode
  occupied: (id: string) => boolean
  data: TeamView | null
  onMutate: (action: string, target: string) => Promise<void>
}) {
  const {
    mutate: act,
    isPending: busy,
    isError,
  } = useMutation({ mutationFn: ([action, target]: [string, string]) => onMutate(action, target) })
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-bold">{team}</h1>
        {data?.canDelete && (
          <Button
            type="button"
            variant="destructive"
            size="sm"
            disabled={busy}
            onClick={() => act(['delete', ''])}
          >
            刪除空團隊
          </Button>
        )}
      </div>
      {isError && (
        <p className="text-sm text-amber-300">操作失敗，請確認目標帳號已加入組織且您具管理權限。</p>
      )}
      {data?.canManage && (
        <form
          className="flex gap-2 rounded-xl border border-border bg-card p-4"
          onSubmit={(e) => {
            e.preventDefault()
            const form = e.currentTarget
            act(['add', formValue(form, 'target')])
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
      {data?.roster.length ? (
        <div className="-mx-4 divide-y divide-border border-y border-border bg-card/40 sm:mx-0 sm:rounded-xl sm:border">
          {data.roster.map((m) => (
            <div
              key={m.userId}
              className="flex min-h-13 flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-sm"
            >
              <span>
                {m.label} ·{' '}
                <span className="text-muted-foreground">
                  {m.role === 'maintainer' ? '維護者' : '成員'}
                </span>
              </span>
              {renderJob(m.userId, m.label)}
              {m.canDrop && (
                <div className="flex gap-2">
                  {m.roleAction && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={busy}
                      onClick={() => m.roleAction && act([m.roleAction, m.userId])}
                    >
                      {m.roleAction === 'demote' ? '降為成員' : '升為維護者'}
                    </Button>
                  )}
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="text-destructive hover:text-destructive"
                    disabled={busy || occupied(m.userId)}
                    title={occupied(m.userId) ? '請先結束任職' : undefined}
                    onClick={() => act(['drop', m.userId])}
                  >
                    移出
                  </Button>
                </div>
              )}
            </div>
          ))}
        </div>
      ) : (
        data && <p className="text-sm text-muted-foreground">尚無直接成員。</p>
      )}
    </>
  )
}

export function OrganizationOwnerTeamsSection({
  org,
  teams,
  canAdmin,
  submit,
  onSaved,
}: {
  org: string
  teams: ReadonlyArray<OwnerTeamItem>
  canAdmin: boolean
  submit: (operation: {
    op: 'team'
    org: string
    action: 'create'
    team: string
    parent?: string
  }) => Promise<unknown>
  onSaved: () => void
}) {
  const {
    mutate: onCreate,
    isPending: busy,
    isError,
  } = useMutation({
    mutationFn: ({ team, parent }: { team: string; parent: string }) =>
      submit({ op: 'team', org, action: 'create', team, ...(parent ? { parent } : {}) }),
    onSuccess: onSaved,
  })

  return (
    <section className="grid gap-4">
      {isError && (
        <p role="alert" className="text-sm text-destructive">
          操作失敗，請確認名稱格式及存取權限。
        </p>
      )}
      <p className="text-sm text-muted-foreground">
        子團隊繼承上級的存取權。每個組織團隊可在「編制」啟用一套職位與薪資矩陣。
      </p>
      {teams.length > 0 ? (
        <div className="-mx-4 divide-y divide-border border-y border-border bg-card/40 sm:mx-0 sm:rounded-xl sm:border">
          {teams.map((t) => (
            <div key={t.team} className="flex items-center justify-between gap-2 pr-4">
              <Link
                to="/orgs/$org/teams/$team"
                params={{ org, team: t.team }}
                className="flex min-h-13 items-center justify-between gap-2 px-4 py-2.5 text-sm transition-colors hover:bg-muted/50"
              >
                <span className="font-medium text-foreground">
                  {t.name && <strong>{t.name} · </strong>}
                  {t.parent ? `${t.parent} → ${t.team}` : t.team}
                </span>
                {t.role && (
                  <span className="text-xs text-muted-foreground">
                    {t.role === 'maintainer'
                      ? '維護者'
                      : t.role === 'inherited'
                        ? '繼承成員'
                        : '成員'}
                  </span>
                )}
              </Link>
              {(t.code || canAdmin) && (
                <Link
                  className="text-sm font-medium text-primary hover:underline"
                  to="/$owner"
                  params={{ owner: org }}
                  search={{ section: 'positions', team: t.team }}
                >
                  {t.code ? t.code + ' · 編制與薪資矩陣' : '啟用編制'} →
                </Link>
              )}
            </div>
          ))}
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">尚無團隊。</p>
      )}
      {canAdmin && (
        <form
          className="flex flex-wrap gap-2"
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
            placeholder="新團隊代號（如 platform）"
            className="min-w-40 flex-1"
          />
          <NativeSelect name="parent" aria-label="上層團隊" className="min-w-36 flex-1">
            <NativeSelectOption value="">無（頂層）</NativeSelectOption>
            {teams.map((team) => (
              <NativeSelectOption key={team.team} value={team.team}>
                {team.team}
              </NativeSelectOption>
            ))}
          </NativeSelect>
          <Button type="submit" disabled={busy}>
            建立團隊
          </Button>
        </form>
      )}
    </section>
  )
}
