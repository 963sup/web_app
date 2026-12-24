import { useCallback, useEffect, useRef, useState } from 'react'

export function useWorkspace<T>(key: string, loader: () => Promise<T>) {
  const [data, setData] = useState<T | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [tick, setTick] = useState(0)
  const loaderRef = useRef(loader)
  loaderRef.current = loader

  const reload = useCallback(() => {
    setTick((n) => n + 1)
  }, [])

  useEffect(() => {
    let alive = true
    setLoading(true)
    setError('')
    loaderRef
      .current()
      .then((result) => {
        if (alive) setData(result)
      })
      .catch(() => {
        if (alive) {
          setData(null)
          setError('無法載入此頁面，請確認登入狀態、網址與存取權限。')
        }
      })
      .finally(() => {
        if (alive) setLoading(false)
      })
    return () => {
      alive = false
    }
  }, [key, tick])

  return { data, loading, error, reload }
}
