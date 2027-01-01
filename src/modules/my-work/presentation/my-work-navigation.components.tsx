import { NativeSelect, selectOption } from '@/interfaces/shadcn/native-select'
import { QuickCreate } from './my-work-quick-create.components'
import { Checkbox } from '@/interfaces/shadcn/checkbox'
import { Button } from '@/interfaces/shadcn/button'
import { Icon } from '@/interfaces/shadcn/icon'
import type { IconName } from '@/interfaces/shadcn/icon'
import { Link } from '@tanstack/react-router'
import { useState } from 'react'
import type { ReactNode } from 'react'

export type DomainKey = 'issues' | 'discussions' | 'projects' | 'repository'
function validKeys(keys: unknown): keys is Array<string> {
  return Array.isArray(keys) && keys.every((key) => typeof key === 'string')
}
export function WorkNavigation({
  userId,
  counts,
  unread,
}: {
  userId: string
  counts: Partial<Record<'projects' | 'repository' | 'organization' | 'enterprise', number>>
  unread: number
}) {
  const [note, edit] = useState<string | null>(null)
  const editingWork = note !== null
  const toggle = () => edit(editingWork ? null : '')
  const workKey = 'workspace:my-work:' + userId
  const [work, setWork] = useState<{ order: Array<string>; hidden: Array<string> }>(() => {
    const empty = { order: [], hidden: [] }
    try {
      const { order, hidden } = JSON.parse(localStorage.getItem(workKey) ?? '{}')
      return [order, hidden].every(validKeys) ? { order, hidden } : empty
    } catch {
      return empty
    }
  })
  const { hidden } = work
  const workItems = [...new Set([...work.order, ...Object.keys(workLinks)])].flatMap((key) =>
    Object.hasOwn(workLinks, key) ? [key as keyof typeof workLinks] : [],
  )
  const visible = workItems.filter((key) => !hidden.includes(key))
  function saveWork(next: typeof work, message = '') {
    edit(message)
    setWork(next)
    try {
      localStorage.setItem(workKey, JSON.stringify(next))
    } catch {
      edit('瀏覽器無法儲存我的工作設定。')
    }
  }
  function move(index: number, step: number) {
    const order = [...workItems]
    const [key] = order.splice(index, 1)
    order.splice(index + step, 0, key)
    saveWork({ order, hidden }, `${workLinks[key].label} 已移至第 ${index + step + 1} 位`)
  }
  return (
    <section aria-label="我的工作" className="grid gap-1">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold text-foreground">我的工作</h2>
        <Button variant="ghost" aria-expanded={editingWork} onClick={toggle}>
          {editingWork ? '完成' : '編輯我的工作'}
        </Button>
      </div>
      <p role="status" className="text-sm text-muted-foreground empty:sr-only">
        {note || (editingWork && '勾選要顯示的項目，使用箭頭調整順序。')}
      </p>
      <div className="-mx-4 border-y border-border bg-card/40 sm:mx-0 sm:rounded-xl sm:border">
        {editingWork ? (
          workItems.map((key, index) => (
            <div
              key={key}
              className="flex min-h-12 items-center border-b px-3 text-sm last:border-0 focus-within:bg-accent"
            >
              <label className="flex min-h-12 flex-1 items-center gap-3">
                <Checkbox
                  checked={!hidden.includes(key)}
                  onCheckedChange={(checked) =>
                    saveWork({
                      order: workItems,
                      hidden: checked ? hidden.filter((k) => k !== key) : [...hidden, key],
                    })
                  }
                />
                {workLinks[key].label}
              </label>
              {[-1, 1].map((step) => (
                <Button
                  key={step}
                  variant="ghost"
                  size="icon"
                  focusableWhenDisabled
                  className="size-11 aria-disabled:text-muted-foreground/60"
                  aria-label={(step < 0 ? '上移 ' : '下移 ') + workLinks[key].label}
                  disabled={index + step < 0 || index + step >= workItems.length}
                  onClick={() => move(index, step)}
                >
                  {step < 0 ? '↑' : '↓'}
                </Button>
              ))}
            </div>
          ))
        ) : !visible.length ? (
          <p className="p-3 text-sm">已隱藏所有項目，可編輯以恢復。</p>
        ) : (
          visible.map((key) => {
            const { label, icon } = workLinks[key]
            const count = key === 'issues' || key === 'discussions' ? undefined : counts[key]
            return (
              <Link
                key={key}
                {...(key === 'organization'
                  ? { to: '/organizations' as const }
                  : key === 'enterprise'
                    ? { to: '/enterprises' as const }
                    : { to: '/' as const, search: { section: key } })}
                className="flex min-h-12 items-center gap-3 border-b px-4 text-sm font-medium last:border-0 hover:bg-muted"
              >
                <Icon name={icon} className="size-4 text-muted-foreground" />
                {label}
                <span className="ml-auto text-xs text-muted-foreground">{count || ''}</span>
                <Icon name="chevron-right" className="size-4 text-muted-foreground" />
              </Link>
            )
          })
        )}
      </div>
      <nav
        aria-label="常用篩選"
        className="mt-2 flex flex-wrap gap-2 text-sm [&_a]:flex [&_a]:min-h-11 [&_a]:flex-auto [&_a]:items-center [&_a]:justify-center [&_a]:gap-2 [&_a]:rounded-lg [&_a]:border [&_a]:px-2 [&_a]:hover:bg-muted"
      >
        {unread > 0 && (
          <Link to="/notifications" className="text-primary">
            <Icon name="bell" />
            {unread} 則未讀通知
          </Link>
        )}
        <Link to="/" search={{ section: 'issues', scope: 'assigned', state: 'open' }}>
          <Icon name="circle-dot" />
          指派給我
        </Link>
        <Link to="/notifications" search={{ filter: 'saved' }}>
          <Icon name="clock" />
          稍後處理
        </Link>
      </nav>
    </section>
  )
}

