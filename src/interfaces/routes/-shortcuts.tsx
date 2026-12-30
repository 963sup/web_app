import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useLocation, useRouter } from '@tanstack/react-router'
import { createContext, useContext, useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { Button } from '../shadcn/button'
import { Icon } from '../shadcn/icon'

type Place = { href: string; label: string }
type Change = { action: 'add' | 'remove' | 'up' | 'down'; target: string }
type Library = {
  current: Place | null
  pins: Array<Place>
  recent: Array<Place>
  change: (entry: Place, action: Change['action']) => void
  active: boolean
  disabled: boolean
  clear: () => void
}
const Context = createContext<Library | null>(null)
const titles = new Map(
  Object.entries({
    repos: '儲存庫',
    repository: '儲存庫',
    issues: '議題',
    discussions: '討論',
    projects: '專案',
    teams: '團隊',
    members: '成員',
    settings: '設定',
    watchers: '追蹤通知者',
    followers: '粉絲',
    following: '追蹤中',
    attendance: '出勤',
    salaryBand: '薪資帶',
    compensation: '薪酬',
    settlement: '結算',
    audit: '稽核紀錄',
    orgs: '所屬組織',
    owners: '企業擁有者',
    policies: '治理政策',
    saved: '稍後處理',
    done: '已完成',
    all: '全部',
    unread: '未讀',
    account: '帳號',
    security: '帳號安全',
    notifications: '通知設定',
    appearance: '外觀與偏好',
  }),
)
function destination(path: string) {
  const [owner, repo, area, number] = path
    .slice(1)
    .replace(/[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}/gi, '使用者')
    .split('/')
  if (!owner) return '我的工作'
  if (owner === 'enterprises') return repo ? '企業 · ' + repo : '企業'
  if (owner === 'organizations') return '組織'
  if (owner === 'explore') return '探索'
  if (owner === 'notifications') return '收件匣'
  if (owner === 'profile') return titles.get(area || repo) || '我的'
  if (!repo) return owner
  if ((owner === 'orgs' || owner === 'users') && number)
    return [repo, area === 'teams' ? '團隊 ' + number : '專案 #' + number].join(' · ')
  const resource = owner + '/' + repo
  return area
    ? resource + ' · ' + (titles.get(area) ?? area) + (number ? ' #' + number : '')
    : resource
}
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
  const description = destination(path)
  const details = Array.from(params, ([key, v]) =>
    key === 'section' || key === 'filter' ? (titles.get(v) ?? v) : v,
  )
  return {
    href: path + (params.size ? '?' + params.toString() : ''),
    label: [description, ...details].join(' · '),
  }
}

