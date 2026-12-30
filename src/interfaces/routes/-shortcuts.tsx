import { useLocation, useRouter } from '@tanstack/react-router'
import { createContext, useContext, useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { Button } from '../shadcn/button'
import { Icon } from '../shadcn/icon'

type Place = { href: string; label: string }
type Library = {
  current: Place | null
  pins: Array<Place>
  recent: Array<Place>
  toggle: (place: Place) => void
  clear: () => void
}
const Context = createContext<Library | null>(null)
function place(path: string, search: string): Place | null {
  if (
    !/^\/[A-Za-z0-9._/-]*$/.test(path) ||
    path.includes('//') ||
    path.includes('..') ||
    path === '/ai' ||
    path.startsWith('/api/')
  )
    return null
  const input = new URLSearchParams(search)
  const params = new URLSearchParams()
  for (const key of [
    'q',
    'term',
    'filter',
    'section',
    'search',
    'scope',
    'state',
    'repository',
    'label',
    'sort',
    'category',
    'author',
    'assignee',
    'answered',
    'locked',
  ]) {
    const v = input.get(key)
    if (v && v.length <= 100) params.set(key, v)
  }
  if (path === '/' && !params.has('section')) return null
  const description =
    path === '/explore'
      ? '探索'
      : path === '/notifications'
        ? '收件匣'
        : path === '/'
          ? '我的工作'
          : path === '/profile'
            ? '我的'
            : path.slice(1).replace(/[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}/gi, '使用者')
  return {
    href: path + (params.size ? '?' + params.toString() : ''),
    label: [description, ...params.values()].join(' · '),
  }
}
function read(key: string): Array<Place> {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(key) ?? '[]')
    if (!Array.isArray(raw)) return []
    return raw.slice(0, 20).flatMap((v: unknown) => {
      if (typeof v !== 'string' || !v.startsWith('/') || v.startsWith('//')) return []
      const url = new URL(v, location.origin)
      if (url.origin !== location.origin) return []
      const entry = place(url.pathname, url.search)
      return entry ? [entry] : []
    })
  } catch {
    return []
  }
}
export function Shortcuts({ user, children }: { user: string; children: ReactNode }) {
  const key = 'workspace:pins:' + user
  const { pathname, searchStr } = useLocation()
  const current = place(pathname, searchStr)
  const [pins, setPins] = useState(() => read(key))
  const [recent, setRecent] = useState<Array<Place>>([])
  const [warning, warn] = useState(false)
  useEffect(() => {
    const next = place(pathname, searchStr)
    if (next) setRecent((prev) => [next, ...prev.filter((x) => x.href !== next.href)].slice(0, 8))
  }, [pathname, searchStr])
  function toggle(entry: Place) {
    const next = pins.some((x) => x.href === entry.href)
      ? pins.filter((x) => x.href !== entry.href)
      : [entry, ...pins].slice(0, 20)
    setPins(next)
    try {
      localStorage.setItem(key, JSON.stringify(next.map((x) => x.href)))
      warn(false)
    } catch {
      warn(true)
    }
  }
  return (
    <Context.Provider value={{ pins, recent, current, toggle, clear: () => setRecent([]) }}>
      {warning && <p role="status">無法寫入此裝置，收藏僅保留至本次使用結束。</p>}
      {children}
    </Context.Provider>
  )
}
export function Pin() {
  const library = useContext(Context)
  if (!library?.current) return null
  const { current, pins, toggle } = library
  const active = pins.some((x) => x.href === current.href)
  const label = active ? '取消收藏' : current.href.includes('?') ? '儲存搜尋條件' : '收藏此頁'
  return (
    <Button
      size="icon"
      variant="ghost"
      className="size-11 shrink-0"
      aria-label={label}
      title={label}
      aria-pressed={active}
      onClick={() => toggle(current)}
    >
      <span aria-hidden="true" className="text-xl text-amber-500">
        {active ? '★' : '☆'}
      </span>
    </Button>
  )
}
export function QuickAccess() {
  const router = useRouter()
  const library = useContext(Context)
  if (!library) return null
  const { pins, recent, toggle, clear } = library
  return (
    <>
      {[pins, recent].map(
        (entries, i) =>
          entries.length > 0 && (
            <section key={i} className="min-w-0">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold">{i ? '最近瀏覽' : '我的收藏'}</h2>
                {i === 1 && (
                  <Button variant="ghost" size="sm" onClick={clear}>
                    清除紀錄
                  </Button>
                )}
              </div>
              <div className="mt-2 divide-y rounded-xl border bg-card">
                {entries.map((entry) => (
                  <div key={entry.href} className="flex items-center px-3">
                    <a
                      href={entry.href}
                      onClick={(e) => {
                        if (
                          e.button === 0 &&
                          !e.metaKey &&
                          !e.shiftKey &&
                          !e.ctrlKey &&
                          !e.altKey
                        ) {
                          e.preventDefault()
                          void router.navigate({ href: entry.href })
                        }
                      }}
                      className="flex min-h-12 min-w-0 flex-1 items-center gap-2 text-sm hover:underline"
                    >
                      <Icon name={i ? 'clock' : 'book'} className="size-4 shrink-0" />
                      <span className="truncate">{entry.label}</span>
                    </a>
                    {i === 0 && (
                      <Button
                        variant="ghost"
                        aria-label={'移除收藏 ' + entry.label}
                        onClick={() => toggle(entry)}
                      >
                        移除
                      </Button>
                    )}
                  </div>
                ))}
              </div>
            </section>
          ),
      )}
    </>
  )
}
