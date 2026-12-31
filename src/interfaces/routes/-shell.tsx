import { Button } from '@/interfaces/shadcn/button'
import { Icon } from '@/interfaces/shadcn/icon'
import { Link, useRouter } from '@tanstack/react-router'
import { useQueryClient } from '@tanstack/react-query'
import { createContext, useContext, useRef, useState, useSyncExternalStore } from 'react'
import type { ReactNode } from 'react'

/** Slot context supplied by __root.tsx so PageLayout renders Pin without importing modules. */
export const PinSlotContext = createContext<ReactNode>(null)

const destinations = [
  { to: '/', label: '首頁', icon: 'home' },
  { to: '/notifications', label: '收件匣', icon: 'bell' },
  { to: '/explore', label: '探索', icon: 'globe' },
  { to: '/profile', label: '我的', icon: 'user' },
] as const

function Navigation({ mobile = false }: { mobile?: boolean }) {
  return (
    <nav
      aria-label={mobile ? '行動主導航' : '桌面主導航'}
      className={mobile ? 'grid grid-cols-4 gap-1' : 'grid gap-1.5'}
    >
      {destinations.map(({ to, label, icon }) => (
        <Button
          key={to}
          variant="ghost"
          nativeButton={false}
          role="link"
          render={
            <Link
              to={to}
              activeOptions={{ exact: to !== '/profile', includeSearch: false }}
              activeProps={{ 'aria-current': 'page' }}
            />
          }
          className={
            mobile
              ? 'group h-13 w-full flex-col gap-0.5 rounded-xl text-xs font-medium text-muted-foreground hover:bg-transparent data-[status=active]:bg-transparent data-[status=active]:text-foreground'
              : 'h-10 w-full justify-start gap-2.5 px-3 text-muted-foreground data-[status=active]:bg-accent data-[status=active]:text-accent-foreground'
          }
        >
          {mobile ? (
            <>
              <span className="inline-flex h-7 w-14 items-center justify-center rounded-full transition-colors duration-150 group-data-[status=active]:bg-primary/18 group-data-[status=active]:text-primary">
                <Icon name={icon} className="size-4.5" />
              </span>
              <span className="whitespace-nowrap">{label}</span>
            </>
          ) : (
            <>
              <Icon name={icon} className="size-4" />
              <span className="whitespace-nowrap">{label}</span>
            </>
          )}
        </Button>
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
  authenticated,
  children,
}: {
  authenticated: boolean
  children: ReactNode
}) {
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
      {authenticated && (
        <aside className="sticky top-0 hidden h-dvh border-r border-border bg-sidebar p-4 text-sidebar-foreground md:block">
          <Link
            to="/"
            className="mb-6 block px-3 text-base font-semibold tracking-tight whitespace-nowrap"
          >
            工作區
          </Link>
          <Navigation />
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
        <div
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
          {children}
        </div>
      </div>
      {authenticated && (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-card/95 px-2 pt-1 pb-[calc(0.25rem+env(safe-area-inset-bottom,0px))] backdrop-blur-md md:hidden">
          <Navigation mobile />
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
  const pinSlot = useContext(PinSlotContext)

  return (
    <section className="min-w-0 bg-background text-foreground">
      <header className="sticky top-0 z-30 border-b border-border bg-background/90 px-4 py-2.5 backdrop-blur-md sm:px-6">
        <nav
          aria-label="頁面路徑"
          className="mx-auto flex min-h-7 max-w-5xl items-center gap-2 text-sm whitespace-nowrap"
        >
          <div className="flex flex-1 items-center gap-2 overflow-x-auto">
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
          {!router.state.location.pathname.startsWith('/profile/') && (
            <>
              {' '}
              {pinSlot}
              <Tools
                topic={
                  router.state.location.pathname.includes('/projects/')
                    ? '專案風險'
                    : router.state.location.pathname.startsWith('/enterprises/')
                      ? '企業審批'
                      : router.state.location.pathname.includes('/issues')
                        ? '議題分析'
                        : router.state.location.pathname.includes('/discussions')
                          ? '討論摘要'
                          : router.state.location.pathname.includes('/actions')
                            ? '自動化流程'
                            : router.state.location.pathname === '/notifications'
                              ? '整理通知'
                              : '工作規劃'
                }
              />
            </>
          )}
        </nav>
      </header>
      <div className="mx-auto grid max-w-5xl min-w-0 gap-4 px-4 py-4 sm:gap-5 sm:p-6">
        {loading && <p className="text-sm text-muted-foreground">載入中…</p>}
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
