import { Button } from '@/interfaces/shadcn/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/interfaces/shadcn/card'
import { Icon } from '@/interfaces/shadcn/icon'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import {
  identitySessionQueryKey,
  identitySessionQueryOptions,
} from './identity-session.query-options'
import type {
  IdentityLoginProvider,
  IdentitySessionAccount,
} from './identity-session.query-options'

const labels: Record<IdentityLoginProvider, string> = {
  firebase: 'Google',
  line: 'LINE',
  telegram: 'Telegram',
}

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

type LoginErrorCode = keyof typeof clientErrors
type LoginProofResult =
  | { status: 'proof'; credential: string }
  | { status: 'redirect' }
  | { status: 'error'; code: LoginErrorCode }
type LoginProofLoader = (
  provider: IdentityLoginProvider,
  used?: ReadonlySet<string>,
) => Promise<LoginProofResult>

export type LoginAccount = IdentitySessionAccount

export function Login({
  panel,
  security = false,
  loginProof,
  send,
}: {
  panel: (account: LoginAccount) => ReactNode
  security?: boolean
  loginProof: LoginProofLoader
  send: (
    action: string,
    provider?: IdentityLoginProvider,
    credential?: string,
  ) => Promise<LoginAccount | null>
}) {
  const queryClient = useQueryClient()
  const session = useQuery(identitySessionQueryOptions(() => send('current')))
  const account = session.data ?? null

  const [mutating, setMutating] = useState(false)
  const [message, setMessage] = useState('')
  const usedProofs = useRef<Set<string>>(new Set())
  const callbackStarted = useRef(false)

  async function complete(provider: IdentityLoginProvider, currentAccount: LoginAccount | null) {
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
    queryClient.setQueryData(identitySessionQueryKey, view)
    void queryClient.invalidateQueries({ queryKey: ['workspace'] })
  }

  useEffect(() => {
    if (session.isPending || callbackStarted.current || typeof window === 'undefined') return
    const params = new URLSearchParams(location.search)
    const isLineCallback = (params.has('code') && params.has('state')) || params.has('liff.state')
    if (!isLineCallback || account?.providers.includes('line')) return
    callbackStarted.current = true
    setMutating(true)
    void complete('line', account)
      .catch(() => {
        setMessage('未完成操作。請確認入口、帳號及登入時效後重試。')
      })
      .finally(() => {
        setMutating(false)
      })
  }, [session.isPending, account])

  async function run(provider?: IdentityLoginProvider) {
    setMutating(true)
    setMessage('')
    try {
      if (!provider) {
        await send('logout')
        await queryClient.cancelQueries()
        queryClient.removeQueries({ queryKey: ['workspace'] })
        queryClient.setQueryData(identitySessionQueryKey, null)
        return
      }
      await complete(provider, account)
    } catch {
      setMessage('未完成操作。請確認入口、帳號及登入時效後重試。')
    } finally {
      setMutating(false)
    }
  }

  const busy = session.isPending || mutating
  const statusMessage = message || (session.isError ? '目前無法確認登入狀態' : '')
  const availableProviders = (Object.keys(labels) as Array<IdentityLoginProvider>).filter(
    (p) => !account?.providers.includes(p),
  )

  return (
    <div
      className={
        account
          ? 'grid w-full min-w-0 gap-6'
          : 'mx-auto flex min-h-[78dvh] w-full max-w-sm flex-col justify-between py-8'
      }
    >
      {account && panel(account)}
      {busy && !account ? (
        <p role="status" className="my-auto text-center text-sm text-muted-foreground">
          確認登入狀態中…
        </p>
      ) : !account ? (
        <>
          <div className="my-auto grid justify-items-center gap-3 text-center">
            <div className="flex size-16 items-center justify-center rounded-2xl bg-foreground text-background">
              <Icon name="layers" className="size-8" />
            </div>
            <h1 className="text-2xl font-semibold tracking-tight">歡迎使用工作區</h1>
            <p className="text-sm text-muted-foreground">
              整合個人、組織、團隊、企業與儲存庫的工作平台
            </p>
          </div>
          <section aria-label="登入帳號" className="grid gap-2.5">
            {availableProviders.map((p, index) => (
              <Button
                type="button"
                variant={index === 0 ? 'default' : 'outline'}
                className="h-12 w-full rounded-xl font-medium"
                key={p}
                disabled={busy}
                onClick={() => run(p)}
              >
                {labels[p]} 登入
              </Button>
            ))}
            {statusMessage && (
              <p role="status" className="pt-1 text-center text-xs break-all text-destructive">
                {statusMessage}
              </p>
            )}
          </section>
        </>
      ) : (
        security && (
          <Card>
            <CardHeader>
              <CardTitle>我的登入方式</CardTitle>
              <CardDescription>
                已綁定 {account.providers.map((p) => labels[p]).join('、')}
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-2.5">
              {availableProviders.map((p) => (
                <Button
                  type="button"
                  variant="outline"
                  className="h-11 w-full"
                  key={p}
                  disabled={busy}
                  onClick={() => run(p)}
                >
                  綁定 {labels[p]}
                </Button>
              ))}
              <Button
                variant="destructive"
                type="button"
                className="h-11 w-full"
                disabled={busy}
                onClick={() => run()}
              >
                登出
              </Button>
              {statusMessage && (
                <p role="status" className="text-xs break-all text-destructive">
                  {statusMessage}
                </p>
              )}
            </CardContent>
          </Card>
        )
      )}
    </div>
  )
}
