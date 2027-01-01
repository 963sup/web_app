import { useMutation, useQuery } from '@tanstack/react-query'
import type { PayrollViewProjection, payrollEndpoints } from '../application/payroll-api.dtos'
import { Button } from '@/interfaces/shadcn/button'
import { Input } from '@/interfaces/shadcn/input'
import { Label } from '@/interfaces/shadcn/label'
import { NativeSelect, NativeSelectOption } from '@/interfaces/shadcn/native-select'
import { useState } from 'react'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/interfaces/shadcn/table'
import { Sheet, SheetContent, SheetTitle } from '@/interfaces/shadcn/sheet'
import type { Commands } from '../../../shared/primitives/schema'

type Command = Commands<Omit<typeof payrollEndpoints, 'payrollView'>, never>
const labels = {
  proposeSettlement: '提出結算',
  decideSettlement: '審核結算',
  paySettlement: '付款結算',
}
type Entry = { timesheetId: string; label: string; action: Command['action'] }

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
  const view = useQuery({
    queryKey: ['workspace', 'payroll', organizationId],
    queryFn: loadView,
    enabled: typeof window !== 'undefined',
  })
  const [entry, select] = useState<Entry | null>(null)
  const change = useMutation({
    mutationFn: submitAction,
    onSuccess: async () => {
      select(null)
      await view.refetch()
    },
  })
  const rows: Array<Entry> = []
  for (const a of view.data?.approvedTimesheets ?? []) {
    rows.push({
      action: 'proposeSettlement',
      timesheetId: a.id,
      label:
        a.label +
        ' · ' +
        new Date(a.startAt).toLocaleString('zh-TW') +
        ' – ' +
        new Date(a.endAt).toLocaleTimeString('zh-TW'),
    })
  }
  for (const s of view.data?.settlementRows ?? []) {
    const item = { timesheetId: s.timesheetId, label: s.label + ' · ' + s.amount }
    if (s.canDecide) rows.push({ ...item, action: 'decideSettlement' })
    if (s.canPay) rows.push({ ...item, action: 'paySettlement' })
  }
  if (view.isError)
    return (
      <p role="alert">
        無法載入資料<Button onClick={() => void view.refetch()}>重新載入</Button>
      </p>
    )
  if (!view.data) return <p role="status">載入中…</p>
  return (
    <section className="grid gap-4">
      <p role="status">
        可結算 {view.data.approvedTimesheets.length} · 待審{' '}
        {view.data.settlementRows.filter((s) => s.canDecide).length} · 待付{' '}
        {view.data.settlementRows.filter((s) => s.canPay).length}
      </p>
      {change.isSuccess && <p role="status">{labels[change.variables.action]}完成</p>}
      {canAdmin && (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>核准工時與結算</TableHead>
              <TableHead>操作</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => (
              <TableRow key={row.action + row.timesheetId}>
                <TableCell className="whitespace-normal">{row.label}</TableCell>
                <TableCell>
                  <Button
                    variant="outline"
                    disabled={change.isPending}
                    onClick={() => {
                      change.reset()
                      select(row)
                    }}
                  >
                    {labels[row.action]}
                  </Button>
                </TableCell>
              </TableRow>
            ))}
            {!rows.length && (
              <TableRow>
                <TableCell colSpan={2}>目前沒有可選擇的資料或待審批項目。</TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      )}
      {canAdmin && entry && (
        <Sheet
          open
          onOpenChange={(open) => {
            if (!open && !change.isPending) select(null)
          }}
        >
          <SheetContent className="p-5">
            <SheetTitle>{labels[entry.action]}</SheetTitle>
            <p>{entry.label}</p>
            <form
              className="grid gap-4"
              onSubmit={(event) => {
                event.preventDefault()
                if (change.isPending) return
                const base = { organizationId, timesheetId: entry.timesheetId }
                if (entry.action !== 'decideSettlement') {
                  change.mutate({ ...base, action: entry.action })
                  return
                }
                const form = new FormData(event.currentTarget)
                const status = form.get('status')
                const reason = form.get('reason')
                if (typeof reason !== 'string' || !reason.trim()) return
                if (status === 'approved' || status === 'rejected')
                  change.mutate({
                    ...base,
                    action: entry.action,
                    status,
                    reason: reason.trim(),
                  })
              }}
            >
              {entry.action === 'decideSettlement' && (
                <>
                  <Label>
                    理由
                    <Input name="reason" required pattern=".*\S.*" />
                  </Label>
                  <Label>
                    決定
                    <NativeSelect name="status" required defaultValue="">
                      <NativeSelectOption value="">選擇審批決定</NativeSelectOption>
                      <NativeSelectOption value="approved">核准</NativeSelectOption>
                      <NativeSelectOption value="rejected">駁回</NativeSelectOption>
                    </NativeSelect>
                  </Label>
                </>
              )}
              {change.isError && <p role="alert">操作失敗，請確認資料、權限及目前狀態。</p>}
              <Button disabled={change.isPending} type="submit">
                確認{labels[entry.action]}
              </Button>
              <Button
                disabled={change.isPending}
                type="button"
                variant="outline"
                onClick={() => select(null)}
              >
                取消
              </Button>
            </form>
          </SheetContent>
        </Sheet>
      )}
    </section>
  )
}
