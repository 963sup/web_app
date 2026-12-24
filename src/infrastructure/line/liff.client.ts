type ProofResult =
  | { status: 'proof'; credential: string }
  | { status: 'redirect' }
  | { status: 'error'; code: 'missing_config' | 'expired_or_used' | 'auth_failed' }

const FRESH_WINDOW_MS = 270000
let initializedLiffId: string | null = null
let initPromise: Promise<void> | null = null

export async function line(used?: ReadonlySet<string>): Promise<ProofResult> {
  const liffId = import.meta.env.VITE_LIFF_ID?.trim()
  if (!liffId) return { status: 'error', code: 'missing_config' }
  try {
    const { default: liff } = await import('@line/liff')
    if (initializedLiffId !== liffId || !initPromise) {
      initializedLiffId = liffId
      initPromise = liff.init({ liffId }).catch((error: unknown) => {
        initializedLiffId = null
        initPromise = null
        throw error
      })
    }
    await initPromise
    if (!liff.isLoggedIn()) {
      liff.login({ redirectUri: location.href })
      return { status: 'redirect' }
    }
    const token = liff.getIDToken()
    const decoded = liff.getDecodedIDToken()
    const now = Date.now()
    const stale =
      !token ||
      Boolean(used?.has(token)) ||
      (typeof decoded?.exp === 'number' && decoded.exp * 1000 <= now) ||
      (typeof decoded?.iat === 'number' && now - decoded.iat * 1000 >= FRESH_WINDOW_MS)
    if (stale) {
      if (!liff.isInClient()) {
        liff.logout()
        liff.login({ redirectUri: location.href })
        return { status: 'redirect' }
      }
      return { status: 'error', code: 'expired_or_used' }
    }
    return { status: 'proof', credential: token }
  } catch {
    return { status: 'error', code: 'auth_failed' }
  }
}
