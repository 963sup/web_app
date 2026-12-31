import { useQuery } from '@tanstack/react-query'
import type { PayrollViewProjection } from '../application/payroll-api.dtos'
import { Button } from '@/interfaces/shadcn/button'
import { Input } from '@/interfaces/shadcn/input'
import { Label } from '@/interfaces/shadcn/label'
import { NativeSelect, NativeSelectOption } from '@/interfaces/shadcn/native-select'
import { useState } from 'react'
import type { FormEvent } from 'react'

type ActionKey = 'proposeSettlement' | 'decideSettlement' | 'paySettlement'

const actions: Record<
  ActionKey,
  { label: string; fields: ReadonlyArray<readonly [name: string, label: string]> }
> = {
  proposeSettlement: {
    label: '提出結算',
    fields: [['attendanceId', '已完成出勤']],
  },
  decideSettlement: {
    label: '審核結算',
    fields: [
      ['attendanceId', '待審批結算'],
      ['reason', '理由'],
    ],
  },
  paySettlement: {
    label: '付款結算',
    fields: [['attendanceId', '可付款結算']],
  },
}

export function PayrollSettlementPanel({
  organizationId,
  canAdmin,
  loadView,
  submitAction,
}: {
  organizationId: string
  canAdmin: boolean
  loadView: () => Promise<PayrollViewProjection>
  submitAction: (payload: Record<string, string>) => Promise<unknown>
}) {
  const {
    data: view = null,
    isError: viewError,
    refetch,
  } = useQuery<PayrollViewProjection>({
    queryKey: ['workspace', 'workforce', organizationId],
    queryFn: loadView,
    enabled: typeof window !== 'undefined',
  })
  const onReload = () => void refetch()
  const [action, setAction] = useState<ActionKey | ''>('')
  const [outcome, setOutcome] = useState<
    { kind: 'idle' | 'busy' } | { kind: 'success' | 'error'; message: string }
  >({ kind: 'idle' })

  const busy = outcome.kind === 'busy'
  const result = outcome.kind === 'success' ? outcome.message : ''
  const error = outcome.kind === 'error' ? outcome.message : ''

  const available = canAdmin ? (Object.keys(actions) as Array<ActionKey>) : []
  const selected = action && available.includes(action) ? action : ''
  const settlements = view?.settlementRows ?? []
  const completedAttendances = view?.completedAttendances ?? []
  const eligible =
    selected === 'proposeSettlement'
      ? completedAttendances.map((a) => ({
          id: a.id,
          label:
            a.label +
            ' · ' +
            new Date(a.clockInAt).toLocaleString('zh-TW') +
            ' – ' +
            new Date(a.clockOutAt).toLocaleTimeString('zh-TW'),
        }))
      : settlements
          .filter((s) => (selected === 'decideSettlement' ? s.canDecide : s.canPay))
          .map((s) => ({ id: s.attendanceId, label: s.label + ' · ' + s.amount }))

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!selected || busy) return
    const config = actions[selected]
    const form = new FormData(event.currentTarget)
    const values: Record<string, string> = {}
    for (const [name] of config.fields) {
      const raw = form.get(name)
      values[name] = typeof raw === 'string' ? raw.trim() : ''
    }
    if (selected === 'decideSettlement') {
      const status = form.get('status')
      if (typeof status === 'string') values.status = status
    }
    setOutcome({ kind: 'busy' })
    try {
      await submitAction({ action: selected, organizationId, ...values })
      setOutcome({ kind: 'success', message: config.label + '完成' })
      setAction('')
      onReload()
    } catch {
      setOutcome({ kind: 'error', message: '操作失敗，請確認資料、權限及目前狀態。' })
    }
  }

  return (
    <section className="grid gap-5">
      <p role="status" className="text-xs text-muted-foreground tabular-nums">
        {viewError
          ? '無法載入資料'
          : !view
            ? '載入中…'
            : `可結算 ${completedAttendances.length} · 待審 ${settlements.filter((s) => s.canDecide).length} · 待付 ${settlements.filter((s) => s.canPay).length}`}
      </p>

      {error && (
        <p
          role="alert"
          className="rounded-lg border border-destructive/40 bg-destructive/10 px-3.5 py-2.5 text-sm text-destructive"
        >
          {error}
        </p>
      )}
      {result && (
        <p
          role="status"
          className="rounded-lg border border-border bg-muted/60 px-3.5 py-2.5 text-sm"
        >
          {result}
        </p>
      )}

      {viewError && (
        <div>
          <Button type="button" variant="outline" size="sm" onClick={onReload}>
            重新載入
          </Button>
        </div>
      )}

      {available.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {available.map((key) => (
            <Button
              key={key}
              type="button"
              variant={selected === key ? 'default' : 'outline'}
              aria-pressed={selected === key}
              disabled={busy}
              className="h-10 shrink-0 px-4 whitespace-nowrap"
              onClick={() => {
                setAction((prev) => (prev === key ? '' : key))
                setOutcome({ kind: 'idle' })
              }}
            >
              {actions[key].label}
            </Button>
          ))}
        </div>
      )}

      {selected && (
        <form
          key={selected}
          className="grid gap-3 rounded-lg border border-border bg-muted/30 p-4"
          onSubmit={(event) => void submit(event)}
        >
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-sm font-semibold">{actions[selected].label}</h4>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={busy}
              className="shrink-0 whitespace-nowrap"
              onClick={() => setAction('')}
            >
              取消
            </Button>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            {actions[selected].fields.map(([name, label]) => (
              <Label key={name} className="grid gap-1.5">
                <span>{label}</span>
                {name === 'attendanceId' ? (
                  <NativeSelect
                    name={name}
                    required
                    disabled={busy || !eligible.length}
                    defaultValue=""
                    className="w-full"
                  >
                    <NativeSelectOption value="">選擇{label}</NativeSelectOption>
                    {eligible.map((item) => (
                      <NativeSelectOption key={item.id} value={item.id}>
                        {item.label}
                      </NativeSelectOption>
                    ))}
                  </NativeSelect>
                ) : (
                  <Input
                    name={name}
                    type="text"
                    required
                    disabled={busy}
                    className="h-10 tabular-nums"
                  />
                )}
              </Label>
            ))}
            {selected === 'decideSettlement' && (
              <Label className="grid gap-1.5">
                <span>決定</span>
                <NativeSelect
                  name="status"
                  required
                  defaultValue=""
                  disabled={busy}
                  className="w-full"
                >
                  <NativeSelectOption value="">選擇審批決定</NativeSelectOption>
                  <NativeSelectOption value="approved">核准</NativeSelectOption>
                  <NativeSelectOption value="rejected">駁回</NativeSelectOption>
                </NativeSelect>
              </Label>
            )}
          </div>

          {!eligible.length && (
            <p className="text-xs text-muted-foreground">目前沒有可選擇的資料或待審批項目。</p>
          )}

          <div>
            <Button
              className="h-10 shrink-0 px-4 whitespace-nowrap"
              disabled={busy || !eligible.length}
              type="submit"
            >
              {busy ? '處理中' : '確認' + actions[selected].label}
            </Button>
          </div>
        </form>
      )}
    </section>
  )
}
