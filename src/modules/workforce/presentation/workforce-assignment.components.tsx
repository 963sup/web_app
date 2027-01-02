import type { UseMutationOptions } from '@tanstack/react-query'
import { levels, parseJob } from '../../../shared/kernel/job-code'
import { positionsApi } from '../application/workforce-api.dtos'
import { useState } from 'react'
import type { ReactNode } from 'react'
import { Button } from '@/interfaces/shadcn/button'
import { Input, formValue, submitForm } from '@/interfaces/shadcn/input'
import { NativeSelect, selectOption } from '@/interfaces/shadcn/native-select'
import type { PositionInput, Roster } from '../application/workforce-api.dtos'
import { useMutation, useQuery } from '@tanstack/react-query'
import { Sheet, SheetContent, SheetTitle } from '@/interfaces/shadcn/sheet'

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
  history: '歷任紀錄',
}
type Action = keyof typeof labels
type ActionProps = {
  join: boolean
  submit: (input: PositionInput) => Promise<unknown>
  user: string
  team: string
  org: string
  positions: Roster['catalog']
  selected: string | undefined
  view: Roster
  changes: UseMutationOptions<void, Error, PositionInput>
  reviewPay: ReviewPay
  row: Roster['assignments'][number] | undefined
  label: string
}
export function MemberJob(props: ActionProps) {
  const { view, row, label, team } = props
  const [intent, choose] = useState<Action>()
  const local = row?.team === team
  const close = () => choose(undefined)
  const actions: Array<Action> = props.join ? [] : ['history']
  if (local) actions.unshift('transfer', 'end')
  else if (props.positions.length) actions.unshift(row ? 'transfer' : 'assign')
  const title = (action: Action) =>
    action === 'transfer' && !local ? (props.join ? '加入並調任' : '調入此團隊') : labels[action]
  return (
    <div className="flex w-full flex-wrap items-center gap-2 text-sm">
      <span className="mr-auto">
        {local
          ? row.title + ' · ' + row.jobCode
          : row
            ? row.team + ' · ' + row.jobCode + ' · ' + row.title
            : '未指派'}
      </span>
      {view.canManage && (
        <>
          {actions.map((action) => (
            <Button
              key={action}
              variant={action === 'assign' || action === 'transfer' ? 'default' : 'ghost'}
              onClick={() => choose(action)}
            >
              {title(action)}
            </Button>
          ))}
          <Sheet open={!!intent} onOpenChange={close}>
            <SheetContent
              side="bottom"
              showCloseButton={intent === 'history'}
              className="overflow-y-auto"
            >
              <div className="mx-auto grid w-full max-w-md gap-4 px-5 pb-5 wrap-anywhere">
                <SheetTitle>
                  {intent && title(intent)} · {label}
                </SheetTitle>
                {intent === 'history' ? (
                  <History {...props} />
                ) : (
                  intent && <ActionForm {...props} intent={intent} close={close} />
                )}
              </div>
            </SheetContent>
          </Sheet>
        </>
      )}
    </div>
  )
}
function History({ user, org, submit }: ActionProps) {
  const history = useQuery({
    queryKey: ['workspace', 'positions-history', org, user],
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
            {h.label} · {h.title} · {h.team} · {h.familyName} ·{' '}
            {[h.jobCode, ...(h.secondary ?? [])].join(' + ')} · {new Date(h.start).toLocaleString()}{' '}
            — {h.end ? new Date(h.end).toLocaleString() : '未結案'} {h.reason}
          </p>
        ))
      ) : (
        '尚無紀錄'
      )}
    </div>
  )
}
function previewDuties(
  slots: Array<string>,
  target: string,
  row: ActionProps['row'],
  view: Roster,
) {
  const secondary = slots.filter(Boolean)
  const { position, family } = parseJob(target)
  const old = row ? parseJob(row.jobCode) : undefined
  const promoted = old?.family === family && position > old.position
  const invalid = secondary.some((code) => parseJob(code).family === family)
  const extra = secondary.reduce(
    (sum, code) => sum + (view.quotes?.find((q) => q.jobCode === code)?.allowance ?? 0),
    0,
  )
  const selectedQuote = view.quotes?.find((q) => q.jobCode === target)
  const total = (selectedQuote?.rate ?? 0) + extra

  const unchanged =
    target === row?.jobCode && JSON.stringify(secondary) === JSON.stringify(row.secondary ?? [])
  return {
    secondary,
    position,
    old,
    family,
    promoted,
    invalid,
    extra,
    selectedQuote,
    total,
    unchanged,
  }
}
function ActionForm(
  props: ActionProps & { intent: Exclude<Action, 'history'>; close: () => void },
) {
  const { reviewPay, user, team, positions, row, org, view, changes, intent, close, selected } =
    props
  const [target, move] = useState(
    row?.team === team ? row.jobCode : (selected ?? positions[0].code + '1'),
  )
  const [slots, changeSlots] = useState(() => [...(row?.secondary ?? []), '', ''].slice(0, 2))
  const {
    secondary,
    position,
    old,
    family,
    promoted,
    invalid,
    extra,
    selectedQuote,
    total,
    unchanged,
  } = previewDuties(slots, target, row, view)
  const job = positions.find((p) => p.code === position)
  const { mutate, isPending: busy, isError } = useMutation({ ...changes, onSuccess: close })
  function selectable(code: string, index: number) {
    const next = parseJob(code)
    if (
      next.family === family ||
      slots.some((other, i) => i !== index && other && parseJob(other).family === next.family)
    )
      return false
    const before = row?.secondary?.find((item) => parseJob(item).family === next.family)
    if (!before) return true
    const delta = Number(code.at(-2)) - Number(before.at(-2))
    return delta <= 0 || (delta === 1 && next.grade === 1)
  }
  const reasonLabel = intent === 'transfer' ? '異動原因' : '結束原因'
  const pay =
    intent !== 'end'
      ? reviewPay({
          user,
          code: target,
          policyId: view.policyId,
          quotes: selectedQuote ? [{ jobCode: target, rate: total }] : [],
          previousRate: view.previousRates?.find((r) => r.user === user)?.rate,
        })
      : null
  const ending = intent === 'end'
  const disabled =
    busy ||
    pay?.blocked ||
    (!ending && (!job || invalid || !Number.isSafeInteger(total) || unchanged))
  function save(form: HTMLFormElement) {
    if (disabled) return
    const base = { op: 'positions' as const, org, user, team, key: crypto.randomUUID() }
    const reason = formValue(form, 'reason')
    if (intent === 'end')
      return row && mutate({ ...base, action: intent, assignmentId: row.id, reason })
    const quote = pay?.readQuote?.(new FormData(form))
    const next = {
      ...base,
      ...(secondary.length || row?.secondary?.length ? { secondary } : {}),
      jobCode: target,
      ...(quote && { quote }),
    }
    if (intent === 'assign') mutate({ ...next, action: intent })
    else if (row)
      mutate({
        ...next,
        action: intent,
        assignmentId: row.id,
        reason,
        ...(props.join && { join: true }),
      })
  }
  return (
    <form className="grid gap-4" onSubmit={submitForm(save)}>
      <div className="grid gap-2 rounded-xl border p-3" aria-live="polite">
        {row && (
          <p>
            現職　{row.team} · {row.title} · {row.jobCode}
          </p>
        )}
        {!ending && (
          <p className="font-semibold">
            新職　{team} · {job?.name} · {target}
          </p>
        )}
        {row && (
          <p className="text-xs text-muted-foreground">
            {ending
              ? '卸任後主職留空，仍是團隊成員。'
              : props.join
                ? '同時加入新團隊並取得存取權。原職結束，保留原團隊成員資格。'
                : '原職同時結束，保留原團隊成員資格。'}
          </p>
        )}
      </div>
      {!ending && (
        <fieldset
          disabled={busy}
          className="grid grid-cols-[minmax(0,2fr)_minmax(0,1fr)] gap-3 [&_label]:grid [&_label]:gap-1 [&_select]:h-11"
        >
          <label>
            職位
            <NativeSelect
              className="w-full"
              aria-label="目標職位"
              value={position}
              onChange={(e) => move(e.target.value + '1')}
            >
              {positions
                .filter(
                  (p) =>
                    !old ||
                    old.family !== family ||
                    Number(p.code.at(-1)) <= Number(old.position.at(-1)) + 1,
                )
                .map((p) => selectOption(p.code, p.name))}
            </NativeSelect>
          </label>
          <label>
            職等
            <NativeSelect
              className="w-full"
              aria-label="目標職等"
              value={target}
              onChange={(e) => move(e.target.value)}
            >
              {levels
                .slice(0, promoted ? 1 : (job?.maxGrade ?? 0))
                .map((grade) => selectOption(position + grade))}
            </NativeSelect>
          </label>
        </fieldset>
      )}
      {!ending && promoted && <p>升職從第 1 等起薪，時薪可能下降。</p>}
      {!ending && view.policyId && (
        <div className="grid gap-2">
          {slots.map((value, index) => (
            <label key={index === 0 ? 'first' : 'second'}>
              兼任{index + 1}
              <NativeSelect
                aria-label={'兼任' + (index + 1)}
                value={value}
                onChange={(e) =>
                  changeSlots(slots.map((code, i) => (i === index ? e.target.value : code)))
                }
              >
                {selectOption('', '無')}
                {view.quotes
                  ?.filter(
                    (q) =>
                      q.jobCode === value ||
                      (q.allowance !== undefined && selectable(q.jobCode, index)),
                  )
                  .map((q) =>
                    selectOption(
                      q.jobCode,
                      q.jobCode + (q.allowance === undefined ? '（已停用）' : ' +' + q.allowance),
                    ),
                  )}
              </NativeSelect>
            </label>
          ))}
          <p>
            需先加入兼任團隊。主職 {selectedQuote?.rate ?? 0} ＋ 兼任 {extra}
          </p>
          {invalid && <p role="alert">請移除與主職重複的兼任。</p>}
        </div>
      )}
      {pay?.notice}
      {row && (
        <label className="grid gap-1">
          {reasonLabel}
          <Input
            name="reason"
            aria-label={reasonLabel}
            className="h-11"
            disabled={busy}
            pattern={String.raw`.*\S.*`}
            maxLength={160}
            required
          />
        </label>
      )}
      <div className="flex gap-2 [&_button]:min-h-11">
        <Button variant="outline" disabled={busy} onClick={close}>
          取消
        </Button>
        <Button
          className="min-w-0 flex-1 whitespace-normal wrap-anywhere"
          type="submit"
          variant={ending ? 'destructive' : 'default'}
          disabled={disabled}
        >
          {ending
            ? '確認卸任'
            : row && row.team !== team
              ? (props.join ? '確認加入並調任 ' : '確認調入 ') + team + ' · ' + target
              : '確認'}
        </Button>
      </div>
      {isError && <span role="alert">操作未確認，請核對版本與資格。</span>}
    </form>
  )
}
