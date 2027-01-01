import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Button } from '@/interfaces/shadcn/button'
import { Label } from '@/interfaces/shadcn/label'
import { Input } from '@/interfaces/shadcn/input'
import { NativeSelect, NativeSelectOption } from '@/interfaces/shadcn/native-select'
import type { Section, TimeCommand, TimeView } from '../application/timesheet-api.dtos'

const states = {
  planned: '已排班',
  away: '與核准假期重疊',
  pending: '待審',
  approved: '已核准',
  rejected: '已駁回',
}
const actions = { scheduling: '新增排班', leave: '送出請假', timesheet: '送出工時' }
function range(p: { startAt: number; endAt: number }) {
  return (
    new Intl.DateTimeFormat('zh-TW', {
      month: 'numeric',
      day: 'numeric',
      weekday: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatRange(p.startAt, p.endAt) +
    ' · ' +
    Number(((p.endAt - p.startAt) / 3600000).toFixed(2)) +
    ' 小時'
  )
}
function field(form: FormData, name: string) {
  const v = form.get(name)
  return typeof v === 'string' ? v : ''
}
function local(t: number) {
  return new Date(t - new Date(t).getTimezoneOffset() * 60000).toISOString().slice(0, -1)
}
export function TimePanel({
  organizationId,
  section,
  load,
  submit,
}: {
  organizationId: string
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
  const [draft, setDraft] = useState<TimeView['suggestions'][number]>()
  const [version, reset] = useState(0)
  const [error, warn] = useState('')
  const [team, filter] = useState('')
  const change = useMutation({
    mutationFn: submit,
    retry: false,
    onSuccess: async (_, command) => {
      if ('startAt' in command) {
        setDraft(undefined)
        reset((v) => v + 1)
      }
      await Promise.all(
        ['time', 'payroll'].map((key) =>
          client.invalidateQueries({ queryKey: ['workspace', key, organizationId] }),
        ),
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
  const { members, rows, suggestions } = query.data
  const planning = section === 'scheduling'
  const visible = team ? rows.filter((r) => r.detail === team) : rows
  return (
    <section className="grid min-w-0 gap-5">
      {suggestions.length > 0 && (
        <div className="grid gap-2">
          <h3 className="font-semibold">帶入時段</h3>
          {suggestions.map((s) => (
            <Button
              className="h-auto justify-start whitespace-normal text-left"
              variant="outline"
              key={s.startAt}
              onClick={() => {
                setDraft(s)
                reset((v) => v + 1)
                warn('')
              }}
            >
              {s.label} · {range(s)}
            </Button>
          ))}
        </div>
      )}
      {(!planning || members.length > 0) && (
        <form
          key={version}
          className="grid min-w-0 gap-4 rounded-xl border p-4"
          onSubmit={(e) => {
            e.preventDefault()
            if (change.isPending) return
            const fields = new FormData(e.currentTarget)
            const value = (name: string) => field(fields, name)
            const startAt = Date.parse(value('start')),
              endAt = Date.parse(value('end'))
            warn('')
            if (!(endAt > startAt)) return warn('結束時間須晚於開始時間。')
            if (section === 'timesheet' && endAt > Date.now()) return warn('時段結束後才能填報。')
            const p = { organizationId, startAt, endAt }
            if (planning) {
              const person = members.find((u) => u.team + ':' + u.accountId === value('person'))
              if (person)
                change.mutate({
                  ...p,
                  action: 'planShift',
                  team: person.team,
                  accountId: person.accountId,
                })
            } else if (section === 'leave')
              change.mutate({
                ...p,
                action: 'requestLeave',
                category: value('category'),
                paid: value('paid') === 'yes',
              })
            else
              change.mutate({
                ...p,
                action: 'submitTime',
                note: value('note'),
                leaveId: draft?.leaveId ?? '',
              })
          }}
        >
          {planning && (
            <Label className="grid">
              團隊與成員
              <NativeSelect required name="person" defaultValue="">
                <NativeSelectOption value="">選擇成員</NativeSelectOption>
                {members.map((u) => (
                  <NativeSelectOption key={u.team + u.accountId} value={u.team + ':' + u.accountId}>
                    {u.team} · {u.label}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </Label>
          )}
          {section === 'leave' && (
            <div className="grid gap-3 sm:grid-cols-2">
              <Label className="grid">
                假別
                <Input name="category" required maxLength={80} placeholder="例如特休、事假" />
              </Label>
              <Label className="grid">
                給薪方式
                <NativeSelect name="paid" required defaultValue="">
                  <NativeSelectOption value="">請選擇</NativeSelectOption>
                  <NativeSelectOption value="yes">有薪</NativeSelectOption>
                  <NativeSelectOption value="no">無薪</NativeSelectOption>
                </NativeSelect>
              </Label>
            </div>
          )}
          <div className="grid gap-3 sm:grid-cols-2">
            <Label className="grid min-w-0">
              開始
              <Input
                type="datetime-local"
                step="any"
                name="start"
                readOnly={!!draft?.leaveId}
                defaultValue={draft ? local(draft.startAt) : ''}
                required
              />
            </Label>
            <Label className="grid min-w-0">
              結束
              <Input
                type="datetime-local"
                step="any"
                name="end"
                readOnly={!!draft?.leaveId}
                defaultValue={draft ? local(draft.endAt) : ''}
                required
              />
            </Label>
          </div>
          {section === 'timesheet' && (
            <Label className="grid">
              工作說明
              <Input name="note" maxLength={160} placeholder="選填，例如專案或工作內容" />
            </Label>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <Button type="submit" disabled={change.isPending}>
              {actions[section]}
            </Button>
            {draft && (
              <Button
                type="button"
                variant="ghost"
                onClick={() => {
                  setDraft(undefined)
                  reset((v) => v + 1)
                }}
              >
                清除帶入
              </Button>
            )}
            <span className="text-muted-foreground text-xs">
              {Intl.DateTimeFormat().resolvedOptions().timeZone}
            </span>
          </div>
        </form>
      )}
      {error && <p role="alert">{error}</p>}
      {change.isError && (
        <p role="alert">
          無法確認結果，請重新載入並檢查時段衝突、權限與審核狀態。
          <Button variant="outline" onClick={() => void query.refetch()}>
            重新載入
          </Button>
        </p>
      )}
      {change.isSuccess && !error && <p role="status">已更新</p>}
      {planning && rows.length > 0 && (
        <Label>
          團隊
          <NativeSelect value={team} onChange={(e) => filter(e.target.value)}>
            <NativeSelectOption value="">全部團隊</NativeSelectOption>
            {Array.from(new Set(rows.map((r) => r.detail))).map((t) => (
              <NativeSelectOption key={t} value={t}>
                {t}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </Label>
      )}
      {!visible.length && <p className="text-muted-foreground">目前沒有紀錄。</p>}
      <div className="divide-y">
        {visible.map((r) => (
          <article key={r.id} className="grid gap-2 py-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <strong>{range(r)}</strong>
              <span className="rounded-md bg-muted px-2 py-1 text-sm">{states[r.status]}</span>
            </div>
            <p className="break-words text-sm">
              {r.label} · {r.detail}
            </p>
            {r.canCancel && (
              <Button
                variant="outline"
                disabled={change.isPending}
                onClick={() => change.mutate({ action: 'cancelShift', organizationId, id: r.id })}
              >
                取消排班
              </Button>
            )}
            {r.canDecide && (
              <form
                className="flex flex-wrap gap-2"
                onSubmit={(e) => {
                  e.preventDefault()
                  const status = e.nativeEvent.submitter?.getAttribute('value')
                  if (status === 'approved' || status === 'rejected')
                    change.mutate({
                      action: section === 'leave' ? 'decideLeave' : 'decideTime',
                      organizationId,
                      id: r.id,
                      status,
                      reason: field(new FormData(e.currentTarget), 'reason'),
                    })
                }}
              >
                <Input
                  name="reason"
                  className="min-w-32 flex-1"
                  required
                  aria-label="審核理由"
                  placeholder="審核理由"
                  maxLength={200}
                />
                <Button type="submit" value="approved" disabled={change.isPending}>
                  核准
                </Button>
                <Button
                  type="submit"
                  value="rejected"
                  variant="outline"
                  disabled={change.isPending}
                >
                  駁回
                </Button>
              </form>
            )}
          </article>
        ))}
      </div>
    </section>
  )
}
