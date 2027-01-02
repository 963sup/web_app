import { Avatar, AvatarFallback } from '@/interfaces/shadcn/avatar'
import { Button } from '@/interfaces/shadcn/button'
import { Icon } from '@/interfaces/shadcn/icon'
import { Link, useParams, useRouter } from '@tanstack/react-router'
import { useQueryClient } from '@tanstack/react-query'
import { createContext, useContext, useRef, useState, useSyncExternalStore } from 'react'
import type { ReactNode } from 'react'

import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/interfaces/shadcn/sheet'
import { Input } from '@/interfaces/shadcn/input'
import { LoadError } from '@/interfaces/shadcn/load-error'
import { useWorkspace } from './-workspace'
import { callWorkspace } from '../web/workspace-api'
import { isUuid } from '../../shared/primitives/values'

type PersonalSpace = { slug: string; label: string }
const MobileSpaceContext = createContext<string | undefined>(undefined)

export function useHomeSpaces(userId: string) {
  return useWorkspace('home:' + userId, () => callWorkspace({ op: 'home' }))
}

type PickerProps = { userId: string } & (
  | {
      mode: 'home'
      avatar: string
      personal: PersonalSpace
      spaces: ReturnType<typeof useHomeSpaces>
    }
  | { mode: 'profile'; personal: PersonalSpace }
  | { mode: 'sidebar' | 'header' }
)

export function WorkspacePicker(props: PickerProps) {
  const [open, setOpen] = useState(false)
  const { owner, org, enterprise } = useParams({ strict: false })
  const slug = enterprise ?? org ?? owner
  const current = slug && !isUuid(slug) ? slug : '工作區'
  const { mode, userId } = props
  const close = () => setOpen(false)
  const trigger =
    mode === 'home' ? (
      <Button
        variant="ghost"
        size="icon"
        aria-label="我的帳號與切換工作空間"
        className="relative size-11 rounded-full md:hidden"
      >
        <Avatar aria-hidden="true">
          <AvatarFallback className="font-semibold">{props.avatar}</AvatarFallback>
        </Avatar>
        <span
          aria-hidden="true"
          className="absolute right-0.5 bottom-0.5 grid size-4 place-items-center rounded-full bg-foreground text-background ring-2 ring-background"
        >
          <Icon name="chevron-down" className="size-3" />
        </span>
      </Button>
    ) : mode === 'profile' ? (
      <Button
        variant="ghost"
        aria-label={props.personal.label + ' 切換空間'}
        className="min-h-11 w-fit max-w-full px-0 text-xl font-semibold"
      >
        <span className="truncate">{props.personal.label}</span>
        <Icon name="chevron-down" />
      </Button>
    ) : mode === 'header' ? (
      <Button
        variant="ghost"
        size="icon"
        aria-label="切換工作空間"
        className="size-11 rounded-full"
      >
        <Icon name="layers" className="size-5" />
      </Button>
    ) : (
      <Button
        variant="ghost"
        className="mb-5 h-14 w-full justify-start gap-3 rounded-xl border bg-card px-3 shadow-xs"
      >
        <Icon name="layers" className="size-4.5" />
        <span className="grid min-w-0 flex-1 text-left">
          <span className="truncate font-semibold">{current}</span>
          <span className="text-xs text-muted-foreground">切換工作空間</span>
        </span>
        <Icon name="chevron-down" />
      </Button>
    )
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger render={trigger} />
      <SheetContent side={mode === 'sidebar' ? 'left' : 'bottom'} className="gap-4 sm:pt-3">
        <SheetHeader>
          <SheetTitle>
            {mode === 'home'
              ? '我的帳號與工作空間'
              : mode === 'profile'
                ? '切換空間'
                : '切換工作空間'}
          </SheetTitle>
          <SheetDescription>搜尋組織或企業，選擇要進入的空間。</SheetDescription>
        </SheetHeader>
        {mode === 'home' ? (
          <WorkspaceChoices
            spaces={props.spaces}
            personal={props.personal}
            close={close}
            showProfile
          />
        ) : (
          <LoadedChoices
            userId={userId}
            personal={mode === 'profile' ? props.personal : undefined}
            close={close}
          />
        )}
      </SheetContent>
    </Sheet>
  )
}

function LoadedChoices({
  userId,
  ...props
}: {
  userId: string
  personal?: PersonalSpace
  close: () => void
}) {
  const spaces = useHomeSpaces(userId)
  return <WorkspaceChoices {...props} spaces={spaces} />
}

