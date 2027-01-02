import { workPeriod } from '@/interfaces/shadcn/format'
import { ConfirmAction } from '@/interfaces/shadcn/sheet'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import type { ReactNode } from 'react'
import { Button } from '@/interfaces/shadcn/button'
import { Label } from '@/interfaces/shadcn/label'
import { Input, submitForm } from '@/interfaces/shadcn/input'
import { NativeSelect, NativeSelectOption, selectOption } from '@/interfaces/shadcn/native-select'
import type { Section, TimeCommand, TimeView } from '../application/timesheet-api.dtos'

const states = {
  missing: '缺卡',
  blocked: '時段衝突',
  unpaid: '不計薪',
  planned: '已排班',
  away: '與核准假期重疊',
  pending: '待審',
  approved: '已核准',
  rejected: '已駁回',
}
const blank = { start: '', end: '', person: '', category: '', paid: '' }

export function TimePanel({
  organizationId,
  section,
  load,
  submit,
  review,
  setReview,
}: {
  organizationId: string
  review: boolean
  setReview: (review: boolean) => void
  section: Section
  load: () => Promise<TimeView>
  submit: (command: TimeCommand) => Promise<unknown>
}) {
  const client = useQueryClient()
  const query = useQuery({
    queryKey: ['workspace', 'time', organizationId, section],
    queryFn: load,
    enabled: typeof window !== 'undefined',
  })
  const [error, warn] = useState('')
  // Keep drafts only for the lifetime of this organization and section.
  const [draft, setDraft] = useState(blank)
  const [selectedId, choose] = useState('')
  const [reasons, setReasons] = useState<Record<string, string>>({})
  const [created, setCreated] = useState<{ start: number; revision: number }>()
  const [editing, setEditing] = useState<boolean>()
  const change = useMutation({
    mutationFn: submit,
    onSuccess: async (_, command) => {
      if ('startAt' in command) {
        if (command.action === 'planShift') {
          setEditing(false)
          setCreated((prev) => ({ start: command.startAt, revision: (prev?.revision ?? 0) + 1 }))
        }
        setDraft(blank)
      } else if ('reason' in command) {
        setReasons((prev) => ({ ...prev, [command.id]: '' }))
      }
      await Promise.all(
        [
          ['time', organizationId],
          ['payroll', organizationId],
          ['approvalQueue'],
          ['home'],
          ['inbox'],
          ['workday'],
        ].map((key) => client.invalidateQueries({ queryKey: ['workspace', ...key] })),
      )
    },
  })
  if (query.isError)
    return (
      <p role="alert">
        無法讀取，請確認組織權限。<Button onClick={() => void query.refetch()}>重新載入</Button>
      </p>
    )
  if (!query.data) return <p role="status">載入中…</p>
  const { members, rows } = query.data
  const planning = section === 'scheduling'
  const decisions = rows.filter((r) => r.canDecide)
  const index = Math.max(
    0,
    decisions.findIndex((r) => r.id === selectedId),
  )
  const visible = review
    ? decisions.slice(index, index + 1)
    : rows.filter((r) => !r.canDecide).sort((a, b) => Number(b.canCorrect) - Number(a.canCorrect))
  const missing = visible.filter((r) => r.canCorrect).length
  const leave = section === 'leave'
  const personal = leave ? '申請與紀錄' : '工時明細'
  const expanded = editing ?? !rows.length
  const busy = change.isPending
  function emptyMessage() {
    if (review) return '本組織目前沒有待審的' + (leave ? '請假' : '工時') + '申請。'
    return leave ? '尚無請假紀錄。' : '目前沒有工時紀錄。'
  }
  function update(values: Partial<typeof blank>) {
    setDraft({ ...draft, ...values })
    warn('')
    if (change.isSuccess) change.reset()
  }
  const render = (items: Rows) => (
    <div className="grid min-w-0 gap-3">
      {items.map((r) => (
        <article key={r.id} className="grid min-w-0 gap-3 rounded-xl border bg-card p-4">
          <div className="flex items-start justify-between gap-2">
            <div className="grid min-w-0 gap-1">
              <strong className="break-words">
                {r.label} · {r.detail}
              </strong>
              <span className="text-sm tabular-nums text-muted-foreground">{workPeriod(r)}</span>
            </div>
            <span
              data-warning={r.status === 'away' || r.canCorrect}
              className="shrink-0 rounded-md bg-muted px-2 py-1 text-xs data-[warning=true]:bg-amber-500/10 data-[warning=true]:text-amber-700 dark:data-[warning=true]:text-amber-300"
            >
              {states[r.status]}
            </span>
          </div>
          {r.canCancel && (
            <ConfirmAction
              disabled={busy}
              label="取消排班"
              cancel="保留班次"
              subject={r.label + ' · ' + workPeriod(r)}
              confirm={() => change.mutate({ action: 'cancelShift', organizationId, id: r.id })}
            />
          )}
          {(r.canCorrect || r.canDecide) && (
            <form
              className="flex flex-wrap items-end gap-2 border-t pt-3"
              onSubmit={(e) => {
                e.preventDefault()
                if (busy) return
                const reason = (reasons[r.id] ?? '').trim()
                if (!reason) return
                const request = { organizationId, id: r.id, reason }
                const status = e.nativeEvent.submitter?.getAttribute('value')
                if (r.canCorrect) change.mutate({ ...request, action: 'requestCorrection' })
                else if (status === 'approved' || status === 'rejected')
                  change.mutate({
                    ...request,
                    action: leave ? 'decideLeave' : 'decideTime',
                    status,
                  })
              }}
            >
              <Label className="grid min-w-0 basis-full gap-2 sm:flex-1">
                {r.canCorrect ? '補登理由' : '審核理由'}
                {r.canCorrect && (
                  <span className="text-xs text-muted-foreground">
                    僅限全程出勤，送出後將申請補登整班。
                  </span>
                )}
                <Input
                  aria-label={r.canCorrect ? '補登理由' : '審核理由'}
                  onKeyDown={(e) => {
                    if (!e.nativeEvent.isComposing && e.key === 'Enter') e.preventDefault()
                  }}
                  name="reason"
                  className="min-w-0"
                  value={reasons[r.id] ?? ''}
                  onChange={(e) => setReasons({ ...reasons, [r.id]: e.target.value })}
                  required
                  readOnly={busy}
                  pattern=".*\S.*"
                  title="請輸入理由，不能只有空白"
                  placeholder={r.canCorrect ? '例如忘記下班打卡' : '說明核准或駁回的原因'}
                  maxLength={200}
                />
              </Label>
              {(r.canCorrect ? ['correct'] : ['approved', 'rejected']).map((value) => (
                <Button
                  type="submit"
                  key={value}
                  value={value}
                  className="min-h-11 flex-1"
                  variant={value === 'rejected' ? 'outline' : 'default'}
                  disabled={busy}
                >
                  {value === 'correct' ? '申請補登整班' : value === 'approved' ? '核准' : '駁回'}
                </Button>
              ))}
            </form>
          )}
        </article>
      ))}
    </div>
  )
  const form = (planning ? members.length > 0 && expanded : leave && !review) && (
    <TimeForm
      {...{ organizationId, planning, members, busy, draft, update, warn, error }}
      submit={change.mutate}
    />
  )
  return (
    <section className="grid min-w-0 gap-5">
      {!planning && (review || decisions.length > 0) && (
        <div
          role="group"
          aria-label="工作模式"
          className="flex w-fit max-w-full rounded-lg bg-muted p-1"
        >
          {[false, true].map((next) => (
            <Button
              key={String(next)}
              disabled={busy}
              aria-pressed={review === next}
              variant={review === next ? 'outline' : 'ghost'}
              className="min-h-10"
              onClick={() => {
                if (next !== review) {
                  warn('')
                  change.reset()
                  setReview(next)
                }
              }}
            >
              {next ? '待我審批 · ' + decisions.length : personal}
            </Button>
          ))}
        </div>
      )}
      {section === 'timesheet' && !review && !missing && (
        <p className="text-sm text-muted-foreground">
          下班與核准假期結束後會自動記錄，無薪假不計薪。
        </p>
      )}
      {!planning && form}
      {change.isError && (
        <p role="alert">
          無法確認結果，請重新載入並檢查時段衝突、權限與審核狀態。
          <Button variant="outline" onClick={() => void query.refetch()}>
            重新載入
          </Button>
        </p>
      )}
      {change.isSuccess && !error && <p role="status">{outcome(change.variables)}</p>}
      {planning ? (
        <ScheduleBoard
          key={created?.revision}
          initial={created?.start}
          form={form}
          action={
            members.length > 0 && (
              <Button
                className="min-h-10"
                aria-expanded={expanded}
                disabled={busy}
                onClick={() => setEditing(!expanded)}
              >
                {expanded ? '收起表單' : '安排班次'}
              </Button>
            )
          }
          rows={rows}
          render={render}
        />
      ) : (
        <>
          {review && decisions.length > 1 && (
            <div className="flex items-center gap-2">
              <NativeSelect
                className="min-w-0 flex-1 [&_select]:h-11"
                aria-label="選擇待審申請"
                value={decisions[index].id}
                disabled={busy}
                onChange={(e) => choose(e.target.value)}
              >
                {decisions.map((r, i) =>
                  selectOption(
                    r.id,
                    i +
                      1 +
                      ' / ' +
                      decisions.length +
                      ' · ' +
                      r.label +
                      ' · ' +
                      fmt.format(r.startAt),
                  ),
                )}
              </NativeSelect>
              {[-1, 1].map((delta) => (
                <Button
                  key={delta}
                  variant="outline"
                  aria-label={delta < 0 ? '上一筆' : '下一筆'}
                  className="size-11"
                  disabled={busy || !decisions[index + delta]}
                  onClick={() => choose(decisions[index + delta].id)}
                >
                  {delta < 0 ? '←' : '→'}
                </Button>
              ))}
            </div>
          )}
          {!review && (
            <h2 className="font-semibold">
              {leave ? '請假紀錄' : missing ? '工時明細 · ' + missing + ' 筆待補登' : '工時明細'}
            </h2>
          )}
          {visible.length ? render(visible) : <p role="status">{emptyMessage()}</p>}
        </>
      )}
    </section>
  )
}

