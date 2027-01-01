import { QuickCreate } from './my-work-quick-create.components'
import { Checkbox } from '@/interfaces/shadcn/checkbox'
import { Button } from '@/interfaces/shadcn/button'
import { Icon, IconTile } from '@/interfaces/shadcn/icon'
import type { IconName, IconTone } from '@/interfaces/shadcn/icon'
import { Separator } from '@/interfaces/shadcn/separator'
import { Link } from '@tanstack/react-router'
import { useState } from 'react'
import type { ReactNode } from 'react'

export type DomainKey = 'issues' | 'discussions' | 'projects' | 'repository'
export function WorkNavigation({
  userId,
  counts,
  unread,
}: {
  userId: string
  counts: Partial<Record<'projects' | 'repository' | 'organization' | 'enterprise', number>>
  unread: number
}) {
  const [note, setNote] = useState('')
  const [editingWork, editWork] = useState(false)
  const defaults: ReadonlyArray<{
    key: DomainKey | 'organization' | 'enterprise'
    label: string
    icon: IconName
    tone: IconTone
    count?: number
    to?: '/organizations' | '/enterprises'
  }> = [
    { key: 'issues', label: '議題', icon: 'circle-dot', tone: 'emerald' },
    { key: 'discussions', label: '討論', icon: 'message-square', tone: 'violet' },
    {
      key: 'projects',
      label: '專案',
      icon: 'folder',
      tone: 'slate',
      count: counts.projects,
    },
    {
      key: 'repository',
      label: '儲存庫',
      icon: 'book',
      tone: 'zinc',
      count: counts.repository,
    },
    {
      key: 'organization',
      label: '組織',
      icon: 'building',
      tone: 'amber',
      count: counts.organization,
      to: '/organizations',
    },
    {
      key: 'enterprise',
      label: '企業',
      icon: 'globe',
      tone: 'blue',
      count: counts.enterprise,
      to: '/enterprises',
    },
  ]

  const workKey = 'workspace:my-work:' + userId
  const [work, setWork] = useState<{ order: Array<string>; hidden: Array<string> }>(() => {
    try {
      const raw = localStorage.getItem(workKey)
      if (raw === null) return { order: [], hidden: [] }
      const { order, hidden } = JSON.parse(raw)
      if (
        [order, hidden].every(
          (keys) => Array.isArray(keys) && keys.every((k) => typeof k === 'string'),
        )
      )
        return { order, hidden }
    } catch {
      // Keep the current session usable when storage is unavailable.
    }
    return { order: [], hidden: [] }
  })
  const { hidden } = work
  const byKey = new Map<string, (typeof defaults)[number]>(defaults.map((item) => [item.key, item]))
  const workItems = [...new Set([...work.order, ...byKey.keys()])].flatMap(
    (key) => byKey.get(key) ?? [],
  )
  function saveWork(next: typeof work) {
    setWork(next)
    try {
      localStorage.setItem(workKey, JSON.stringify(next))
    } catch {
      setNote('瀏覽器無法儲存我的工作設定。')
    }
  }
  function move(index: number, step: number) {
    const order = workItems.map((item) => item.key)
    const [key] = order.splice(index, 1)
    order.splice(index + step, 0, key)
    saveWork({ order, hidden })
  }
  return (
    <section aria-label="我的工作" className="grid gap-1">
      {note && (
        <p role="alert" className="text-sm text-destructive">
          {note}
        </p>
      )}
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold text-foreground">我的工作</h2>
        <Button variant="ghost" aria-expanded={editingWork} onClick={() => editWork(!editingWork)}>
          {editingWork ? '完成' : '編輯我的工作'}
        </Button>
      </div>
      <div className="-mx-4 border-y border-border bg-card/40 sm:mx-0 sm:rounded-xl sm:border">
        {editingWork ? (
          workItems.map(({ key, label }, index) => (
            <div key={key} className="flex min-h-12 items-center px-3 text-sm">
              <label className="flex min-h-12 flex-1 items-center gap-3">
                <Checkbox
                  aria-label={label}
                  checked={!hidden.includes(key)}
                  onCheckedChange={(checked) =>
                    saveWork({
                      order: workItems.map((item) => item.key),
                      hidden: checked ? hidden.filter((k) => k !== key) : [...hidden, key],
                    })
                  }
                />
                {label}
              </label>
              <Button
                variant="ghost"
                size="icon"
                className="size-11"
                aria-label={'上移 ' + label}
                disabled={index === 0}
                onClick={() => move(index, -1)}
              >
                ↑
              </Button>
              <Button
                variant="ghost"
                size="icon"
                className="size-11"
                aria-label={'下移 ' + label}
                disabled={index === workItems.length - 1}
                onClick={() => move(index, 1)}
              >
                ↓
              </Button>
            </div>
          ))
        ) : workItems.every((item) => hidden.includes(item.key)) ? (
          <p className="p-3 text-sm">已隱藏所有項目，可編輯以恢復。</p>
        ) : (
          workItems
            .filter((item) => !hidden.includes(item.key))
            .map((item, idx) => (
              <div key={item.key}>
                {idx > 0 && <Separator inset />}
                <Button
                  variant="ghost"
                  nativeButton={false}
                  role="link"
                  render={
                    item.to ? (
                      <Link to={item.to} />
                    ) : (
                      <Link to="/" search={{ section: item.key as DomainKey }} />
                    )
                  }
                  className="h-12 w-full justify-between rounded-none px-4 font-normal hover:bg-muted/50"
                >
                  <span className="flex items-center gap-3.5 text-sm font-medium">
                    <IconTile name={item.icon} tone={item.tone} />
                    <span>{item.label}</span>
                  </span>
                  <span className="flex items-center gap-2 text-xs text-muted-foreground tabular-nums">
                    {item.count !== undefined && <span>{item.count}</span>}
                    <Icon name="chevron-right" className="size-4 text-muted-foreground/70" />
                  </span>
                </Button>
              </div>
            ))
        )}
      </div>
      {unread > 0 && (
        <Link
          to="/notifications"
          className="mt-2 flex min-h-11 items-center gap-2 rounded-lg bg-primary/10 px-3 text-sm font-medium"
        >
          <Icon name="bell" className="size-4" />
          {unread} 則未讀通知
        </Link>
      )}
      <div className="mt-3 grid grid-cols-2 gap-2 text-sm font-medium">
        <Link
          className="flex min-h-12 items-center gap-2 rounded-xl border px-3 hover:bg-muted"
          to="/"
          search={{ section: 'issues', scope: 'assigned', state: 'open' }}
        >
          <Icon name="circle-dot" className="size-4 text-emerald-600" />
          指派給我
        </Link>
        <Link
          className="flex min-h-12 items-center gap-2 rounded-xl border px-3 hover:bg-muted"
          to="/notifications"
          search={{ filter: 'saved' }}
        >
          <Icon name="clock" className="size-4 text-amber-600" />
          稍後處理
        </Link>
      </div>
    </section>
  )
}