function WorkspaceChoices({
  spaces,
  close,
  personal,
  showProfile,
}: {
  spaces: ReturnType<typeof useHomeSpaces>
  close: () => void
  personal?: PersonalSpace
  showProfile?: boolean
}) {
  const [term, setTerm] = useState('')
  const { owner, org, enterprise } = useParams({ strict: false })
  const { data, loading, error, reload } = spaces
  const query = term.trim().toLowerCase()
  const matches = (name: string) => name.toLowerCase().includes(query)
  const roles = new Map(
    data?.organizations.map((o) => [o.org, o.role === 'owner' ? '擁有者' : '成員']),
  )
  const organizations = [...roles.keys()].filter(matches)
  const companies = data?.enterprises.filter(matches) ?? []
  const row = 'flex min-h-12 items-center gap-3 rounded-lg px-3 text-sm hover:bg-muted'
  return (
    <>
      <div className="px-4">
        <Input
          type="search"
          aria-label="搜尋工作空間"
          placeholder="搜尋組織或企業"
          value={term}
          onChange={(e) => setTerm(e.target.value)}
          className="h-10"
        />
      </div>
      <div className="grid min-h-0 gap-3 overflow-y-auto px-4 pb-4">
        {showProfile && !query && (
          <Link to="/profile" onClick={close} className={row + ' bg-muted/60 font-medium'}>
            <Icon name="user" />
            <span className="flex-1">我的</span>
            <Icon name="chevron-right" className="text-muted-foreground" />
          </Link>
        )}
        {personal && !query && (
          <Link className={row} to="/$owner" params={{ owner: personal.slug }} onClick={close}>
            <Icon name="layers" />
            <span className="min-w-0 wrap-anywhere">{personal.label} · 個人空間</span>
          </Link>
        )}
        {loading && <p role="status">載入中…</p>}
        {error && <LoadError message={error} actionLabel="重新載入" onAction={reload} />}
        {data && !organizations.length && !companies.length && (
          <p role="status" className="px-3 text-sm text-muted-foreground">
            {query ? '找不到相符的空間。' : '尚未加入組織或企業。'}
          </p>
        )}
        {(
          [
            ['組織', organizations],
            ['企業', companies],
          ] as const
        ).map(([label, names]) => {
          const company = label === '企業'
          const active = company ? enterprise : enterprise ? undefined : (org ?? owner)
          return (
            names.length > 0 && (
              <section key={label}>
                <h3 className="px-3 text-xs font-medium text-muted-foreground">{label}</h3>
                {names.map((name) => (
                  <Link
                    key={name}
                    aria-description={company ? undefined : roles.get(name)}
                    aria-current={active === name ? 'page' : undefined}
                    {...(company
                      ? { to: '/enterprises/$enterprise' as const, params: { enterprise: name } }
                      : { to: '/$owner' as const, params: { owner: name } })}
                    onClick={close}
                    className={row}
                  >
                    <Icon name={company ? 'globe' : 'building'} />
                    <span className="min-w-0 flex-1 wrap-anywhere">{name}</span>
                    {!company && (
                      <span aria-hidden="true" className="text-xs text-muted-foreground">
                        {roles.get(name)}
                      </span>
                    )}
                    {active === name && (
                      <span aria-hidden="true" className="text-xs text-primary">
                        目前所在
                      </span>
                    )}
                  </Link>
                ))}
              </section>
            )
          )
        })}
        <div className="flex gap-2 border-t pt-3">
          <Link className={row} to="/organizations" onClick={close}>
            組織目錄
          </Link>
          <Link className={row} to="/enterprises" onClick={close}>
            企業目錄
          </Link>
        </div>
      </div>
    </>
  )
}

/** Slot context supplied by __root.tsx so PageLayout renders Pin without importing modules. */
export const PinSlotContext = createContext<ReactNode>(null)

const destinations = [
  { to: '/', label: '首頁', icon: 'home' },
  { to: '/notifications', label: '收件匣', icon: 'bell' },
  { to: '/explore', label: '探索', icon: 'globe' },
  { to: '/profile', label: '我的', icon: 'user' },
] as const

const mobileDestinations = destinations.filter(({ to }) => to !== '/profile')