function TimeForm({
  organizationId,
  planning,
  members,
  busy,
  draft,
  update,
  warn,
  error,
  submit,
}: {
  organizationId: string
  planning: boolean
  members: TimeView['members']
  busy: boolean
  draft: typeof blank
  update: (values: Partial<typeof blank>) => void
  warn: (message: string) => void
  error: string
  submit: (command: TimeCommand) => void
}) {
  const leave = !planning
  const startAt = Date.parse(draft.start)
  const endAt = Date.parse(draft.end)
  const durationHours = (endAt - startAt) / 3_600_000
  function bind(name: keyof typeof blank) {
    return {
      name,
      required: true,
      disabled: busy,
      value: draft[name],
      onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
        update({ [name]: e.target.value }),
    }
  }
  return (
    <form
      aria-label={planning ? '安排班次' : '請假申請'}
      className="grid min-w-0 gap-3 rounded-xl border bg-card p-4 [&_input]:h-10 [&_select]:h-10"
      onSubmit={submitForm((element) => {
        if (busy) return
        warn('')
        if (!(endAt > startAt)) {
          warn('結束時間須晚於開始時間。')
          element.querySelector<HTMLInputElement>('input[name=end]')?.focus()
          return
        }

        const p = { organizationId, startAt, endAt }
        if (planning) {
          const person = members.find((u) => u.team + ':' + u.accountId === draft.person)
          if (person)
            submit({
              ...p,
              action: 'planShift',
              team: person.team,
              accountId: person.accountId,
            })
        } else if (leave)
          submit({
            ...p,
            action: 'requestLeave',
            category: draft.category.trim(),
            paid: draft.paid === 'yes',
          })
      })}
    >
      {planning && <h2 className="font-semibold">安排班次</h2>}
      {planning && (
        <Label className="grid">
          團隊與成員
          <NativeSelect {...bind('person')}>
            <NativeSelectOption value="">選擇成員</NativeSelectOption>
            {members.map((u) => selectOption(u.team + ':' + u.accountId, u.team + ' · ' + u.label))}
          </NativeSelect>
        </Label>
      )}
      {leave && (
        <div className="grid grid-cols-2 gap-3 [&_[data-slot=native-select-wrapper]]:w-full">
          <Label className="grid">
            假別
            <Input
              {...bind('category')}
              pattern=".*\S.*"
              title="請填寫假別，不能只有空白"
              maxLength={80}
              placeholder="例如特休、事假"
            />
          </Label>
          <Label className="grid">
            給薪方式
            <NativeSelect {...bind('paid')}>
              <NativeSelectOption value="">請選擇</NativeSelectOption>
              {selectOption('yes', '有薪')}
              {selectOption('no', '無薪')}
            </NativeSelect>
          </Label>
        </div>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        {(['start', 'end'] as const).map((name) => (
          <Label key={name} className="grid min-w-0">
            {name === 'start' ? '開始' : '結束'}
            <Input
              {...bind(name)}
              type="datetime-local"
              step="any"
              aria-invalid={name === 'end' && !!error}
              aria-describedby={name === 'end' && error ? 'time-error' : undefined}
            />
          </Label>
        ))}
      </div>
      {error && (
        <p id="time-error" role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {leave && (
        <div className="flex flex-wrap gap-2" role="group" aria-label="設定結束時間">
          {[1, 4, 8].map((hours) => (
            <Button
              key={hours}
              aria-pressed={durationHours === hours}
              variant={durationHours === hours ? 'default' : 'outline'}
              className="min-h-10 flex-1"
              disabled={!Number.isFinite(startAt) || busy}
              onClick={() => {
                const until = new Date(startAt + hours * 3_600_000)
                update({
                  end: new Date(until.getTime() - until.getTimezoneOffset() * 60000)
                    .toISOString()
                    .slice(0, 23),
                })
              }}
            >
              {hours} 小時
            </Button>
          ))}
        </div>
      )}
      <p aria-live="polite" className="text-sm text-muted-foreground">
        {endAt > startAt ? (
          <strong className="block text-foreground">{workPeriod({ startAt, endAt })}</strong>
        ) : (
          !planning && '選好開始時間後，可直接選時數。 '
        )}
        {Intl.DateTimeFormat().resolvedOptions().timeZone}
      </p>
      <Button className="min-h-11 sm:justify-self-start" type="submit" disabled={busy}>
        {busy ? '送出中…' : planning ? '新增排班' : '送出請假'}
      </Button>
    </form>
  )
}
type Rows = TimeView['rows']
const fmt = new Intl.DateTimeFormat('zh-TW')
function plusDays(time: number, days: number) {
  const d = new Date(time)
  d.setDate(d.getDate() + days)
  return d.getTime()
}
function monday(time: number) {
  const d = new Date(time)
  d.setHours(0, 0, 0, 0)
  return plusDays(d.getTime(), -((d.getDay() + 6) % 7))
}

function ScheduleBoard({
  form,
  action,
  initial,
  rows,
  render,
}: {
  form: ReactNode
  action: ReactNode
  initial: number | undefined
  rows: Rows
  render: (rows: Rows) => ReactNode
}) {
  const [anchor, setAnchor] = useState(() => monday(initial ?? Date.now()))
  const [team, setTeam] = useState('')
  const [all, setAll] = useState(false)
  const [filter, setFilter] = useState<number | 'conflicts'>()
  const conflicts = filter === 'conflicts'
  const teams = Array.from(new Set(rows.map((r) => r.detail)))
  const selected = teams.includes(team) ? team : ''
  const scoped = rows.filter((r) => !selected || r.detail === selected)
  function overlapping(items: Rows, start: number, length: number) {
    const end = plusDays(start, length)
    return items.filter((r) => r.startAt < end && r.endAt > start)
  }
  const week = all ? scoped : overlapping(scoped, anchor, 7)
  const clashes = week.filter((r) => r.status === 'away')
  const days = all
    ? []
    : Array.from('一二三四五六日', (label, i) => {
        const date = plusDays(anchor, i)
        const shifts = overlapping(week, date, 1)
        return { date, label, shifts, warn: shifts.some((r) => r.status === 'away') }
      })
  const day = days.find((d) => d.date === filter)
  const visible = day?.shifts ?? (conflicts ? clashes : week)
  const title = day ? fmt.format(day.date) : conflicts ? '假期衝突' : all ? '全部日期' : '週班表'
  function moveWeek(step: number) {
    setFilter(undefined)
    setAnchor(monday(step ? plusDays(anchor, step) : Date.now()))
  }
  return (
    <>
      <div className="grid min-w-0 gap-3">
        <div className="flex flex-wrap items-center gap-2 [&>button]:min-h-10">
          {teams.length > 1 ? (
            <NativeSelect
              aria-label="團隊"
              className="min-w-0 max-w-full [&_select]:h-10"
              value={selected}
              onChange={(e) => {
                setFilter(undefined)
                setTeam(e.target.value)
              }}
            >
              <NativeSelectOption value="">全部團隊</NativeSelectOption>
              {teams.map((t) => selectOption(t))}
            </NativeSelect>
          ) : (
            <strong className="min-w-0 truncate">{teams[0] ?? '班表'}</strong>
          )}
          <Button
            variant="outline"
            aria-pressed={all}
            onClick={() => {
              setFilter(undefined)
              setAll(!all)
            }}
          >
            {all ? '週檢視' : '全部日期'}
          </Button>
          <div className="ml-auto">{action}</div>
        </div>
        {form}
        {!all && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <strong>{fmt.formatRange(anchor, plusDays(anchor, 6))}</strong>
              <div className="flex gap-1">
                {([-7, 0, 7] as const).map((step) => (
                  <Button
                    key={step}
                    className="min-h-10 px-2"
                    variant="ghost"
                    onClick={() => moveWeek(step)}
                  >
                    {step === 0 ? '本週' : step < 0 ? '上週' : '下週'}
                  </Button>
                ))}
              </div>
            </div>
            <div className="grid grid-cols-7 gap-1" role="group" aria-label="每日班次">
              {days.map(({ date, label, shifts: { length: count }, warn }) => (
                <Button
                  key={label}
                  variant={filter === date ? 'default' : 'outline'}
                  aria-pressed={filter === date}
                  aria-label={fmt.format(date) + ' ' + count + ' 班' + (warn ? ' 有假期衝突' : '')}
                  className="h-auto min-w-0 flex-col gap-1 px-0 py-2 text-xs data-[conflict=true]:border-amber-500/70 data-[conflict=true]:bg-amber-500/10 data-[conflict=true]:text-amber-800 dark:data-[conflict=true]:text-amber-300"
                  data-conflict={warn && filter !== date}
                  onClick={() => setFilter(filter === date ? undefined : date)}
                >
                  <span>{label}</span>
                  <strong className="text-base">{new Date(date).getDate()}</strong>
                  <span>{warn ? '衝突' : count ? count + '班' : '—'}</span>
                </Button>
              ))}
            </div>
          </>
        )}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 aria-live="polite" className="font-semibold">
            {title} · {visible.length} 班
          </h2>
          {(clashes.length > 0 || conflicts) && (
            <Button
              variant="outline"
              className="min-h-10 text-amber-700 dark:text-amber-300"
              aria-pressed={conflicts}
              onClick={() => setFilter(conflicts ? undefined : 'conflicts')}
            >
              {conflicts ? '顯示全部班次' : '假期衝突 · ' + clashes.length}
            </Button>
          )}
        </div>
      </div>
      {visible.length ? (
        render(visible)
      ) : (
        <p role="status" className="rounded-lg border border-dashed p-5 text-center text-sm">
          {conflicts ? '沒有假期衝突。' : '此範圍沒有班次。'}
        </p>
      )}
    </>
  )
}

function outcome(command: TimeCommand) {
  if (command.action === 'requestCorrection') return '補登申請已送出，等待審核。'
  if (command.action === 'requestLeave') return '請假申請已送出，等待審核。'
  if (command.action === 'decideLeave' || command.action === 'decideTime')
    return (
      (command.status === 'approved' ? '已核准' : '已駁回') +
      (command.action === 'decideLeave' ? '請假申請。' : '工時申請。')
    )
  return '已更新'
}