function decodePins(result: { pins: Array<string> }): Array<Place> {
  if (!Array.isArray(result.pins)) throw Error('Invalid favorites')
  return result.pins.map((href) => {
    const url = new URL(href, location.origin)
    const entry = place(url.pathname, url.search)
    if (!entry || url.origin !== location.origin) throw Error('Invalid favorite')
    return { ...entry, href }
  })
}
export function Shortcuts({
  user,
  children,
  request,
}: {
  user: string
  children: ReactNode
  request: (action: Change['action'] | 'list', target?: string) => Promise<{ pins: Array<string> }>
}) {
  const { pathname, searchStr } = useLocation()
  const current = place(pathname, searchStr)
  const [recent, setRecent] = useState<Array<Place>>([])
  const client = useQueryClient()
  const queryKey = ['favorites', user]
  const mutation = useMutation({
    networkMode: 'always',
    mutationFn: async ({ action, target }: Change) => decodePins(await request(action, target)),
    onMutate: async () => {
      await client.cancelQueries({ queryKey })
    },
    onSuccess: (data) => {
      client.setQueryData(queryKey, data)
    },
    onError: () => {
      void client.invalidateQueries({ queryKey })
    },
  })
  const query = useQuery({
    queryKey,
    queryFn: async () => decodePins(await request('list')),
    enabled: !mutation.isPending && (pathname === '/' || current !== null),
    gcTime: 0,
    refetchOnMount: 'always',
    refetchOnReconnect: 'always',
    refetchOnWindowFocus: 'always',
  })
  const saved = query.data ?? []
  const pending = mutation.isPending ? mutation.variables : null
  const pins =
    pending?.action === 'remove' ? saved.filter((item) => item.href !== pending.target) : saved
  const active =
    (pending?.action === 'add' && pending.target === current?.href) ||
    pins.some((item) => item.href === current?.href)
  const disabled = !query.data || mutation.isPending || query.isError
  function change(entry: Place, action: Change['action']) {
    if (!disabled) mutation.mutate({ action, target: entry.href })
  }
  useEffect(() => {
    const next = place(pathname, searchStr)
    if (next) setRecent((prev) => [next, ...prev.filter((x) => x.href !== next.href)].slice(0, 8))
  }, [pathname, searchStr])
  return (
    <Context.Provider
      value={{ pins, recent, current, active, change, disabled, clear: () => setRecent([]) }}
    >
      {children}
      {(mutation.isError || query.isError) && (
        <div
          role="alert"
          className="fixed inset-x-3 bottom-20 z-50 mx-auto flex max-w-md items-center justify-between rounded-xl border bg-popover p-3 text-sm shadow-lg"
        >
          {query.isError ? '無法讀取收藏。' : '收藏變更失敗，已還原。請確認連線與收藏數量。'}
          <Button
            variant="ghost"
            onClick={() => {
              mutation.reset()
              if (query.isError) void query.refetch()
            }}
          >
            {query.isError ? '重試' : '關閉'}
          </Button>
        </div>
      )}
    </Context.Provider>
  )
}
export function Pin() {
  const library = useContext(Context)
  if (!library?.current) return null
  const { current, active, change } = library
  const label = active ? '取消收藏' : current.href.includes('?') ? '儲存搜尋條件' : '收藏此頁'
  return (
    <Button
      size="icon"
      variant="ghost"
      className="size-11 shrink-0"
      aria-label={label}
      title={label}
      disabled={library.disabled}
      aria-pressed={active}
      onClick={() => change(current, active ? 'remove' : 'add')}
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
  const [editing, edit] = useState(false)
  if (!library) return null
  const { pins, recent, change, clear } = library
  return (
    <>
      {[pins, recent].map(
        (entries, i) =>
          entries.length > 0 && (
            <section key={i} className="min-w-0">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold">{i ? '最近瀏覽' : '我的收藏'}</h2>
                {i === 0 && (
                  <Button variant="ghost" className="min-h-11" onClick={() => edit(!editing)}>
                    {editing ? '完成' : '編輯收藏'}
                  </Button>
                )}
                {i === 1 && (
                  <Button variant="ghost" size="sm" onClick={clear}>
                    清除紀錄
                  </Button>
                )}
              </div>
              <div className="mt-2 divide-y rounded-xl border bg-card">
                {entries.map((entry, index) => (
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
                    {i === 0 && editing && (
                      <>
                        <Button
                          size="icon"
                          variant="ghost"
                          className="size-11"
                          aria-label={'上移 ' + entry.label}
                          disabled={library.disabled || index === 0}
                          onClick={() => change(entry, 'up')}
                        >
                          ↑
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          className="size-11"
                          aria-label={'下移 ' + entry.label}
                          disabled={library.disabled || index === entries.length - 1}
                          onClick={() => change(entry, 'down')}
                        >
                          ↓
                        </Button>
                        <Button
                          variant="ghost"
                          disabled={library.disabled}
                          className="min-h-11"
                          aria-label={'移除收藏 ' + entry.label}
                          onClick={() => change(entry, 'remove')}
                        >
                          移除
                        </Button>
                      </>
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
