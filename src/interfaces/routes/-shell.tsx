import { Button } from '@/interfaces/shadcn/button'
import { Link, useRouter } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { postIdentity } from '../web/workspace-api'

const destinations = [
  { to: '/', label: '首頁' },
  { to: '/notifications', label: '通知' },
  { to: '/profile', label: '我的' },
] as const

function Navigation({ mobile = false }: { mobile?: boolean }) {
  return (
    <nav
      aria-label={mobile ? '行動主導航' : '桌面主導航'}
      className={mobile ? 'grid grid-cols-3 gap-2' : 'grid gap-2'}
    >
      {destinations.map(({ to, label }) => (
        <Button
          key={to}
          variant="ghost"
          nativeButton={false}
          role="link"
          render={
            <Link
              to={to}
              activeOptions={{ exact: true }}
              activeProps={{ 'aria-current': 'page' }}
            />
          }
          className={
            mobile
              ? 'h-12 w-full flex-col gap-0.5 text-xs data-[status=active]:bg-accent data-[status=active]:text-accent-foreground'
              : 'h-10 w-full justify-start data-[status=active]:bg-accent data-[status=active]:text-accent-foreground'
          }
        >
          {label}
        </Button>
      ))}
    </nav>
  )
}

export function AppShell({ children }: { children: ReactNode }) {
  const [authenticated, setAuthenticated] = useState(false)
  useEffect(() => {
    let alive = true
    const refresh = () => {
      void postIdentity<{ userId: string } | null>({ action: 'current' })
        .then((account) => {
          if (alive) setAuthenticated(!!account?.userId)
        })
        .catch(() => {
          if (alive) setAuthenticated(false)
        })
    }
    refresh()
    window.addEventListener('identity-session-changed', refresh)
    return () => {
      alive = false
      window.removeEventListener('identity-session-changed', refresh)
    }
  }, [])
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
            ? 'min-w-0 pb-[calc(4.5rem+env(safe-area-inset-bottom,0px))] md:pb-0'
            : 'min-w-0'
        }
      >
        {children}
      </div>
      {authenticated && (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-background/95 px-4 pt-1.5 pb-[calc(0.375rem+env(safe-area-inset-bottom,0px))] backdrop-blur md:hidden">
          <Navigation mobile />
        </div>
      )}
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

  return (
    <section className="min-w-0 bg-background text-foreground">
      <header className="sticky top-0 z-30 border-b border-border bg-background/95 px-4 py-3 backdrop-blur sm:px-6">
        <nav
          aria-label="頁面路徑"
          className="mx-auto flex max-w-5xl flex-wrap items-center gap-2 text-sm"
        >
          <Link
            to="/"
            className="font-medium text-muted-foreground transition-colors hover:text-foreground"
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
                      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return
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
        </nav>
      </header>
      <div className="mx-auto grid max-w-5xl min-w-0 gap-5 p-4 sm:p-6">
        {loading && <p className="text-sm text-muted-foreground">載入中…</p>}
        {error && (
          <p
            role="alert"
            className="rounded-lg border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive"
          >
            {error}
          </p>
        )}
        {!loading && !error && children}
      </div>
    </section>
  )
}
