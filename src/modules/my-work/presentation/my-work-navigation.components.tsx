import { Checkbox } from '@/interfaces/shadcn/checkbox'
import { Button } from '@/interfaces/shadcn/button'
import { Icon, IconTile } from '@/interfaces/shadcn/icon'
import type { IconName, IconTone } from '@/interfaces/shadcn/icon'
import { Separator } from '@/interfaces/shadcn/separator'
import { Link } from '@tanstack/react-router'
import { useState } from 'react'
import type { ReactNode } from 'react'

type DomainKey = 'issues' | 'discussions' | 'projects' | 'repository'
export function WorkNavigation({
  userId,
  counts,
  children,
}: {
  userId: string
  counts: Partial<Record<'projects' | 'repository' | 'organization' | 'enterprise', number>>
  children: ReactNode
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
      {children}
    </section>
  )
}
