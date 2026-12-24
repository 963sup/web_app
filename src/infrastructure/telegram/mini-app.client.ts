type ProofResult =
  | { status: 'proof'; credential: string }
  | { status: 'error'; code: 'not_mini_app' | 'expired_or_used' }

type TelegramBridge = {
  Telegram?: {
    WebApp?: {
      initData?: string
    }
  }
}

const MAX_AGE_MS = 300000

export function telegram(used?: ReadonlySet<string>): ProofResult {
  const bridge = (globalThis as TelegramBridge).Telegram?.WebApp?.initData?.trim()
  const hashData = new URLSearchParams(location.hash.slice(1)).get('tgWebAppData')?.trim()
  const credential = bridge || hashData || ''
  if (!credential) return { status: 'error', code: 'not_mini_app' }
  const authDate = Number(new URLSearchParams(credential).get('auth_date')) * 1000
  if (
    Boolean(used?.has(credential)) ||
    (Number.isSafeInteger(authDate) && Date.now() - authDate >= MAX_AGE_MS)
  )
    return { status: 'error', code: 'expired_or_used' }
  return { status: 'proof', credential }
}