const workLinks = {
  issues: { label: '議題', icon: 'circle-dot' },
  discussions: { label: '討論', icon: 'message-square' },
  projects: { label: '專案', icon: 'folder' },
  repository: { label: '儲存庫', icon: 'book' },
  organization: { label: '組織', icon: 'building' },
  enterprise: { label: '企業', icon: 'globe' },
} as const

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
      <div className="flex items-center gap-1.5">
        {section && (
          <Link
            to="/"
            aria-label="返回工作區"
            className="grid size-11 place-items-center rounded-lg hover:bg-muted"
          >
            <Icon name="arrow-left" className="size-5" />
          </Link>
        )}
        <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">
          {section ? workLinks[section].label : '首頁'}
        </h1>
      </div>

      <div className="flex items-center gap-0.5">
        {children}
        <Button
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
const related: Array<Array<OwnerSection>> = [
  ['attendance', 'leave', 'timesheet', 'settlement'],
  ['teams', 'members', 'positions'],
  ['settings', 'audit'],
]
export function OwnerNavigation({
  section,
  data,
  owner,
}: {
  section: OwnerSection | null
  owner: string
  data: { repos: ReadonlyArray<unknown>; projects: ReadonlyArray<unknown> } & (
    | { kind: 'user' }
    | {
        kind: 'organization'
        org: string
        discussionSource?: string
        salaries?: boolean
        payroll?: boolean
        memberCount?: number
        canAdmin: boolean
      }
  )
}) {
  const org = data.kind === 'organization' ? data : null
  if (section) {
    const pages = related
      .find((keys) => keys.includes(section))
      ?.filter((key) => key !== 'settlement' || org?.payroll)
    if (!org || !pages?.includes(section) || (pages.includes('settings') && !org.canAdmin))
      return null
    return (
      <nav aria-label="相關功能" className="flex rounded-xl bg-muted p-1">
        {pages.map((key) => (
          <Link
            key={key}
            to="/$owner"
            params={{ owner }}
            search={{ section: key }}
            aria-current={section === key ? 'page' : undefined}
            className="flex min-h-10 flex-1 items-center justify-center rounded-lg text-sm font-medium text-muted-foreground hover:text-foreground aria-[current=page]:bg-background aria-[current=page]:text-foreground aria-[current=page]:shadow-xs"
          >
            {sectionTitles[key]}
          </Link>
        ))}
      </nav>
    )
  }
  const row = 'flex min-h-12 items-center gap-3 rounded-lg px-3 text-sm font-medium hover:bg-muted'
  function entry(
    key: OwnerSection,
    icon: IconName,
    title = sectionTitles[key],
    count?: string | number,
  ) {
    const daily = key === 'attendance' || key === 'scheduling' || key === 'leave'
    return (
      <Link
        to="/$owner"
        params={{ owner }}
        search={{ section: key }}
        className={
          daily
            ? 'flex min-h-16 flex-col items-center justify-center gap-2 text-sm font-medium hover:bg-muted sm:flex-row'
            : row
        }
      >
        <Icon
          name={icon}
          className={daily ? 'size-5 text-primary' : 'size-4 text-muted-foreground'}
        />
        {title}
        {!daily && (
          <span className="ml-auto text-xs text-muted-foreground tabular-nums">{count || ''}</span>
        )}
        {!daily && <Icon name="chevron-right" className="size-4 text-muted-foreground" />}
      </Link>
    )
  }
  function group(title: string, children: ReactNode, layout = 'divide-y') {
    return (
      <section className="grid gap-2">
        <h2 className="text-sm font-semibold">{title}</h2>
        <div className={'rounded-xl border bg-card ' + layout}>{children}</div>
      </section>
    )
  }
  return (
    <section aria-label="空間功能" className="grid min-w-0 gap-4">
      {org &&
        group(
          '出勤與排班',
          <>
            {entry('attendance', 'clock', '出勤與工時')}
            {entry('scheduling', 'calendar')}
            {entry('leave', 'leave')}
          </>,
          'grid grid-cols-3 divide-x py-2',
        )}
      <div className={org ? 'grid items-start gap-4 sm:grid-cols-2 lg:grid-cols-3' : 'grid'}>
        {group(
          '協作',
          <>
            {entry('repos', 'book', undefined, data.repos.length)}
            {entry('projects', 'folder', undefined, data.projects.length)}
            {org && entry('documents', 'file-text')}
            {org?.discussionSource && (
              <Link
                to="/$owner/$repo/discussions"
                params={{ owner: org.org, repo: org.discussionSource }}
                className={row}
              >
                <Icon name="message-square" />
                組織討論區
              </Link>
            )}
          </>,
        )}
        {org &&
          group(
            '組織',
            <>
              {entry(
                'teams',
                'users',
                '團隊、成員與編制',
                org.memberCount ? org.memberCount + ' 人' : '',
              )}
              {org.canAdmin && entry('settings', 'settings', '組織設定與稽核')}
            </>,
          )}
        {(org?.salaries || org?.payroll) &&
          group(
            '薪資與付款',
            <>
              {org.salaries && entry('compensation', 'wallet')}
              {org.payroll && entry('settlement', 'receipt')}
            </>,
            'grid grid-flow-col auto-cols-fr divide-x sm:grid-flow-row sm:divide-x-0 sm:divide-y',
          )}
      </div>
    </section>
  )
}
export function ApprovalQueue({
  tasks,
  source = 'home',
  current,
}: {
  source?: 'home' | 'inbox'
  current?: { org: string; section: string }
  tasks?: ReadonlyArray<{
    org: string
    section: 'leave' | 'timesheet' | 'compensation' | 'settlement'
    count: number
  }>
}) {
  if (!tasks?.length)
    return current ? (
      <p role="status" className="rounded-xl border bg-muted/40 p-3 text-sm">
        目前沒有其他待辦。
      </p>
    ) : null
  const others = tasks.filter((t) => t.org !== current?.org || t.section !== current.section)
  const total = others.reduce((sum, t) => sum + t.count, 0)
  const active = tasks.length !== others.length
  if (current && !others.length) return null
  const titles = {
    leave: '請假審批',
    timesheet: '工時審批',
    compensation: '薪資政策審批',
    settlement: '結算審批與付款',
  }
  const links = (
    <div className="divide-y overflow-hidden rounded-xl border bg-card">
      {others.map(({ org, section, count }) => (
        <Link
          key={org + ':' + section}
          to="/$owner"
          params={{ owner: org }}
          search={
            section === 'leave' || section === 'timesheet'
              ? { section, review: true, source }
              : { section, source }
          }
          className="flex min-h-14 items-center gap-3 px-4 py-2 hover:bg-muted focus-visible:-outline-offset-4"
        >
          <span className="min-w-0 flex-1 break-words text-sm font-medium">
            {titles[section]}
            <span className="block text-xs text-muted-foreground">{org}</span>
          </span>
          <span className="rounded-full bg-primary/10 px-2.5 py-1 text-xs font-semibold text-primary tabular-nums">
            {count} 筆
          </span>
          <Icon name="chevron-right" className="size-4 text-muted-foreground" />
        </Link>
      ))}
    </div>
  )
  if (current)
    return (
      <details key={String(active)} open={!active} className="grid min-w-0 gap-2">
        <summary className="cursor-pointer rounded-lg bg-muted px-3 py-3 text-sm font-medium">
          {active ? '切換待辦' : '繼續處理'} · 其他 {total} 筆
        </summary>
        {links}
      </details>
    )
  return (
    <section className="grid min-w-0 gap-2 lg:col-span-full" aria-label="待我處理">
      <h2 className="font-semibold">待我處理 · {total} 筆</h2>
      {links}
    </section>
  )
}

export function WorkOrganizationSelect({
  org,
  organizations,
  onChange,
}: {
  org: string
  organizations: ReadonlyArray<{ org: string }>
  onChange: (org: string) => void
}) {
  return (
    <NativeSelect
      aria-label="工作組織"
      value={org}
      onChange={(e) => onChange(e.target.value)}
      className="min-w-0 max-w-[60%]"
    >
      {organizations.map((o) => selectOption(o.org))}
    </NativeSelect>
  )
}
