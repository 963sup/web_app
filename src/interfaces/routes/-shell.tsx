import { Button } from '@/interfaces/shadcn/button'
import { Icon } from '@/interfaces/shadcn/icon'
import { Link, useRouter } from '@tanstack/react-router'
import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { clearIdentityCache, peekIdentitySession, sendIdentity } from '../web/identity-login'

const destinations = [
  { to: '/', label: '首頁', icon: 'home' },
  { to: '/notifications', label: '通知', icon: 'bell' },
  { to: '/profile', label: '我的', icon: 'user' },
] as const

function Navigation({ mobile = false }: { mobile?: boolean }) {
  return (
    <nav
      aria-label={mobile ? '行動主導航' : '桌面主導航'}
      className={mobile ? 'grid grid-cols-3 gap-1' : 'grid gap-1.5'}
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
              activeOptions={{ exact: true }}
              activeProps={{ 'aria-current': 'page' }}
            />
          }
          className={
            mobile
              ? 'group h-14 w-full flex-col gap-1 rounded-xl text-[11px] font-medium text-muted-foreground hover:bg-transparent data-[status=active]:bg-transparent data-[status=active]:text-foreground'
              : 'h-10 w-full justify-start gap-2.5 px-3 text-muted-foreground data-[status=active]:bg-accent data-[status=active]:text-accent-foreground'
          }
        >
          {mobile ? (
            <>
              <span className="inline-flex h-7 w-14 items-center justify-center rounded-full transition-colors group-data-[status=active]:bg-primary/15 group-data-[status=active]:text-primary">
                <Icon name={icon} className="size-4.5" />
              </span>
              <span>{label}</span>
            </>
          ) : (
            <>
              <Icon name={icon} className="size-4" />
              <span>{label}</span>
            </>
          )}
        </Button>
      ))}
    </nav>
  )
}

export function AppShell({ children }: { children: ReactNode }) {
  const [authenticated, setAuthenticated] = useState(() => !!peekIdentitySession()?.userId)
  useEffect(() => {
    let alive = true
    const refresh = (clear = false) => {
      if (clear) clearIdentityCache()
      void sendIdentity('current')
        .then((account) => {
          if (alive) setAuthenticated(!!account?.userId)
        })
        .catch(() => {
          if (alive) setAuthenticated(false)
        })
    }
    refresh()
    const onChanged = () => refresh(true)
    window.addEventListener('identity-session-changed', onChanged)
    return () => {
      alive = false
      window.removeEventListener('identity-session-changed', onChanged)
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
            ? 'min-w-0 pb-[calc(4.75rem+env(safe-area-inset-bottom,0px))] md:pb-0'
            : 'min-w-0'
        }
      >
        {children}
      </div>
      {authenticated && (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-background/95 px-3 pt-1 pb-[calc(0.25rem+env(safe-area-inset-bottom,0px))] backdrop-blur md:hidden">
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
