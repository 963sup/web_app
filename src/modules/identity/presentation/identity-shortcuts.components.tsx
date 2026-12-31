import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useLocation, useRouter } from '@tanstack/react-router'
import { createContext, useContext, useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { Button } from '@/interfaces/shadcn/button'
import { Icon } from '@/interfaces/shadcn/icon'

type Place = { href: string; label: string }
type Change = { action: 'add' | 'remove' | 'up' | 'down'; target: string; adjacent?: string }
type Library = {
  current: Place | null
  pins: Array<Place>
  recent: Array<Place>
  change: (entry: Place, action: Change['action'], adjacent?: string) => void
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
    actions: '自動化流程',
    milestones: '里程碑',
    labels: '標籤',
    teams: '團隊',
    members: '成員',
    settings: '設定',
    watchers: '追蹤通知者',
    followers: '粉絲',
    following: '追蹤中',
    attendance: '出勤',
    proposePolicy: '提出薪資政策',
    decidePolicy: '審核薪資政策',
    compensation: '薪酬',
    settlement: '結算',
    audit: '稽核紀錄',
    orgs: '所屬組織',
    owners: '企業擁有者',
    policies: '治理政策',
    assigned: '指派給我',
    created: '我建立的',
    open: '開啟中',
    closed: '已關閉',
    focused: '焦點',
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
    ['section', 'filter', 'scope', 'state'].includes(key) ? (titles.get(v) ?? v) : v,
  )
  return {
    href: path + (params.size ? '?' + params.toString() : ''),
    label: [description, ...details].join(' · '),
  }
}

function mobilePin({ href }: Place) {
  const [path, query] = href.split('?')
  if (!query)
    return /^\/(?!profile\/|enterprises\/|orgs\/|users\/|organizations\/|api\/)[^/]+\/[^/]+$/.test(
      path,
    )
  if (path !== '/') return false
  const params = new URLSearchParams(query)
  const section = params.get('section')
  if (section !== 'issues' && section !== 'discussions') return false
  const filters =
    section === 'issues' ? ['state', 'label', 'assignee'] : ['category', 'answered', 'locked']
  return (
    params.getAll('section').length === 1 &&
    params.size > 1 &&
    [...params.keys()].every((key) =>
      ['section', 'repository', 'search', 'scope', 'author', 'sort', ...filters].includes(key),
    )
  )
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

/** Provides owner-synced shortcut pins and session recent-visit state owned by Identity. */
export function Shortcuts({
  user,
  desktop,
  children,
  request,
}: {
  user: string
  desktop: boolean
  children: ReactNode
  request: (
    action: Change['action'] | 'list',
    target?: string,
    adjacent?: string,
  ) => Promise<{ pins: Array<string> }>
}) {
  const { pathname, searchStr } = useLocation()
  const entryNow = place(pathname, searchStr)
  const current = entryNow && (desktop || mobilePin(entryNow)) ? entryNow : null
  const [recent, setRecent] = useState<Array<Place>>([])
  const client = useQueryClient()
  const queryKey = ['favorites', user]
  const mutation = useMutation({
    networkMode: 'always',
    mutationFn: async ({ action, target, adjacent }: Change) =>
      decodePins(await request(action, target, adjacent)),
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
  const saved = desktop ? (query.data ?? []) : (query.data ?? []).filter(mobilePin)
  const pending = mutation.isPending ? mutation.variables : null
  const pins =
    pending?.action === 'remove' ? saved.filter((item) => item.href !== pending.target) : saved
  const active =
    (pending?.action === 'add' && pending.target === current?.href) ||
    pins.some((item) => item.href === current?.href)
  const disabled = !query.data || mutation.isPending || query.isError

  function change(entry: Place, action: Change['action'], adjacent?: string) {
    if (!disabled) mutation.mutate({ action, target: entry.href, adjacent })
  }

  useEffect(() => {
    const next = place(pathname, searchStr)
    if (next && next.href !== '/explore')
      setRecent((prev) => [next, ...prev.filter((x) => x.href !== next.href)].slice(0, 8))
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

const isShortcut = (entry: Place) => /[?&](?!section=)[a-z]+=/i.test(entry.href)

/** Pin/unpin toggle button for the current route or saved filter shortcut. */
export function Pin() {
  const library = useContext(Context)
  if (!library?.current) return null
  const { current, active, change } = library
  const label = active ? '取消收藏' : isShortcut(current) ? '儲存搜尋條件' : '收藏此頁'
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

/** Renders the user's synced pins, saved filter shortcuts, or recent visit history. */
export function QuickAccess({ list = 'pins' }: { list?: 'pins' | 'recent' | 'shortcuts' }) {
  const router = useRouter()
  const library = useContext(Context)
  const [editing, edit] = useState(false)
  if (!library) return null
  const { change, clear } = library
  const shortcuts = list === 'shortcuts'
  const entries =
    list === 'recent'
      ? library.recent
      : library.pins.filter((entry) => isShortcut(entry) === shortcuts)
  if (!entries.length) return null
  const history = list === 'recent'
  return (
    <section
      aria-label={history ? '最近瀏覽' : shortcuts ? '捷徑' : '我的收藏'}
      className="min-w-0"
    >
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold">
          {history ? '最近瀏覽' : shortcuts ? '捷徑' : '我的收藏'}
        </h2>
        {!history && (
          <Button variant="ghost" className="min-h-11" onClick={() => edit(!editing)}>
            {editing ? '完成' : shortcuts ? '編輯捷徑' : '編輯收藏'}
          </Button>
        )}
        {history && (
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
                if (e.button === 0 && !e.metaKey && !e.shiftKey && !e.ctrlKey && !e.altKey) {
                  e.preventDefault()
                  void router.navigate({ href: entry.href })
                }
              }}
              className="flex min-h-12 min-w-0 flex-1 items-center gap-2 text-sm hover:underline"
            >
              <Icon name={history ? 'clock' : 'book'} className="size-4 shrink-0" />
              <span className="truncate">{entry.label}</span>
            </a>
            {!history && editing && (
              <>
                <Button
                  size="icon"
                  variant="ghost"
                  className="size-11"
                  aria-label={'上移 ' + entry.label}
                  disabled={library.disabled || index === 0}
                  onClick={() => change(entry, 'up', entries[index - 1]?.href)}
                >
                  ↑
                </Button>
                <Button
                  size="icon"
                  variant="ghost"
                  className="size-11"
                  aria-label={'下移 ' + entry.label}
                  disabled={library.disabled || index === entries.length - 1}
                  onClick={() => change(entry, 'down', entries[index + 1]?.href)}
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
  )
}
