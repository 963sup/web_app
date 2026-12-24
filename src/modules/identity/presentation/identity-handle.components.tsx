import { Button } from '@/interfaces/shadcn/button'
import { Input } from '@/interfaces/shadcn/input'
import { useState } from 'react'

function formValue(form: HTMLFormElement, name: string) {
  const value = new FormData(form).get(name)
  return typeof value === 'string' ? value.trim() : ''
}

export function IdentityHandleForm({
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
      <form
        className="flex gap-2"
        onSubmit={async (e) => {
          e.preventDefault()
          const next = formValue(e.currentTarget, 'handle')
          if (!next) return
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
      {note && <p className="text-xs text-amber-300">{note}</p>}
    </>
  )
}
