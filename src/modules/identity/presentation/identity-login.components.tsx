import { Button } from '@/interfaces/shadcn/button'
import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'

const labels = { firebase: 'Google', line: 'LINE', telegram: 'Telegram' }
const clientErrors = {
  missing_config: '此登入入口尚未完成設定，請確認環境變數後重試。',
  invalid_config:
    'Firebase 前端設定有誤，請檢查 VITE_FIREBASE_API_KEY、VITE_FIREBASE_AUTH_DOMAIN 與 VITE_FIREBASE_PROJECT。',
  unauthorized_domain:
    '目前網域尚未加入 Firebase Authentication 的「授權網域（Authorized domains）」。',
  provider_disabled: 'Firebase Authentication 尚未啟用 Google 登入方式。',
  not_mini_app: '請從 Telegram 官方 Mini App 開啟此頁面登入。',
  expired_or_used: '登入憑證已使用或超過 5 分鐘時效，請關閉並重新開啟 Mini App 後再試。',
  popup_closed: '登入視窗已關閉或遭瀏覽器封鎖，請允許彈出視窗後重試。',
  network_error: '無法連線至外部驗證服務，請檢查網路或瀏覽器封鎖設定後重試。',
  iframe_blocked:
    '目前在內嵌框架或受限瀏覽器環境中無法完成 Google 登入，請改以獨立分頁開啟後重試。',
  auth_failed: '無法完成外部驗證，請確認入口與網域設定後重試。',
}

export type LoginProvider = keyof typeof labels
type LoginErrorCode = keyof typeof clientErrors
type LoginProofResult =
  | { status: 'proof'; credential: string }
  | { status: 'redirect' }
  | { status: 'error'; code: LoginErrorCode }
export type LoginProofLoader = (
  provider: LoginProvider,
  used?: ReadonlySet<string>,
) => Promise<LoginProofResult>

type Account = { userId: string; providers: Array<LoginProvider> }

export function Login({
  panel,
  loginProof,
  send,
}: {
  panel: (userId: string) => ReactNode
  loginProof: LoginProofLoader
  send: (action: string, provider?: LoginProvider, credential?: string) => Promise<Account | null>
}) {
  const [account, setAccount] = useState<Account | null>(null)
  const [busy, setBusy] = useState(true)
  const [message, setMessage] = useState('')
  const usedProofs = useRef<Set<string>>(new Set())

  async function complete(provider: LoginProvider, currentAccount: Account | null) {
    const proof = await loginProof(provider, usedProofs.current)
    if (provider === 'line') {
      const params = new URLSearchParams(location.search)
      if ((params.has('code') && params.has('state')) || params.has('liff.state'))
        history.replaceState(null, '', location.pathname)
    }
    if (proof.status === 'redirect') {
      setMessage('正在前往 LINE 登入…')
      return
    }
    if (proof.status === 'error') {
      setMessage(
        proof.code === 'unauthorized_domain'
          ? clientErrors.unauthorized_domain + '（' + location.hostname + '）'
          : clientErrors[proof.code],
      )
      return
    }
    await send(currentAccount ? 'bind' : 'login', provider, proof.credential)
    usedProofs.current.add(proof.credential)
    const view = await send('current')
    if (!view) throw Error('No session')
    setAccount(view)
    window.dispatchEvent(new Event('identity-session-changed'))
  }

  useEffect(() => {
    let alive = true
    const params = new URLSearchParams(location.search)
    const isLineCallback = (params.has('code') && params.has('state')) || params.has('liff.state')
    send('current')
      .then((value) => {
        if (!alive) return
        setAccount(value)
        if (isLineCallback && !value?.providers.includes('line'))
          return complete('line', value).catch(() => {
            if (alive) setMessage('未完成操作。請確認入口、帳號及登入時效後重試。')
          })
      })
      .catch(() => {
        if (alive) setMessage('目前無法確認登入狀態')
      })
      .finally(() => {
        if (alive) setBusy(false)
      })
    return () => {
      alive = false
    }
  }, [])

  async function run(provider?: LoginProvider) {
    setBusy(true)
    setMessage('')
    try {
      if (!provider) {
        await send('logout')
        setAccount(null)
        window.dispatchEvent(new Event('identity-session-changed'))
        return
      }
      await complete(provider, account)
    } catch {
      setMessage('未完成操作。請確認入口、帳號及登入時效後重試。')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div
      className={
        account
          ? 'grid w-full min-w-0 gap-6'
          : 'mx-auto grid min-h-[70dvh] w-full max-w-sm content-center gap-4'
      }
    >
      {account && panel(account.userId)}
      {busy && !account ? (
        <p role="status" className="text-center text-muted-foreground">
          確認登入狀態中…
        </p>
      ) : (
        <section className="grid gap-4 rounded-xl border bg-card p-5">
          {!account && <h1 className="text-2xl font-semibold">歡迎使用工作區</h1>}
          {account && (
            <details>
              <summary className="cursor-pointer text-sm font-medium">帳號與安全性</summary>
              <p className="mt-2 text-sm text-muted-foreground">管理登入方式</p>
            </details>
          )}
          <strong className="text-xl">{account ? '我的登入方式' : '登入帳號'}</strong>
          {account && <p>已綁定 {account.providers.map((p) => labels[p]).join('、')}</p>}
          {(Object.keys(labels) as Array<LoginProvider>)
            .filter((p) => !account?.providers.includes(p))
            .map((p) => (
              <Button
                type="button"
                className="h-12 w-full"
                key={p}
                disabled={busy}
                onClick={() => run(p)}
              >
                {account ? '綁定 ' : ''}
                {labels[p]}
                {account ? '' : ' 登入'}
              </Button>
            ))}
          {account && (
            <Button type="button" disabled={busy} onClick={() => run()}>
              登出
            </Button>
          )}
          {message && (
            <p role="status" className="break-all text-amber-300">
              {message}
            </p>
          )}
        </section>
      )}
    </div>
  )
}