const domainLabels: Record<DomainKey, string> = {
  issues: '議題',
  discussions: '討論',
  projects: '專案',
  repository: '儲存庫',
}

export function WorkHeader({
  section,
  loading,
  reload,
  children,
}: {
  section: DomainKey | null
  loading: boolean
  reload: () => void
  children: ReactNode
}) {
  return (
    <header className="sticky top-0 z-30 flex bg-background/95 backdrop-blur min-h-11 items-center justify-between gap-2">
      {section ? (
        <div className="flex items-center gap-1.5">
          <Button
            variant="ghost"
            size="icon"
            nativeButton={false}
            role="link"
            aria-label="返回工作區"
            className="size-11"
            render={<Link to="/" />}
          >
            <Icon name="arrow-left" className="size-5" />
          </Button>
          <h1 className="text-xl font-semibold tracking-tight">{domainLabels[section]}</h1>
        </div>
      ) : (
        <h1 className="text-2xl font-bold tracking-tight">首頁</h1>
      )}

      <div className="flex items-center gap-0.5">
        {children}
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label="重新整理"
          disabled={loading}
          className="size-11 text-muted-foreground hover:text-foreground"
          onClick={reload}
        >
          <Icon name="refresh-cw" className={loading ? 'size-4.5 animate-spin' : 'size-4.5'} />
        </Button>

        <QuickCreate />
      </div>
    </header>
  )
}
export const sectionTitles = {
  repos: '儲存庫',
  projects: '專案',
  teams: '團隊',
  members: '成員',
  positions: '編制',
  documents: '文件',
  followers: '粉絲',
  following: '追蹤中',
  scheduling: '排班',
  leave: '請假',
  timesheet: '工時紀錄',
  attendance: '出勤',
  compensation: '薪酬',
  settlement: '結算',
  settings: '組織設定',
  audit: '稽核紀錄',
}

