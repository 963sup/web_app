import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type {
  PayrollCommand as Command,
  PayrollViewProjection,
} from '../application/payroll-api.dtos'
import { Button } from '@/interfaces/shadcn/button'
import { Input, formValue, submitForm } from '@/interfaces/shadcn/input'
import { Label } from '@/interfaces/shadcn/label'
import { NativeSelect, NativeSelectOption } from '@/interfaces/shadcn/native-select'
import { useState } from 'react'
import { workPeriod } from '@/interfaces/shadcn/format'
import { Sheet, SheetContent, SheetTitle } from '@/interfaces/shadcn/sheet'

const labels = {
  proposeSettlement: '提出結算',
  decideSettlement: '審核結算',
  paySettlement: '付款結算',
}
type Entry = {
  timesheetId: string
  label: string
  action: Command['action']
  startAt: number
  endAt: number
  amount?: number
}
const stages = [
  ['decideSettlement', '待審'],
  ['paySettlement', '待付'],
  ['proposeSettlement', '可提出'],
] as const

function details(row: Entry) {
  return (
    <span className="grid min-w-0 gap-1 text-balance wrap-anywhere">
      <strong className="text-base">
        {row.label}
        {row.amount !== undefined && ' · ' + row.amount}
      </strong>
      <span className="text-sm text-muted-foreground tabular-nums">{workPeriod(row)}</span>
    </span>
  )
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
  submitAction: (command: Command) => Promise<unknown>
}) {
  const client = useQueryClient()
  const [stage, setStage] = useState<Command['action']>()
  const view = useQuery({
    queryKey: ['workspace', 'payroll', organizationId],
    queryFn: loadView,
    enabled: canAdmin && typeof window !== 'undefined',
  })
  const [entry, select] = useState<Entry | null>(null)
  const change = useMutation({
    mutationFn: submitAction,
    onSuccess: async () => {
      select(null)
      await Promise.all([
        view.refetch(),
        ...['approvalQueue', 'home', 'inbox'].map((k) =>
          client.invalidateQueries({ queryKey: ['workspace', k] }),
        ),
      ])
    },
  })
  if (!canAdmin) return <p role="status">目前沒有結算操作權限。</p>
  if (view.isError)
    return (
      <p role="alert">
        無法載入資料<Button onClick={() => void view.refetch()}>重新載入</Button>
      </p>
    )
  if (!view.data) return <p role="status">載入中…</p>
  const rows: Array<Entry> = view.data.approvedTimesheets.map(({ id, ...sheet }) => ({
    ...sheet,
    timesheetId: id,
    action: 'proposeSettlement',
  }))
  for (const row of view.data.settlementRows) {
    if (row.canDecide) rows.push({ ...row, action: 'decideSettlement' })
    if (row.canPay) rows.push({ ...row, action: 'paySettlement' })
  }
  const selected =
    stage ??
    stages.find(([action]) => rows.some((r) => r.action === action))?.[0] ??
    'decideSettlement'
  const visible = rows.filter((r) => r.action === selected)
  const current =
    entry &&
    visible.some(
      (r) =>
        r.timesheetId === entry.timesheetId &&
        r.label === entry.label &&
        r.amount === entry.amount &&
        r.startAt === entry.startAt &&
        r.endAt === entry.endAt,
    )
  const busy = change.isPending
  function save(form: HTMLFormElement) {
    if (!entry || busy || !current) return
    const { action, timesheetId } = entry
    const base = { organizationId, timesheetId }
    if (action !== 'decideSettlement') return change.mutate({ ...base, action })
    const status = formValue(form, 'status'),
      reason = formValue(form, 'reason')
    if (reason && (status === 'approved' || status === 'rejected'))
      change.mutate({ ...base, action, status, reason })
  }
  return (
    <section className="grid min-w-0 gap-4">
      <div className="grid grid-cols-3 gap-2" role="group" aria-label="結算階段">
        {stages.map(([action, title]) => (
          <Button
            className="h-11 min-w-0 px-1"
            key={action}
            aria-pressed={action === selected}
            variant={action === selected ? 'default' : 'outline'}
            onClick={() => {
              change.reset()
              setStage(action)
            }}
          >
            {title} · {rows.filter((r) => r.action === action).length}
          </Button>
        ))}
      </div>
      {change.isSuccess && <p role="status">{labels[change.variables.action]}完成</p>}
      {visible.length ? (
        <ul className="divide-y rounded-xl border bg-card">
          {visible.map((row) => (
            <li className="flex items-center justify-between gap-3 p-4" key={row.timesheetId}>
              {details(row)}
              <Button
                className="min-h-11"
                variant="outline"
                disabled={busy}
                onClick={() => {
                  change.reset()
                  setStage(row.action)
                  select(row)
                }}
              >
                {labels[row.action]}
              </Button>
            </li>
          ))}
        </ul>
      ) : (
        <p role="status">此階段沒有待處理項目。</p>
      )}
      {entry && (
        <Sheet
          open
          onOpenChange={(open) => {
            if (!open && !busy) select(null)
          }}
        >
          <SheetContent side="bottom" showCloseButton={false} className="overflow-y-auto">
            <form
              className="mx-auto grid w-full max-w-md gap-4 px-5 pb-5 [&_input]:h-11 [&_select]:h-11"
              onSubmit={submitForm(save)}
            >
              <SheetTitle>{labels[entry.action]}</SheetTitle>
              <div className="rounded-xl border p-3">{details(entry)}</div>
              {entry.action === 'paySettlement' && <p>請核對人員、時段與金額，再確認付款。</p>}
              {!current && <p role="alert">結算資料已變更，請關閉後重新選擇。</p>}
              {entry.action === 'decideSettlement' && (
                <fieldset disabled={busy} className="grid gap-3">
                  <Label className="grid">
                    審核決定
                    <NativeSelect className="w-full" name="status" required defaultValue="">
                      <NativeSelectOption value="">選擇審批決定</NativeSelectOption>
                      <NativeSelectOption value="approved">核准</NativeSelectOption>
                      <NativeSelectOption value="rejected">駁回</NativeSelectOption>
                    </NativeSelect>
                  </Label>
                  <Label className="grid">
                    理由
                    <Input name="reason" required maxLength={2000} pattern=".*\S.*" />
                  </Label>
                </fieldset>
              )}
              {change.isError && <p role="alert">操作失敗，請確認資料、權限及目前狀態。</p>}
              <div className="flex gap-2 [&_button]:min-h-11">
                <Button variant="outline" disabled={busy} onClick={() => select(null)}>
                  取消
                </Button>
                <Button className="flex-1" disabled={busy || !current} type="submit">
                  確認{labels[entry.action]}
                </Button>
              </div>
            </form>
          </SheetContent>
        </Sheet>
      )}
    </section>
  )
}
