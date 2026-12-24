import { Link, useRouter } from '@tanstack/react-router'
import type { ReactNode } from 'react'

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
    <main className="min-h-screen bg-slate-950 text-slate-100">
      <header className="border-b border-slate-800 bg-slate-900/80 px-5 py-3">
        <nav className="mx-auto flex max-w-4xl flex-wrap items-center gap-2 text-sm">
          <Link to="/" className="font-semibold text-white hover:underline">
            首頁
          </Link>
          {crumbs.map((c, i) => {
            const safeHref = c.to && c.to.startsWith('/') && !c.to.startsWith('//') ? c.to : null
            return (
              <span key={c.label + i} className="flex items-center gap-2">
                <span className="text-slate-600">/</span>
                {safeHref ? (
                  <a
                    href={safeHref}
                    onClick={(e) => {
                      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return
                      e.preventDefault()
                      void router.navigate({ href: safeHref })
                    }}
                    className="text-slate-200 hover:underline"
                  >
                    {c.label}
                  </a>
                ) : (
                  <span className="font-medium text-white">{c.label}</span>
                )}
              </span>
            )
          })}
        </nav>
      </header>
      <div className="mx-auto grid max-w-4xl gap-5 p-5">
        {loading && <p className="text-sm text-slate-400">載入中…</p>}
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