type OwnerSection = keyof typeof sectionTitles
export function OwnerNavigation({
  data,
  owner,
}: {
  owner: string
  data: { repos: ReadonlyArray<unknown>; projects: ReadonlyArray<unknown> } & (
    | { kind: 'user' }
    | {
        kind: 'organization'
        teams: ReadonlyArray<unknown>
        salaries?: boolean
        payroll?: boolean
        memberCount?: number
        canAdmin: boolean
      }
  )
}) {
  const menuRows: Array<{
    key: OwnerSection
    icon: IconName
    tone: IconTone
    count?: number
  }> = []
  menuRows.push(
    { key: 'repos', icon: 'book', tone: 'zinc', count: data.repos.length },
    {
      key: 'projects',
      icon: 'folder',
      tone: 'slate',
      count: data.projects.length,
    },
  )
  if (data.kind === 'organization') {
    menuRows.push(
      { key: 'teams', icon: 'users', tone: 'blue', count: data.teams.length },
      { key: 'members', icon: 'user', tone: 'violet', count: data.memberCount },
      { key: 'positions', icon: 'users', tone: 'emerald' },
      { key: 'documents', icon: 'file-text', tone: 'amber' },
      { key: 'scheduling', icon: 'clock', tone: 'blue' },
      { key: 'leave', icon: 'clock', tone: 'amber' },
      { key: 'timesheet', icon: 'clock', tone: 'violet' },
      { key: 'attendance', icon: 'clock', tone: 'emerald' },
    )
    if (data.salaries) menuRows.push({ key: 'compensation', icon: 'wallet', tone: 'blue' })
    if (data.payroll) menuRows.push({ key: 'settlement', icon: 'receipt', tone: 'slate' })
    if (data.canAdmin)
      menuRows.push(
        { key: 'settings', icon: 'settings', tone: 'slate' },
        { key: 'audit', icon: 'receipt', tone: 'slate' },
      )
  }
  return (
    <section
      aria-label="空間功能"
      className="-mx-4 border-y border-border bg-card/40 sm:mx-0 sm:rounded-xl sm:border"
    >
      {menuRows.map((item, idx) => (
        <div key={item.key}>
          {idx > 0 && <Separator inset />}
          <Button
            variant="ghost"
            nativeButton={false}
            role="link"
            render={<Link to="/$owner" params={{ owner }} search={{ section: item.key }} />}
            className="h-14 w-full justify-between rounded-none px-4 font-normal hover:bg-muted/50"
          >
            <span className="flex items-center gap-3.5 text-sm font-medium">
              <IconTile name={item.icon} tone={item.tone} />
              <span>{sectionTitles[item.key]}</span>
            </span>
            <span className="flex items-center gap-2 text-xs text-muted-foreground tabular-nums">
              {item.count !== undefined && <span>{item.count}</span>}
              <Icon name="chevron-right" className="size-4 text-muted-foreground/70" />
            </span>
          </Button>
        </div>
      ))}
    </section>
  )
}
export function ApprovalQueue({
  tasks,
}: {
  tasks?: ReadonlyArray<{
    org: string
    section: 'leave' | 'timesheet' | 'positions' | 'settlement'
    count: number
  }>
}) {
  if (!tasks?.length) return null
  return (
    <section className="grid gap-2 rounded-xl border p-4" aria-label="待我處理">
      <h2 className="font-semibold">待我處理</h2>
      {tasks.map(({ org, section, count }) => (
        <Link
          key={org + ':' + section}
          to="/$owner"
          params={{ owner: org }}
          search={{ section }}
          className="flex min-h-11 items-center justify-between gap-3 rounded-md px-2 hover:bg-muted"
        >
          <span>
            {org} ·{' '}
            {
              {
                leave: '請假審批',
                timesheet: '工時審批',
                positions: '薪資政策審批',
                settlement: '結算審批與付款',
              }[section]
            }
          </span>
          <strong>{count}</strong>
        </Link>
      ))}
    </section>
  )
}