function Navigation({ mobile, userId }: { mobile: boolean; userId: string }) {
  return (
    <nav
      aria-label={mobile ? '行動主導航' : '桌面主導航'}
      className={mobile ? 'grid grid-cols-3 gap-0.5' : 'grid gap-1.5'}
    >
      {!mobile && <WorkspacePicker key={userId} mode="sidebar" userId={userId} />}
      {(mobile ? mobileDestinations : destinations).map(({ to, label, icon }) => (
        <Link
          key={to}
          to={to}
          activeOptions={{ exact: to !== '/profile', includeSearch: false }}
          activeProps={{ 'aria-current': 'page' }}
          className={
            mobile
              ? 'group flex items-center justify-center h-13 w-full flex-col gap-0.5 rounded-xl text-xs font-medium text-muted-foreground hover:bg-transparent data-[status=active]:bg-transparent data-[status=active]:text-foreground'
              : 'flex items-center rounded-lg text-sm font-medium hover:bg-muted h-10 w-full justify-start gap-2.5 px-3 text-muted-foreground data-[status=active]:bg-accent data-[status=active]:text-accent-foreground'
          }
        >
          <span
            className={
              mobile
                ? 'inline-flex h-7 w-14 items-center justify-center rounded-full group-data-[status=active]:bg-primary/18 group-data-[status=active]:text-primary'
                : undefined
            }
          >
            <Icon name={icon} className={mobile ? 'size-4.5' : 'size-4'} />
          </span>
          {label}
        </Link>
      ))}
    </nav>
  )
}

function watchNetwork(update: () => void) {
  window.addEventListener('online', update)
  window.addEventListener('offline', update)
  return () => {
    window.removeEventListener('online', update)
    window.removeEventListener('offline', update)
  }
}
export function AppShell({
  userId,
  desktop,
  children,
}: {
  userId?: string
  desktop: boolean
  children: ReactNode
}) {
  const authenticated = Boolean(userId)

  const client = useQueryClient()
  const online = useSyncExternalStore(
    watchNetwork,
    () => navigator.onLine,
    () => true,
  )
  const start = useRef<{ x: number; y: number } | null>(null)
  const [pull, setPull] = useState(0)
  const [status, setStatus] = useState('')
  async function refresh() {
    if (!online || status === '更新中…') return
    setStatus('更新中…')
    try {
      await client.refetchQueries({ type: 'active' }, { throwOnError: true })
      setStatus('')
    } catch {
      setStatus('更新失敗，請重試')
    }
  }
  return (
    <div
      className={
        authenticated
          ? 'min-h-dvh bg-background text-foreground md:grid md:grid-cols-[15rem_minmax(0,1fr)]'
          : 'min-h-dvh bg-background text-foreground'
      }
    >
      <a
        href="#main-content"
        className="fixed top-2 left-2 z-50 -translate-y-[150%] rounded-lg bg-primary px-4 py-3 font-semibold text-primary-foreground focus:translate-y-0"
      >
        跳至主要內容
      </a>
      {userId && desktop && (
        <aside className="sticky top-0 hidden h-dvh overflow-y-auto border-r border-border bg-sidebar p-4 text-sidebar-foreground md:block">
          <Navigation userId={userId} mobile={false} />
        </aside>
      )}
      <div
        className={
          authenticated
            ? 'min-w-0 pb-[calc(4.25rem+env(safe-area-inset-bottom,0px))] md:pb-0'
            : 'min-w-0'
        }
      >
        {!online && (
          <p role="status" className="bg-amber-500/15 p-2 text-center text-sm">
            離線中，可閱讀本次已載入的內容。連線後再更新。
          </p>
        )}
        {pull > 0 && (
          <p
            role="status"
            className="fixed top-3 left-1/2 z-50 -translate-x-1/2 rounded-full border bg-card px-4 py-2 text-sm shadow"
          >
            {pull > 85 ? '放開更新' : '下拉更新'}
          </p>
        )}
        {status && (
          <div role="status" className="p-2 text-center text-sm">
            {status}
            {status.includes('失敗') && <Button onClick={() => void refresh()}>重試</Button>}
          </div>
        )}
        <main
          id="main-content"
          tabIndex={-1}
          className="min-w-0"
          onTouchStart={(e) => {
            const t = e.touches[0]
            start.current =
              authenticated && window.scrollY <= 0 && e.touches.length === 1
                ? { x: t.clientX, y: t.clientY }
                : null
          }}
          onTouchMove={(e) => {
            const t = e.touches[0],
              s = start.current
            if (!s) return
            if (
              e.touches.length > 1 ||
              Math.abs(t.clientX - s.x) > 35 ||
              window.scrollY > 0 ||
              t.clientY < s.y
            ) {
              start.current = null
              setPull(0)
              return
            }
            setPull(Math.max(0, t.clientY - s.y))
          }}
          onTouchCancel={() => {
            setPull(0)
            start.current = null
          }}
          onTouchEnd={(e) => {
            setPull(0)
            const t = e.changedTouches[0],
              s = start.current
            start.current = null
            if (s && window.scrollY <= 0 && t.clientY - s.y > 85 && Math.abs(t.clientX - s.x) < 35)
              void refresh()
          }}
        >
          <MobileSpaceContext.Provider value={desktop ? undefined : userId}>
            {children}
          </MobileSpaceContext.Provider>
        </main>
      </div>
      {userId && !desktop && (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-card/95 px-2 pt-1 pb-[calc(0.25rem+env(safe-area-inset-bottom,0px))] backdrop-blur-md md:hidden">
          <Navigation mobile userId={userId} />
        </div>
      )}
    </div>
  )
}

