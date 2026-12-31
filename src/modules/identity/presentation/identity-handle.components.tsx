import { Button } from '@/interfaces/shadcn/button'
import { Input } from '@/interfaces/shadcn/input'
import { useState } from 'react'

function formValue(form: HTMLFormElement, name: string) {
  const value = new FormData(form).get(name)
  return typeof value === 'string' ? value.trim() : ''
}

function IdentityHandleForm({
  currentHandle,
  onClaim,
}: {
  currentHandle: string | null
  onClaim: (nextHandle: string) => Promise<{ handle: string }>
}) {
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')

  return (
    <>
      <label htmlFor="profile-handle" className="text-sm font-medium">
        個人代號
      </label>
      <form
        className="flex gap-2"
        onSubmit={async (e) => {
          e.preventDefault()
          const next = formValue(e.currentTarget, 'handle')
          if (busy || !next) return
          if (
            currentHandle &&
            next !== currentHandle &&
            !window.confirm(
              '確認將 @' +
                currentHandle +
                ' 變更為 @' +
                next.replace(/^@/, '') +
                '？舊代號將開放他人使用。',
            )
          )
            return
          setBusy(true)
          setNote('')
          try {
            const res = await onClaim(next)
            setNote('已設定個人代號 @' + res.handle)
          } catch {
            setNote('代號已被使用或為系統保留字，請換一個。')
          } finally {
            setBusy(false)
          }
        }}
      >
        <Input
          id="profile-handle"
          key={currentHandle}
          name="handle"
          defaultValue={currentHandle ?? ''}
          placeholder="設定個人 @handle（如 alice）"
          maxLength={39}
          disabled={busy}
          className="min-w-0 flex-1 rounded border border-input bg-card px-2.5 py-1.5 text-foreground"
        />
        <Button
          type="submit"
          disabled={busy}
          className="rounded bg-primary px-3 py-1.5 font-medium text-primary-foreground disabled:opacity-50"
        >
          {currentHandle ? '更新' : '設定'}
        </Button>
      </form>
      {note && (
        <p role="status" className="text-sm text-foreground">
          {note}
        </p>
      )}
    </>
  )
}

/** Account handle settings card owned by Identity presentation. */
export function IdentityAccountSettings({
  currentHandle,
  onClaim,
}: {
  currentHandle: string | null
  onClaim: (nextHandle: string) => Promise<{ handle: string }>
}) {
  return (
    <section className="mx-auto grid w-full max-w-xl gap-4 rounded-xl border bg-card p-4">
      <h1 className="text-lg font-semibold">{currentHandle ? '變更個人代號' : '設定個人代號'}</h1>
      {currentHandle && <p className="text-sm wrap-anywhere">目前代號 @{currentHandle}</p>}
      <p className="text-sm text-muted-foreground">
        {currentHandle
          ? '變更代號會改變個人空間網址，舊代號將開放他人使用。'
          : '個人代號會用於公開的 @提及與個人空間網址。'}
      </p>
      <IdentityHandleForm currentHandle={currentHandle} onClaim={onClaim} />
    </section>
  )
}
