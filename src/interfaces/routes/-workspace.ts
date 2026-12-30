import { QueryClient, useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback } from 'react'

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

export type HomeSummary = {
  unreadNotifications: number
  userId: string
  handle: string | null
  organizations: Array<OrgEntry>
  personalRepos: Array<{ owner: string; name: string; permission: string }>
  sharedRepos: Array<{ owner: string; name: string; permission: string }>
  personalProjects: Array<{ number: number; title: string; closed: boolean }>
  enterprises: Array<string>
}
