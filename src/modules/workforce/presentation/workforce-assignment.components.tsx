import { availablePositions, parseJob } from '../../../shared/kernel/job-code'
import { positionsApi } from '../application/workforce-api.dtos'
import { useState } from 'react'
import type { ReactNode } from 'react'
import { Button } from '@/interfaces/shadcn/button'
import { Input } from '@/interfaces/shadcn/input'
import { NativeSelect, NativeSelectOption } from '@/interfaces/shadcn/native-select'
import type { PositionInput, Roster } from '../application/workforce-api.dtos'
import { useQuery } from '@tanstack/react-query'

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
  freeze: '凍結',
  resume: '解凍',
  close: '永久關閉編制',
  history: '歷任紀錄',
}
type Action = keyof typeof labels
type Seat = Roster['rows'][number]

type ActionProps = {
  row: Seat
  org: string
  view: Roster
  save: (input: PositionInput) => Promise<void>
  submit: (input: PositionInput) => Promise<unknown>
  reviewPay: ReviewPay
  historyOnly: boolean
}
export function SeatActions({ submit, historyOnly, ...props }: ActionProps) {
  const { row, org } = props
  const [intent, choose] = useState<Action>()

  const close = () => choose(undefined)
  const canStaff = row.state === 'active' && row.teamValid
  if (intent === 'history') return <History row={row} org={org} submit={submit} close={close} />
  if (intent) return <ActionForm {...props} intent={intent} close={close} />
  function button(action: Action) {
    return (
      <Button
        size="sm"
        variant={action === 'assign' ? 'default' : 'outline'}
        onClick={() => choose(action)}
      >
        {labels[action]}
      </Button>
    )
  }
  return (
    <div className="flex gap-1">
      {!historyOnly && row.state !== 'closed' && (
        <>
          {row.occupied ? button('end') : canStaff && button('assign')}
          {row.holder && canStaff && button('transfer')}
          {button(row.state === 'active' ? 'freeze' : 'resume')}
          {!row.occupied && button('close')}
        </>
      )}
      {button('history')}
    </div>
  )
}
function History({
  row,
  org,
  submit,
  close,
}: Pick<ActionProps, 'row' | 'org' | 'submit'> & { close: () => void }) {
  const history = useQuery({
    queryKey: ['workspace', 'positions-history', org, row.code, row.revision],
    gcTime: 0,
    retry: false,
    queryFn: async () => {
      const data = await submit({ op: 'positions', org, action: 'history', code: row.code })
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
      <Button size="sm" variant="ghost" onClick={close}>
        取消
      </Button>
    </div>
  )
}
function ActionForm({
  reviewPay,
  row,
  org,
  view,
  save,
  intent,
  close,
}: Omit<ActionProps, 'submit' | 'historyOnly'> & {
  intent: Exclude<Action, 'history'>
  close: () => void
}) {
  const [status, setStatus] = useState<'idle' | 'busy' | 'error'>('idle')
  const busy = status === 'busy'
  const [selected, pick] = useState('')
  const [target, move] = useState(row.jobCode)

  const user = intent === 'transfer' ? row.holder : selected
  const pay =
    intent === 'assign' || intent === 'transfer'
      ? reviewPay({
          user,
          code: target,
          policyId: view.policyId,
          quotes: view.quotes,
          previousRate: view.people.find((person) => person.id === user)?.previousRate,
        })
      : null
  function command(fd: FormData): PositionInput {
    const base = {
      op: 'positions' as const,
      org,
      code: row.code,
      revision: row.revision,
      key: crypto.randomUUID(),
    }

    const value = fd.get('reason')
    const reason = typeof value === 'string' ? value : ''
    const quote = pay?.readQuote?.(fd)
    const change = quote ? { ...base, quote } : base
    switch (intent) {
      case 'assign':
        return { ...change, action: intent, user: selected }
      case 'transfer':
        return { ...change, action: intent, jobCode: target, reason }
      case 'end':
        return { ...base, action: intent, reason }
      default:
        return { ...base, action: intent }
    }
  }
  const occupied = new Set(view.rows.map((r) => r.holder))
  return (
    <form
      className="flex flex-wrap items-center gap-2"
      onSubmit={(event) => {
        event.preventDefault()

        setStatus('busy')
        void save(command(new FormData(event.currentTarget)))
          .then(close)
          .catch(() => setStatus('error'))
      }}
    >
      <strong>{labels[intent]}</strong>
      {intent === 'assign' && (
        <NativeSelect
          name="user"
          aria-label="任職成員"
          required
          value={selected}
          onChange={(e) => pick(e.target.value)}
        >
          <NativeSelectOption value="">選擇未任職成員</NativeSelectOption>
          {view.people
            .filter((person) => !occupied.has(person.id))
            .map((person) => (
              <NativeSelectOption key={person.id} value={person.id}>
                {person.label}
              </NativeSelectOption>
            ))}
        </NativeSelect>
      )}
      {intent === 'transfer' && (
        <>
          <NativeSelect
            aria-label="目標職位"
            value={parseJob(target).position}
            onChange={(e) => move(e.target.value + '1')}
          >
            {availablePositions(view.catalog, '').map((r) => (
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
          placeholder="結束原因"
          maxLength={160}
          required
        />
      )}
      <Button
        size="sm"
        type="submit"
        disabled={busy || pay?.blocked || (intent === 'transfer' && target === row.jobCode)}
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
