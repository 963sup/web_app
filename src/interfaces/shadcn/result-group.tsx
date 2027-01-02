import { Icon, IconTile } from './icon'
import type { IconName, IconTone } from './icon'
import type { ReactNode, Ref } from 'react'
import { Input } from './input'
import { Button } from './button'

export const listClass =
  '-mx-4 divide-y divide-border border-y border-border bg-card/40 sm:mx-0 sm:rounded-xl sm:border'
export const panelClass = '-mx-4 border-y border-border bg-card/40 sm:mx-0 sm:rounded-xl sm:border'
export const feedRow =
  'flex min-h-14 items-start gap-3 px-4 py-3 transition-colors hover:bg-muted/50'
export const actionRow =
  'flex min-h-13 flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-sm'
export const row =
  'flex min-h-12 items-center gap-3 px-4 py-3 text-sm font-medium wrap-anywhere hover:bg-muted'
export function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="grid min-w-0 content-start gap-2">
      <h2 className="text-sm font-semibold text-muted-foreground">{title}</h2>
      <div className="divide-y rounded-xl border bg-card">{children}</div>
    </section>
  )
}

export function ListTools({
  input,
  title,
  action,
  count,
  query,
  search,
  reset,
  toggle,
  busy,
  children,
}: {
  input: Ref<HTMLInputElement>
  title: string
  action: string
  count: number
  query?: string
  search: (value: string) => void
  reset?: () => void
  toggle?: () => void
  busy: boolean
  children: ReactNode
}) {
  return (
    <>
      <header className="flex items-center justify-between gap-2">
        <h1 aria-label={title} className="text-xl font-semibold">
          {title}{' '}
          <span role="status" className="text-sm text-muted-foreground">
            {count} 筆
          </span>
        </h1>
        {toggle && (
          <Button className="min-h-10" disabled={busy} onClick={toggle}>
            {action}
          </Button>
        )}
      </header>
      <div className="flex items-center gap-2">
        <Input
          type="search"
          className="h-10"
          ref={input}
          aria-label={'搜尋' + title}
          placeholder={'搜尋' + title + '、建立者或 #編號'}
          value={query ?? ''}
          onChange={(e) => search(e.target.value)}
        />
        {reset && (
          <Button variant="ghost" className="min-h-10 px-2" onClick={reset}>
            清除篩選
          </Button>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2 [&_select]:h-10 [&_select]:text-sm [&>div]:max-w-full">
        {children}
      </div>
    </>
  )
}

export function MenuRow({
  icon,
  tone,
  label,
  count,
  hint,
}: {
  icon: IconName
  tone: IconTone
  label: string
  count?: number
  hint?: string
}) {
  return (
    <>
      <IconTile name={icon} tone={tone} />
      <span className="min-w-0 flex-1">
        {label}
        {hint && <span className="block text-xs font-normal text-muted-foreground">{hint}</span>}
      </span>
      {count !== undefined && (
        <span className="text-xs text-muted-foreground tabular-nums">{count}</span>
      )}
      <Icon name="chevron-right" className="size-4 text-muted-foreground" />
    </>
  )
}
