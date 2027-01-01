import { useMutation } from '@tanstack/react-query'
import { permissionLabels } from './collaboration-repository-list.components'
import type { RepoDetailView } from '../application/collaboration-workspace.dtos'
import { ConfirmAction } from '@/interfaces/shadcn/sheet'
import { Button } from '@/interfaces/shadcn/button'
import { Icon } from '@/interfaces/shadcn/icon'
import type { IconName, IconTone } from '@/interfaces/shadcn/icon'
import { Input, RequiredText, formValue, submitForm } from '@/interfaces/shadcn/input'
import { NativeSelect, NativeSelectOption, selectOption } from '@/interfaces/shadcn/native-select'
import { MenuRow, row } from '@/interfaces/shadcn/result-group'
import { Link } from '@tanstack/react-router'
import { useState } from 'react'
import type { ReactNode } from 'react'

export function CollaborationRepositoryOverview({
  data,
  section = null,
  subscriptionSlot,
  workplaceSlot,
  onMutate,
}: {
  data: RepoDetailView
  section?: 'access' | 'settings' | null
  subscriptionSlot?: ReactNode
  workplaceSlot?: ReactNode
  onMutate: (payload: Record<string, string | number | undefined>) => Promise<void>
}) {
  const organization = data.ownerKind === 'organization'
  const params = { owner: data.ownerHandle, repo: data.name }
  const [pendingTransfer, setPendingTransfer] = useState<{
    targetKind: 'personal' | 'organization'
    targetOwnerId: string
  } | null>(null)
  const [transferKind, setTransferKind] = useState<'personal' | 'organization'>('organization')
  const {
    mutate: act,
    isPending: busy,
    isError,
    reset,
  } = useMutation({
    mutationFn: onMutate,
    onMutate: () => {
      setPendingTransfer(null)
    },
  })
  const note = isError ? '操作失敗，請重新載入並確認狀態、政策限制、授權對象或權限設定。' : ''
  const isArchived = Boolean(data.archived)
  const { canManage, canManageAccess: canAccess, nextVisibility, archiveAction } = data

  const accessLabel = organization ? '成員' : '協作者'
  if (section === 'settings' || (section === 'access' && canAccess)) {
    return (
      <div className="grid gap-5">
        <header className="flex min-h-11 items-center gap-2 border-b pb-2.5">
          <Link
            className="grid size-11 place-items-center rounded-lg hover:bg-muted"
            aria-label="返回儲存庫"
            to="/$owner/$repo"
            params={params}
            onClick={() => reset()}
          >
            <Icon name="arrow-left" />
          </Link>
          <div className="min-w-0">
            <p className="truncate text-xs text-muted-foreground">
              {data.ownerHandle}/{data.name}
            </p>
            <h1 className="text-xl font-semibold tracking-tight">
              {section === 'access' ? accessLabel : '設定'}
            </h1>
          </div>
        </header>

        {note && (
          <p role="alert" className="text-sm text-destructive">
            {note}
          </p>
        )}

        {section === 'settings' && (
          <section className="grid gap-3 border-b border-border pb-5">
            {isArchived && (
              <p className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-foreground">
                此儲存庫已封存（唯讀）。解除封存後方可編輯簡介、異動授權或移轉擁有權。
              </p>
            )}
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
              <span>
                權限：{permissionLabels[data.permission] ?? data.permission} · 可見度：
                {data.visibility === 'internal' ? '企業內可見' : '私有'}
                {isArchived ? ' · 已封存' : ''}
              </span>
              <AccessPaths paths={data.accessPaths} />
              {nextVisibility && (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={busy}
                  onClick={() =>
                    act({
                      action: 'visibility',
                      target: nextVisibility,
                    })
                  }
                >
                  切換為{data.visibility === 'internal' ? '私有' : '企業內可見'}
                </Button>
              )}
            </div>
            {data.ownerKind === 'organization' &&
              data.affiliated &&
              data.allowInternalRepositories === false && (
                <p className="text-xs text-muted-foreground">企業政策目前停用企業內可見儲存庫。</p>
              )}
            {data.canWrite && (
              <form
                className="flex gap-2"
                onSubmit={submitForm((element) => {
                  act({
                    action: 'edit',
                    description: formValue(element, 'description'),
                  })
                })}
              >
                <Input
                  name="description"
                  defaultValue={data.description}
                  placeholder="更新儲存庫簡介"
                  className="min-w-0 flex-1"
                />
                <Button type="submit" size="sm" disabled={busy}>
                  儲存
                </Button>
              </form>
            )}
          </section>
        )}

        {section === 'settings' && workplaceSlot}
        {section === 'access' && <RepositoryAccess {...{ data, busy, act }} />}

        {section === 'settings' && archiveAction && (
          <section className="grid gap-4">
            <h2 className="text-sm font-semibold">生命週期與危險操作</h2>
            {data.canTransfer && (
              <div className="grid gap-2">
                <p className="text-xs text-muted-foreground">
                  移轉擁有權會保留議題、討論與追蹤通知，並清除不相容的舊團隊授權。
                </p>
                <form
                  className="flex flex-wrap gap-2"
                  onSubmit={submitForm((element) => {
                    const targetOwnerId = formValue(element, 'targetOwnerId')
                    if (!targetOwnerId) return
                    setPendingTransfer({ targetKind: transferKind, targetOwnerId })
                  })}
                >
                  <NativeSelect
                    aria-label="移轉對象類型"
                    value={transferKind}
                    onChange={(event) =>
                      setTransferKind(
                        event.target.value === 'personal' ? 'personal' : 'organization',
                      )
                    }
                  >
                    <NativeSelectOption value="organization">組織</NativeSelectOption>
                    <NativeSelectOption value="personal">個人</NativeSelectOption>
                  </NativeSelect>
                  <RequiredText
                    label="移轉對象"
                    name="targetOwnerId"
                    placeholder={transferKind === 'organization' ? '目標組織代號' : '目標 @handle'}
                    className="min-w-0 flex-1"
                  />
                  <Button type="submit" size="sm" variant="outline" disabled={busy}>
                    移轉
                  </Button>
                </form>
                {pendingTransfer && (
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span>
                      確認移轉至 {pendingTransfer.targetKind === 'organization' ? '組織 ' : '@'}
                      {pendingTransfer.targetOwnerId}？
                    </span>
                    <Button
                      size="sm"
                      variant="destructive"
                      disabled={busy}
                      onClick={() =>
                        act({
                          action: 'transfer',
                          ...pendingTransfer,
                        })
                      }
                    >
                      確認移轉
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={busy}
                      onClick={() => setPendingTransfer(null)}
                    >
                      取消
                    </Button>
                  </div>
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-4">
              <div className="grid gap-0.5">
                <span className="text-sm font-medium">
                  {isArchived ? '解除封存儲存庫' : '封存儲存庫'}
                </span>
                <span className="text-xs text-muted-foreground">
                  {isArchived
                    ? '恢復寫入、授權與議題討論功能。'
                    : '轉為唯讀狀態，封鎖新增與修改操作。'}
                </span>
              </div>
              <ConfirmAction
                key={archiveAction}
                label={isArchived ? '解除封存' : '封存'}
                subject={
                  data.ownerHandle +
                  '/' +
                  data.name +
                  (isArchived ? ' 將恢復寫入。' : ' 將變成唯讀。')
                }
                disabled={busy}
                confirm={() => act({ action: archiveAction })}
              />
            </div>
          </section>
        )}
      </div>
    )
  }

  function entry(
    key: 'issues' | 'discussions' | 'actions' | 'projects' | 'access' | 'settings',
    label: string,
    icon: IconName,
    tone: IconTone,
    count?: number,
  ) {
    const target =
      key === 'access' || key === 'settings'
        ? { to: '/$owner/$repo' as const, params, search: { section: key } }
        : { to: `/$owner/$repo/${key}` as const, params }
    return (
      <Link {...target} className={row}>
        <MenuRow {...{ icon, tone, label, count }} />
      </Link>
    )
  }
  return (
    <div className="grid min-w-0 gap-5">
      <section className="grid gap-3">
        <Link
          to="/$owner"
          params={params}
          className="flex min-h-11 w-fit items-center gap-2 text-sm text-muted-foreground hover:text-foreground"
        >
          <Icon name="arrow-left" />
          {data.ownerHandle}
        </Link>
        <h1 className="text-2xl font-bold tracking-tight text-foreground">{data.name}</h1>

        {data.description && <p className="text-sm text-foreground/90">{data.description}</p>}

        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <Icon name={data.visibility === 'internal' ? 'globe' : 'lock'} className="size-3.5" />
            <span>{data.visibility === 'internal' ? '企業內可見' : '私有'}</span>
          </span>
          {isArchived && (
            <>
              <span aria-hidden="true">·</span>
              <span className="font-medium text-amber-600 dark:text-amber-400">已封存</span>
            </>
          )}
          <span aria-hidden="true">·</span>
          <span>權限：{permissionLabels[data.permission] ?? data.permission}</span>
          <AccessPaths paths={data.accessPaths} />
          <span className="hidden md:inline" aria-hidden="true">
            ·
          </span>
          <Link
            to="/$owner/$repo"
            params={params}
            search={{ section: 'watchers' }}
            className="hidden md:inline-flex items-center gap-1 hover:text-foreground hover:underline tabular-nums"
          >
            <Icon name="bell" className="size-3.5" />
            <span className="font-semibold text-foreground">{data.counts.watchers}</span> 追蹤通知
          </Link>
        </div>

        <Button
          variant="outline"
          aria-pressed={data.starred}
          disabled={busy}
          onClick={() => act({ action: 'star' })}
        >
          {data.starred ? '★ 取消加星' : '☆ 加星'} {data.starCount}
        </Button>
        {note && <p role="alert">{note}</p>}
        {subscriptionSlot && <div className="pt-1">{subscriptionSlot}</div>}
      </section>

      <nav aria-label="儲存庫功能" className="divide-y overflow-hidden rounded-xl border bg-card">
        {entry('issues', '議題', 'circle-dot', 'emerald', data.counts.issues)}
        {entry('discussions', '討論', 'message-square', 'violet', data.counts.discussions)}
        {entry('projects', '專案', 'folder', 'slate', data.counts.projects)}
        {entry('actions', '自動化流程', 'zap', 'blue')}
        {canAccess && entry('access', accessLabel, 'users', 'blue', data.grants.length)}
        {canManage && entry('settings', '設定', 'settings', 'zinc')}
      </nav>
    </div>
  )
}
function RepositoryAccess({
  data,
  busy,
  act,
}: {
  data: RepoDetailView
  busy: boolean
  act: (payload: Record<string, string | number | undefined>) => void
}) {
  const [change, setChange] = useState<{
    action: string
    target: string
    level?: string
    label?: string
  } | null>(null)
  function plan(g: RepoDetailView['grants'][number], level?: string) {
    setGrantType(null)
    setChange({
      action: level ? g.changeAction : g.removeAction,
      target: g.target,
      label: g.label,
      level,
    })
  }
  const organization = data.ownerKind === 'organization'
  const [grantType, setGrantType] = useState<'grant' | 'team' | 'enterpriseTeam' | null>(null)
  function grantButton(type: NonNullable<typeof grantType>, label: string) {
    return (
      <Button
        size="sm"
        variant={grantType === type ? 'default' : 'outline'}
        aria-pressed={grantType === type}
        disabled={busy}
        onClick={() => {
          setChange(null)
          setGrantType(grantType === type ? null : type)
        }}
      >
        {label}
      </Button>
    )
  }

  const { members, teams, enterpriseTeams } = data.grantChoices
  const choices =
    grantType === 'grant'
      ? members
      : (grantType === 'team' ? teams : enterpriseTeams).map((team) => ({
          userId: team,
          label: team,
        }))
  const roleOptions = data.grantLevels.map((role) => selectOption(role, permissionLabels[role]))

  return (
    <section className="grid gap-3 border-b border-border pb-5">
      {organization && (
        <details className="text-sm">
          <summary className="cursor-pointer py-2">
            組織授權 · 成員預設 {permissionLabels[data.base ?? ''] ?? '無'}
          </summary>
          {data.sources.map((s) => (
            <p key={s.kind + s.target + s.level}>
              {s.kind === 'team' ? '團隊繼承' : '直接分配'} · {s.target} · 全庫
              {permissionLabels[s.level]}
            </p>
          ))}
          <Link
            to="/$owner"
            params={{ owner: data.ownerHandle }}
            search={{ section: 'settings' }}
            className="underline"
          >
            組織設定
          </Link>
        </details>
      )}
      {change && (
        <section className="rounded-lg border p-3 text-sm">
          <p>
            {data.name} · {change.label ?? change.target} →{' '}
            {change.level ? permissionLabels[change.level] : '移除直接授權'}
            。其他繼承來源維持不變。
          </p>
          {change.level === 'admin' && <p>管理者可管理本庫存取及政策允許的敏感操作。</p>}
          <Button
            disabled={busy}
            onClick={() => {
              act({
                action: change.action,
                target: change.target,
                level: change.level,
                revision: data.revision,
                repositoryId: data.repositoryId,
              })
              setChange(null)
            }}
          >
            確認變更
          </Button>{' '}
          <Button variant="outline" onClick={() => setChange(null)}>
            取消
          </Button>
        </section>
      )}
      {organization && data.allowOutsideCollaborators === false && (
        <p className="text-xs text-muted-foreground">企業政策目前禁止授權外部協作者。</p>
      )}
      {data.grants.length > 0 ? (
        <div className="-mx-4 divide-y divide-border border-y border-border bg-card/40 text-sm sm:mx-0 sm:rounded-xl sm:border">
          {data.grants.map((g) => (
            <div
              key={g.type + ':' + g.target}
              className="flex min-h-12 items-center justify-between gap-2 px-4 py-2"
            >
              <span className="min-w-0 truncate">
                {pathLabels[g.type] ?? '團隊'} · {g.label}
              </span>
              <NativeSelect
                aria-label={'變更 ' + g.label + ' 的角色'}
                disabled={busy}
                value={g.level}
                onChange={(e) => plan(g, e.target.value)}
              >
                {roleOptions}
              </NativeSelect>
              <Button
                size="sm"
                variant="ghost"
                disabled={busy}
                className="shrink-0 text-destructive hover:text-destructive"
                onClick={() => plan(g)}
              >
                移除
              </Button>
            </div>
          ))}
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">尚無額外授權。</p>
      )}
      <div className="flex flex-wrap gap-2">
        {grantButton('grant', organization ? '添加成員' : '添加協作者')}
        {data.canGrantTeam && grantButton('team', '添加團隊')}
        {data.canGrantEnterpriseTeam && grantButton('enterpriseTeam', '添加企業團隊')}
      </div>
      {grantType && (
        <form
          key={grantType}
          className="flex flex-wrap gap-2"
          onSubmit={submitForm((form) => {
            const target = formValue(form, 'target')
            const label = choices.find((c) => c.userId === target)?.label
            if (organization && !label) return
            setChange({
              action: grantType,
              target,
              label: organization ? label : target,
              level: formValue(form, 'level'),
            })
            setGrantType(null)
          })}
        >
          {!organization ? (
            <RequiredText
              label="協作者"
              name="target"
              placeholder="協作者 @handle"
              className="flex-1"
            />
          ) : (
            <NativeSelect
              name="target"
              required
              defaultValue=""
              aria-label={grantType === 'grant' ? '選擇授權成員' : '選擇授權團隊'}
              className="w-full"
            >
              <NativeSelectOption value="">
                {!choices.length
                  ? '沒有可新增的對象'
                  : grantType === 'grant'
                    ? '選擇成員'
                    : '選擇團隊'}
              </NativeSelectOption>
              {choices.map(({ userId: value, label }) => selectOption(value, label))}
            </NativeSelect>
          )}
          <NativeSelect aria-label="儲存庫角色" name="level">
            {roleOptions}
          </NativeSelect>
          <Button type="submit" size="sm" disabled={busy || (organization && !choices.length)}>
            授權
          </Button>
        </form>
      )}
    </section>
  )
}

const pathLabels: Record<string, string> = {
  owner: '擁有者',
  user: '直接授權',
  team: '組織團隊',
  enterprise: '企業團隊',
  orgUser: '組織全庫授權',
  orgTeam: '團隊全庫授權',
  base: '組織基本權限',
  internal: '企業內可見',
}
function AccessPaths({ paths }: { paths?: Array<{ kind: string; level: string }> }) {
  if (!paths?.length) return null
  const labels = [
    ...new Set(
      paths.map(
        ({ kind, level }) =>
          (pathLabels[kind] ?? kind) + ' · ' + (permissionLabels[level] ?? level),
      ),
    ),
  ]
  return (
    <details className="text-sm">
      <summary className="cursor-pointer">我的權限來源</summary>
      {labels.map((label) => (
        <p key={label}>{label}</p>
      ))}
    </details>
  )
}
