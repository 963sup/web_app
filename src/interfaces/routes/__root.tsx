import {
  HeadContent,
  Link,
  Outlet,
  Scripts,
  createRootRoute,
  useRouter,
} from '@tanstack/react-router'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import '../styles/globals.css'

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      { title: 'web_app' },
    ],
  }),
  notFoundComponent: NotFound,
  component: Root,
})

function NotFound() {
  return (
    <main className="grid min-h-screen place-items-center bg-background p-6 text-foreground">
      <div className="grid justify-items-center gap-3 text-center">
        <p className="text-lg font-semibold">找不到此頁面</p>
        <Link
          to="/"
          className="rounded bg-primary px-4 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/80"
        >
          返回首頁
        </Link>
      </div>
    </main>
  )
}

function Root() {
  return (
    <html lang="zh-TW" className="dark">
      <head>
        <HeadContent />
      </head>
      <body>
        <Outlet />
        <Scripts />
      </body>
    </html>
  )
}

type Crumb = { label: string; to?: string }

export function Shell({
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
    <main className="min-h-screen bg-background text-foreground">
      <header className="border-b border-border bg-card/80 px-5 py-3">
        <nav className="mx-auto flex max-w-4xl flex-wrap items-center gap-2 text-sm">
          <Link to="/" className="font-semibold text-foreground hover:underline">
            首頁
          </Link>
          {crumbs.map((c, i) => {
            const safeHref = c.to && c.to.startsWith('/') && !c.to.startsWith('//') ? c.to : null
            return (
              <span key={c.label + i} className="flex items-center gap-2">
                <span className="text-muted-foreground">/</span>
                {safeHref ? (
                  <a
                    href={safeHref}
                    onClick={(e) => {
                      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return
                      e.preventDefault()
                      void router.navigate({ href: safeHref })
                    }}
                    className="text-foreground hover:underline"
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
      <div className="mx-auto grid max-w-4xl gap-5 p-5">
        {loading && <p className="text-sm text-muted-foreground">載入中…</p>}
        {error && (
          <p
            role="alert"
            className="rounded-lg border border-amber-500/40 bg-amber-950/40 p-3 text-sm text-amber-200"
          >
            {error}
          </p>
        )}
        {!loading && !error && children}
      </div>
    </main>
  )
}

export function useWorkspace<T>(key: string, loader: () => Promise<T>) {
  const [tick, setTick] = useState(0)
  const [result, setResult] = useState<{
    key: string
    tick: number
    data: T | null
    error: string
  } | null>(null)
  const loaderRef = useRef(loader)
  loaderRef.current = loader
  const reload = useCallback(() => setTick((n) => n + 1), [])
  useEffect(() => {
    let alive = true
    loaderRef
      .current()
      .then((data) => {
        if (alive) setResult({ key, tick, data, error: '' })
      })
      .catch(() => {
        if (alive)
          setResult({
            key,
            tick,
            data: null,
            error: '無法載入此頁面，請確認登入狀態、網址與存取權限。',
          })
      })
    return () => {
      alive = false
    }
  }, [key, tick])
  const current = result?.key === key && result.tick === tick ? result : null
  return { data: current?.data ?? null, loading: !current, error: current?.error ?? '', reload }
}
