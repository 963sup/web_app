import { ConfirmAction } from '@/interfaces/shadcn/sheet'
import { useState } from 'react'
import type { ReactNode } from 'react'
import { useMutation } from '@tanstack/react-query'
import type { OwnerTeamItem, TeamView } from '../application/team-api.dtos'
import { Button } from '@/interfaces/shadcn/button'
import { NativeSelect, NativeSelectOption, selectOption } from '@/interfaces/shadcn/native-select'
import { Input, formValue, submitForm } from '@/interfaces/shadcn/input'
import { Link } from '@tanstack/react-router'

export function OrganizationTeamDetail({
  renderJob,
  occupied,
  team,
  data,
  onMutate,
}: {
  team: string
  renderJob: (id: string, label: string, join?: boolean) => ReactNode
  occupied: (id: string) => boolean
  data: TeamView | null
  onMutate: (action: string, target: string) => Promise<void>
}) {
  const [targetId, select] = useState('')
  const candidate = data?.candidates.find((m) => m.userId === targetId)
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
          <ConfirmAction
            label="刪除空團隊"
            subject={team + ' 將從組織中刪除。'}
            disabled={busy}
            confirm={() => act(['delete', ''])}
          />
        )}
      </div>
      {isError && (
        <p className="text-sm text-amber-300">操作失敗，請確認目標帳號已加入組織且您具管理權限。</p>
      )}
      {data?.canManage && data.candidates.length > 0 && (
        <div className="grid gap-3 rounded-xl border bg-card p-4">
          <div className="flex gap-2">
            <NativeSelect
              disabled={busy}
              aria-label="選擇成員"
              value={candidate?.userId ?? ''}
              onChange={(e) => select(e.target.value)}
              className="min-w-0 flex-1"
            >
              <NativeSelectOption value="">選擇組織成員</NativeSelectOption>
              {data.candidates.map((member) => selectOption(member.userId, member.label))}
            </NativeSelect>
            <Button
              variant="outline"
              disabled={busy || !candidate}
              onClick={() =>
                candidate && act(['add', candidate.userId], { onSuccess: () => select('') })
              }
            >
              加入團隊
            </Button>
          </div>
          {candidate && !busy && renderJob(candidate.userId, candidate.label, true)}
        </div>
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
                <div className="flex flex-wrap items-center gap-2">
                  {m.roleAction && (
                    <ConfirmAction
                      label={m.roleAction === 'demote' ? '降為成員' : '升為維護者'}
                      disabled={busy}
                      subject={team + ' · ' + m.label}
                      confirm={() => m.roleAction && act([m.roleAction, m.userId])}
                    />
                  )}
                  <ConfirmAction
                    label="移出"
                    disabled={busy || occupied(m.userId)}
                    subject={'將 ' + m.label + ' 移出 ' + team + ' 團隊。'}
                    confirm={() => act(['drop', m.userId])}
                  />
                  {occupied(m.userId) && (
                    <span className="text-xs text-muted-foreground">請先結束任職</span>
                  )}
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
    <section className="grid min-w-0 gap-4">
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
            <div
              key={t.team}
              className="flex flex-wrap items-center justify-between gap-2 px-3 py-2"
            >
              <Link
                to="/orgs/$org/teams/$team"
                params={{ org, team: t.team }}
                className="grid min-h-11 min-w-0 flex-1 gap-1 text-sm wrap-anywhere hover:underline"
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
                  className="inline-flex min-h-11 items-center text-sm text-primary hover:underline"
                  to="/$owner"
                  params={{ owner: org }}
                  search={{ section: 'positions', team: t.team }}
                >
                  {t.code ? t.code + ' · 查看編制' : '啟用編制'} →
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
          className="grid gap-3 rounded-xl border bg-card p-4 sm:grid-cols-3"
          onSubmit={submitForm((form) => {
            onCreate(
              {
                team: formValue(form, 'team'),
                parent: formValue(form, 'parent'),
              },
              { onSuccess: () => form.reset() },
            )
          })}
        >
          <Input
            name="team"
            required
            aria-label="新團隊代號"
            placeholder="新團隊代號（如 platform）"
            disabled={busy}
            className="h-10"
          />
          <NativeSelect
            name="parent"
            disabled={busy}
            aria-label="上層團隊"
            className="w-full [&_select]:h-10"
          >
            <NativeSelectOption value="">不設上層團隊</NativeSelectOption>
            {teams.map((team) => selectOption(team.team))}
          </NativeSelect>
          <Button className="min-h-10" type="submit" disabled={busy}>
            建立團隊
          </Button>
        </form>
      )}
    </section>
  )
}
