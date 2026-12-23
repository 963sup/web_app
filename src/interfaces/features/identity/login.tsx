import { useEffect, useState } from 'react'
import { createClientOnlyFn } from '@tanstack/react-start'

const loginProof = createClientOnlyFn(async (provider: Provider) =>
  (await import('../../app/bootstrap.client')).loginProof(provider),
)
const labels = { firebase: 'Google', line: 'LINE', telegram: 'Telegram' }
type Provider = keyof typeof labels
type Account = { userId: string; providers: Array<Provider> }
async function send<T = Account>(
  action: string,
  provider?: Provider,
  credential?: string,
): Promise<T | null> {
  const response = await fetch('/api/identity', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action, provider, credential }),
  })
  if (!response.ok) throw Error('Denied')
  return response.json()
}
export function Login({ panel }: { panel: (userId: string) => React.ReactNode }) {
  const [account, setAccount] = useState<Account | null>(null)
  const [busy, setBusy] = useState(true)
  const [message, setMessage] = useState('')
  const [pair, setPair] = useState(false)
  const [code, setCode] = useState('')
  const [register, setRegister] = useState(false)
  useEffect(() => {
    let alive = true
    send('current')
      .then((value) => {
        if (alive) setAccount(value)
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
  async function run(provider?: Provider) {
    setBusy(true)
    setMessage('')
    try {
      if (!provider && account && pair) {
        await send('accept', undefined, code.trim())
        setPair(false)
        setCode('')
        setAccount(await send('current'))
        return
      }
      if (!provider) {
        await send('logout')
        setAccount(null)
        setRegister(false)
        return
      }
      const proof = await loginProof(provider)
      if (!proof) throw Error('No credential')
      if (pair && !account) {
        const result = await send<{ code: string }>('prepare', provider, proof)
        setMessage('兩分鐘內在本人已登入的裝置輸入，切勿分享。綁定碼 ' + result?.code)
        return
      }
      await send(account ? 'bind' : register ? 'register' : 'login', provider, proof)
      const view = await send('current')
      if (!view) throw Error('No session')
      setAccount(view)
    } catch {
      setMessage('未完成操作。請確認入口、帳號及登入時效後重試。')
    } finally {
      setBusy(false)
    }
  }
  return (
    <section className="grid w-full max-w-sm gap-4 rounded-2xl border border-slate-700 bg-slate-900 p-6">
      {account && !pair && panel(account.userId)}
      <strong className="text-xl">{account ? '我的登入方式' : '登入帳號'}</strong>
      <label>
        <input
          type="checkbox"
          checked={pair}
          disabled={busy}
          onChange={(e) => {
            setPair(e.target.checked)
            setMessage('')
            setRegister(false)
          }}
        />{' '}
        跨裝置綁定
      </label>
      {pair && account && (
        <>
          <p>
            請在登入後五分鐘內，貼上你在另一入口親自取得的綁定碼。輸入他人的碼會讓對方登入你的帳號。
          </p>
          <input
            aria-label="綁定碼"
            className="border p-2"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            autoComplete="off"
          />
          <button disabled={busy || code.trim().length !== 36} onClick={() => run()}>
            確認綁定
          </button>
        </>
      )}
      {!pair &&
        (account ? (
          <p>已綁定 {account.providers.map((p) => labels[p]).join('、')}</p>
        ) : (
          <label>
            <input
              type="checkbox"
              checked={register}
              disabled={busy}
              onChange={(e) => setRegister(e.target.checked)}
            />{' '}
            首次使用，同意建立新帳號
          </label>
        ))}
      {!(pair && account) &&
        (Object.keys(labels) as Array<Provider>)
          .filter((p) => !account?.providers.includes(p))
          .map((p) => (
            <button
              className="rounded-lg bg-white p-3 text-slate-950 disabled:opacity-50"
              key={p}
              disabled={busy}
              onClick={() => run(p)}
            >
              {account ? '綁定 ' : ''}
              {labels[p]}
              {pair ? ' 取得綁定碼' : account ? '' : register ? ' 註冊' : ' 登入'}
            </button>
          ))}
      {account && !pair && (
        <button disabled={busy} onClick={() => run()}>
          登出
        </button>
      )}
      {message && (
        <p role="status" className="break-all text-amber-300">
          {message}
        </p>
      )}
    </section>
  )
}
