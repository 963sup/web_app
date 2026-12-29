import { useCallback, useEffect, useRef, useState } from 'react'

const workspaceCache = new Map<string, unknown>()
const pendingWorkspace = new Map<string, Promise<unknown>>()
let cacheEpoch = 0
let cacheListenerBound = false

function bindCacheInvalidation() {
  if (cacheListenerBound || typeof window === 'undefined') return
  cacheListenerBound = true
  window.addEventListener('identity-session-changed', () => {
    cacheEpoch += 1
    workspaceCache.clear()
    pendingWorkspace.clear()
  })
}

export function useWorkspace<T>(key: string, loader: () => Promise<T>, enabled = true) {
  bindCacheInvalidation()
  const [tick, setTick] = useState(0)
  const [state, setState] = useState<{
    key: string
    data: T | null
    loaded: boolean
    error: string
  }>(() => {
    const cached =
      enabled && typeof window !== 'undefined' && workspaceCache.has(key)
        ? (workspaceCache.get(key) as T)
        : null
    return { key, data: cached, loaded: cached !== null, error: '' }
  })
  const loaderRef = useRef(loader)
  loaderRef.current = loader
  const reload = useCallback(() => setTick((n) => n + 1), [])

  useEffect(() => {
    if (!enabled) return
    let alive = true
    const isBrowser = typeof window !== 'undefined'
    const cached = isBrowser && workspaceCache.has(key) ? (workspaceCache.get(key) as T) : null
    setState((prev) =>
      prev.key === key
        ? { ...prev, error: '' }
        : { key, data: cached, loaded: cached !== null, error: '' },
    )
    const inflight =
      tick === 0 && isBrowser ? (pendingWorkspace.get(key) as Promise<T> | undefined) : undefined
    const request =
      inflight ??
      (() => {
        const epoch = cacheEpoch
        const next = loaderRef.current()
        if (isBrowser) {
          pendingWorkspace.set(key, next)
          void next
            .then((data) => {
              if (cacheEpoch === epoch) workspaceCache.set(key, data)
            })
            .catch(() => {})
            .finally(() => {
              if (pendingWorkspace.get(key) === next) pendingWorkspace.delete(key)
            })
        }
        return next
      })()
    request
      .then((data) => {
        if (alive) setState({ key, data, loaded: true, error: '' })
      })
      .catch(() => {
        if (alive)
          setState((prev) => ({
            key,
            data: prev.key === key ? prev.data : null,
            loaded: true,
            error: '無法載入此頁面，請確認登入狀態、網址與存取權限。',
          }))
      })
    return () => {
      alive = false
    }
  }, [key, tick, enabled])

  if (!enabled) return { data: null, loading: false, error: '', reload }
  const cached =
    state.key !== key && typeof window !== 'undefined' && workspaceCache.has(key)
      ? (workspaceCache.get(key) as T)
      : null
  const data = state.key === key ? state.data : cached
  const loaded = state.key === key ? state.loaded : cached !== null
  const error = state.key === key ? state.error : ''
  return { data, loading: !loaded, error, reload }
}
