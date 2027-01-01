import { availablePositions, parseJob } from '../../../shared/kernel/job-code'
import { positionsApi } from '../application/workforce-api.dtos'
import { useState } from 'react'
import type { ReactNode } from 'react'
import { Button } from '@/interfaces/shadcn/button'
import { Input } from '@/interfaces/shadcn/input'
import { NativeSelect, NativeSelectOption } from '@/interfaces/shadcn/native-select'
import type { PositionInput, Roster } from '../application/workforce-api.dtos'
import { useQuery } from '@tanstack/react-query'
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from '@/interfaces/shadcn/sheet'

type Quote = NonNullable<Extract<PositionInput, { action: 'assign' }>['quote']>
export type ReviewPay = (
  input: Pick<Roster, 'policyId' | 'quotes'> & {
    previousRate: number | undefined
    user: string
    code: string
  },
) => { notice: ReactNode; blocked: boolean; readQuote?: (data: FormData) => Quote }
const labels = {
  assign: '指派主職',
  transfer: '調職調等',
  end: '結束任職',
}
type Action = keyof typeof labels
type ActionProps = {
  user: string
  team: string
  org: string
  family: string
  view: Roster
  save: (input: PositionInput) => Promise<void>
  reviewPay: ReviewPay
  row: Roster['assignments'][number] | undefined
  label: string
}
export function MemberJob(
  props: ActionProps & { submit: (input: PositionInput) => Promise<unknown> },
) {
  const { org, user, view, row, label, team, submit } = props
  const [intent, choose] = useState<Action | 'menu' | 'history'>()
  const local = row?.team === team
  const close = () => choose(undefined)
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm">
      <span>{local ? row.title + ' · ' + row.jobCode : row ? '主職於 ' + row.team : '未指派'}</span>
      {view.canManage && (
        <Sheet open={!!intent} onOpenChange={(open) => choose(open ? 'menu' : undefined)}>
          <SheetTrigger render={<Button size="sm" variant="outline" />}>任職管理</SheetTrigger>
          <SheetContent className="overflow-y-auto p-5">
            <SheetTitle>
              {label} · {team}
            </SheetTitle>
            {intent === 'history' ? (
              <History org={org} user={user} submit={submit} />
            ) : intent && intent !== 'menu' ? (
              <ActionForm {...props} intent={intent} close={close} />
            ) : (
              <div className="grid gap-2">
                {!row && availablePositions(view.catalog, props.family).length > 0 && (
                  <Button onClick={() => choose('assign')}>指派主職</Button>
                )}
                {local && (
                  <>
                    <Button onClick={() => choose('transfer')}>調職調等</Button>
                    <Button variant="outline" onClick={() => choose('end')}>
                      結束任職
                    </Button>
                  </>
                )}
                <Button variant="ghost" onClick={() => choose('history')}>
                  歷任紀錄
                </Button>
              </div>
            )}
          </SheetContent>
        </Sheet>
      )}
    </div>
  )
}
function History({
  user,
  org,
  submit,
}: {
  user: string
  org: string
  submit: (input: PositionInput) => Promise<unknown>
}) {
  const history = useQuery({
    queryKey: ['workspace', 'positions-history', org, user],
    gcTime: 0,
    retry: false,
    queryFn: async () => {
      const data = await submit({ op: 'positions', org, action: 'history', user })
      if (!positionsApi.positions.history.response(data)) throw Error('Invalid history')
      return data
    },
  })
  return (
    <div className="grid gap-2 whitespace-normal min-w-60">
      {history.isError ? (
        <p role="alert">無法讀取紀錄</p>
      ) : !history.data ? (
        '載入中…'
      ) : history.data.length ? (
        history.data.map((h) => (
          <p key={h.start}>
            {h.label} · {h.title} · {h.team} · {h.familyName} · {h.jobCode} ·{' '}
            {new Date(h.start).toLocaleString()} —{' '}
            {h.end ? new Date(h.end).toLocaleString() : '未結案'} {h.reason}
          </p>
        ))
      ) : (
        '尚無紀錄'
      )}
    </div>
  )
}
function ActionForm({
  reviewPay,
  user,
  team,
  family,
  row,
  org,
  view,
  save,
  intent,
  close,
}: ActionProps & {
  intent: Action
  close: () => void
}) {
  const [status, setStatus] = useState<'idle' | 'busy' | 'error'>('idle')
  const busy = status === 'busy'
  const [target, move] = useState(
    row?.jobCode ?? (availablePositions(view.catalog, family)[0]?.code ?? family + '1') + '1',
  )
  const pay =
    intent === 'assign' || intent === 'transfer'
      ? reviewPay({
          user,
          code: target,
          policyId: view.policyId,
          quotes: view.quotes,
          previousRate: view.previousRates?.find((r) => r.user === user)?.rate,
        })
      : null
  function command(fd: FormData): PositionInput {
    const base = {
      op: 'positions' as const,
      org,
      user,
      team,
      key: crypto.randomUUID(),
    }

    const value = fd.get('reason')
    const reason = typeof value === 'string' ? value : ''
    const quote = pay?.readQuote?.(fd)
    const change = quote ? { ...base, quote } : base
    if (intent === 'assign') return { ...change, action: intent, jobCode: target }
    if (!row) throw Error('Missing assignment')
    const assignmentId = row.id
    return intent === 'end'
      ? { ...base, action: intent, reason, assignmentId }
      : { ...change, action: intent, jobCode: target, reason, assignmentId }
  }
  return (
    <form
      className="grid gap-3"
      onSubmit={(event) => {
        event.preventDefault()

        setStatus('busy')
        void save(command(new FormData(event.currentTarget)))
          .then(close)
          .catch(() => setStatus('error'))
      }}
    >
      <strong>{labels[intent]}</strong>
      {intent !== 'end' && (
        <>
          <NativeSelect
            aria-label="目標職位"
            value={parseJob(target).position}
            onChange={(e) => move(e.target.value + '1')}
          >
            {availablePositions(view.catalog, family).map((r) => (
              <NativeSelectOption key={r.code} value={r.code}>
                {r.code} · {r.name}
              </NativeSelectOption>
            ))}
          </NativeSelect>
          <NativeSelect aria-label="目標職等" value={target} onChange={(e) => move(e.target.value)}>
            {Array.from(
              {
                length:
                  view.catalog.find((e) => e.code === parseJob(target).position)?.maxGrade ?? 0,
              },
              (_, i) => parseJob(target).position + (i + 1),
            ).map((v) => (
              <NativeSelectOption key={v} value={v}>
                {v}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </>
      )}

      {pay?.notice}
      {(intent === 'end' || intent === 'transfer') && (
        <Input
          name="reason"
          aria-label={intent === 'transfer' ? '異動原因' : '結束原因'}
          placeholder={intent === 'transfer' ? '異動原因' : '結束原因'}
          maxLength={160}
          required
        />
      )}
      <Button
        size="sm"
        type="submit"
        disabled={busy || pay?.blocked || (intent === 'transfer' && target === row?.jobCode)}
      >
        確認
      </Button>
      <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={close}>
        取消
      </Button>
      {status === 'error' && <span role="alert">操作未確認，請核對版本與資格。</span>}
    </form>
  )
}
