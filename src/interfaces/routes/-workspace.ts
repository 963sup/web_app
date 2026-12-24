import { useCallback, useEffect, useRef, useState } from 'react'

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
