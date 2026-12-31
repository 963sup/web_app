import { QueryClient, useQuery, useQueryClient } from '@tanstack/react-query'
import { useLocation } from '@tanstack/react-router'
import { callWorkspace } from '../web/workspace-api'
import { useCallback, useEffect, useRef, useState } from 'react'

const workspaceQueryRootKey = ['workspace'] as const

function workspaceQueryKey(key: string) {
  return [...workspaceQueryRootKey, ...key.split(':')] as const
}

/** Creates an isolated TanStack QueryClient with defaults tuned for auth-gated workspace reads. */
export function createWorkspaceQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        retry: false,
        staleTime: 30_000,
        gcTime: 5 * 60_000,
        refetchOnWindowFocus: false,
      },
    },
  })
}

export function useWorkspace<T>(key: string, loader: () => Promise<T>, enabled = true) {
  const queryClient = useQueryClient()
  const isBrowser = typeof window !== 'undefined'
  const query = useQuery<T>({
    queryKey: workspaceQueryKey(key),
    queryFn: loader,
    enabled: enabled && isBrowser,
  })
  const reload = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: workspaceQueryKey(key) })
  }, [key, queryClient])

  if (!enabled) return { data: null, loading: false, error: '', reload }
  return {
    data: query.data ?? null,
    loading: query.isPending,
    error: query.isError ? '無法載入此頁面，請確認登入狀態、網址與存取權限。' : '',
    reload,
  }
}

export function useInvalidateWorkspace() {
  const queryClient = useQueryClient()
  return useCallback(
    (prefix?: string) => {
      void queryClient.invalidateQueries({
        queryKey: prefix ? workspaceQueryKey(prefix) : workspaceQueryRootKey,
      })
    },
    [queryClient],
  )
}

type OrgEntry = { org: string; role: string }

export type HomeSummary<TRepo = unknown, TProfile = unknown> = {
  profile?: TProfile
  feedback?: { owner: string; repo: string }
  unreadNotifications: number
  userId: string
  handle: string | null
  organizations: Array<OrgEntry>
  personalRepos: Array<TRepo>
  sharedRepos: Array<TRepo>
  personalProjects: Array<{ number: number; title: string; closed: boolean }>
  enterprises: Array<string>
}

export function useThread<T>(
  key: string,
  number: string,
  load: () => Promise<T>,
  getNumber: (data: T) => number,
) {
  const read = useLocation({ select: (l) => l.state.inboxRead })
  const result = useWorkspace(key + (read?.event ? ':' + read.event : ''), load)
  const loaded = !!result.data && !result.error && getNumber(result.data) === Number(number)
  const invalidate = useInvalidateWorkspace()
  const client = useQueryClient()
  const sent = useRef('')
  const [readError, setReadError] = useState(false)
  useEffect(() => {
    if (!read?.event || !read.id || !loaded || sent.current === read.event) return
    sent.current = read.event
    setReadError(false)
    void callWorkspace({
      op: 'notification',
      action: 'markRead',
      id: read.id,
      expectedEvent: read.event,
    })
      .catch(() => setReadError(true))
      .finally(() => {
        invalidate('inbox')
        invalidate('home')
      })
  }, [read, loaded, invalidate])

  function refresh(list: string, detailOnly = false) {
    invalidate(key)
    if (!detailOnly) {
      invalidate(list)
      invalidate('explore')
      void client.invalidateQueries({ queryKey: ['my-work'] })
    }
  }
  return { ...result, readError, refresh }
}