export function Tools({ topic }: { topic?: string }) {
  return (
    <div className="flex shrink-0 items-center">
      <Link
        to="/explore"
        aria-label="全域搜尋"
        className="grid size-11 place-items-center rounded-full hover:bg-muted"
      >
        <Icon name="search" className="size-5" />
      </Link>
      <Link
        to="/ai"
        search={{ topic }}
        aria-label="AI 助手"
        className="grid size-11 place-items-center rounded-full text-primary hover:bg-muted"
      >
        <Icon name="message-square" className="size-5" />
      </Link>
    </div>
  )
}
const topics = [
  [/\/projects\//, '專案風險'],
  [/^\/enterprises\//, '企業審批'],
  [/\/issues/, '議題分析'],
  [/\/discussions/, '討論摘要'],
  [/\/actions/, '自動化流程'],
  [/^\/notifications$/, '整理通知'],
] as const
type Crumb = { label: string; to?: string }

export function PageLayout({
  crumbs,
  loading,
  error,
  children,
}: {
  crumbs: ReadonlyArray<Crumb>
  loading?: boolean
  error?: string
  children?: ReactNode
}) {
  const router = useRouter()
  const path = router.state.location.pathname
  const pinSlot = useContext(PinSlotContext)
  const mobileUser = useContext(MobileSpaceContext)

  return (
    <section className="min-w-0 bg-background text-foreground">
      <header className="sticky top-0 z-30 border-b border-border bg-background/90 px-4 py-2.5 backdrop-blur-md sm:px-6">
        <nav
          aria-label="頁面路徑"
          className="mx-auto flex min-h-7 max-w-5xl items-center gap-2 text-sm whitespace-nowrap"
        >
          <div className="flex min-w-0 flex-1 items-center gap-2 overflow-x-auto p-1.5">
            <Link
              to="/"
              className="shrink-0 font-medium text-muted-foreground transition-colors hover:text-foreground"
            >
              首頁
            </Link>
            {crumbs.map((c, i) => {
              const safeHref = c.to && c.to.startsWith('/') && !c.to.startsWith('//') ? c.to : null
              return (
                <span key={c.label + i} className="flex items-center gap-2">
                  <span aria-hidden="true" className="text-muted-foreground/60">
                    /
                  </span>
                  {safeHref ? (
                    <a
                      href={safeHref}
                      onClick={(e) => {
                        if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0)
                          return
                        e.preventDefault()
                        void router.navigate({ href: safeHref })
                      }}
                      className="text-muted-foreground transition-colors hover:text-foreground hover:underline"
                    >
                      {c.label}
                    </a>
                  ) : (
                    <span className="font-medium text-foreground">{c.label}</span>
                  )}
                </span>
              )
            })}
          </div>
          {!path.startsWith('/profile/') && (
            <>
              {mobileUser && <WorkspacePicker key={mobileUser} mode="header" userId={mobileUser} />}
              {pinSlot}
              <Tools topic={topics.find(([pattern]) => pattern.test(path))?.[1] ?? '工作規劃'} />
            </>
          )}
        </nav>
      </header>
      <div className="mx-auto grid max-w-5xl min-w-0 gap-4 px-4 py-4 sm:gap-5 sm:p-6">
        {loading && (
          <p role="status" className="text-sm text-muted-foreground">
            載入中…
          </p>
        )}
        {error && (
          <p
            role="alert"
            className="border-y border-destructive/40 py-2.5 text-sm text-destructive"
          >
            {error}
          </p>
        )}
        {!loading && !error && children}
      </div>
    </section>
  )
}
