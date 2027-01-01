import { QueryClient, useQuery, useQueryClient } from '@tanstack/react-query'
import { useLocation } from '@tanstack/react-router'
import { useCallback } from 'react'

export function workspaceLoadError(error: Error | null) {
  const status = error?.cause
  if (status === 401 || status === 403) return '無法載入此頁面，請確認登入帳號與存取權限。'
  if (status === 429) return '請求過於頻繁，請稍後再試。'
  if (typeof status === 'number' && status >= 500) return '服務暫時無法使用，請稍後重試。'
  return '無法載入此頁面，請確認網路連線與網址。'
}

const workspaceQueryRootKey = ['workspace'] as const

function workspaceQueryKey(key: string) {
  return [...workspaceQueryRootKey, ...key.split(':')] as const
}

/** Creates an isolated TanStack QueryClient with defaults tuned for auth-gated workspace reads. */
export function createWorkspaceQueryClient() {
  return new QueryClient({
    defaultOptions: {
      mutations: { retry: false },
      queries: {
        retry: false,
        staleTime: 0,
        gcTime: 0,
        refetchOnWindowFocus: true,
      },
    },
  })
}

export function useWorkspace<T>(key: string, loader: () => Promise<T>, enabled = true) {
  const invalidate = useInvalidateWorkspace()
  const query = useQuery<T>({
    queryKey: workspaceQueryKey(key),
    queryFn: loader,
    enabled: enabled && typeof window !== 'undefined',
  })
  const reload = useCallback(() => invalidate(key), [invalidate, key])

  if (!enabled) return { data: null, loading: false, error: '', reload }
  return {
    data: query.isError ? null : (query.data ?? null),
    loading: query.isPending,
    error: query.isError ? workspaceLoadError(query.error) : '',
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
  function refresh(list: string, detailOnly = false) {
    invalidate(key)
    if (!detailOnly) {
      invalidate(list)
      invalidate('explore')
      void client.invalidateQueries({ queryKey: ['my-work'] })
    }
  }
  return { ...result, read: loaded ? read : undefined, invalidate, refresh }
}
