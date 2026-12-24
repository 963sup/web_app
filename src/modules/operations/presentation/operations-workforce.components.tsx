import { Button } from '@/interfaces/shadcn/button'
import { Input } from '@/interfaces/shadcn/input'
import { Label } from '@/interfaces/shadcn/label'
import { NativeSelect, NativeSelectOption } from '@/interfaces/shadcn/native-select'
import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'

type Post = (
  action: 'workforce' | 'salaryBand',
  operation: Record<string, unknown>,
) => Promise<unknown>
type WorkforceView = {
  settlementRows: Array<{
    attendanceId: string
    label: string
    amount: number
    canDecide: boolean
    canPay: boolean
  }>
  completedAttendances: Array<{ id: string; label: string; clockInAt: number; clockOutAt: number }>
  members: Array<{ id: string; label: string }>
  attendance: { organizationId: string; clockInAt: number } | null
  grades: Array<{ id: string; code: string; name: string }>
  salaryRequests: Array<{
    id: string
    jobGradeId: string
    minimum: number
    midpoint: number
    maximum: number
  }>
  compensationRequests: Array<{
    id: string
    accountId: string
    label: string
    jobGradeId: string
    rate: number
    effectiveFrom: number
  }>
}
type Field = readonly [name: string, label: string, type?: string]
const actions: Record<string, { label: string; fields: ReadonlyArray<Field> }> = {
  clockIn: { label: '上班打卡', fields: [['repositoryName', '場域名稱']] },
  transferAttendance: { label: '切換場域', fields: [['repositoryName', '場域名稱']] },
  clockOut: { label: '下班打卡', fields: [] },
  createGrade: {
    label: '建立職級',
    fields: [
      ['code', '職級代碼'],
      ['name', '名稱'],
      ['rank', '排序', 'number'],
    ],
  },
  proposeSalaryBand: {
    label: '申請薪資帶',
    fields: [
      ['jobGradeId', '職級'],
      ['minimum', '每小時下限', 'number'],
      ['midpoint', '每小時中點', 'number'],
      ['maximum', '每小時上限', 'number'],
    ],
  },
  decideSalaryBand: {
    label: '審核薪資帶',
    fields: [
      ['id', '待審批申請'],
      ['reason', '理由'],
    ],
  },
  proposeCompensation: {
    label: '申請個人薪酬',
    fields: [
      ['accountId', '成員'],
      ['jobGradeId', '職級'],
      ['rate', '每小時 Contribution', 'number'],
      ['effectiveFrom', '生效時間', 'datetime-local'],
    ],
  },
  decideCompensation: {
    label: '審核個人薪酬',
    fields: [
      ['id', '待審批申請'],
      ['reason', '理由'],
    ],
  },
  proposeSettlement: { label: '建立結算', fields: [['attendanceId', '出勤紀錄']] },
  decideSettlement: {
    label: '審核結算',
    fields: [
      ['attendanceId', '出勤紀錄'],
      ['reason', '理由'],
    ],
  },
  paySettlement: { label: '支付結算', fields: [['attendanceId', '出勤紀錄']] },
  list: { label: '查詢現行薪資帶', fields: [] },
}

export function OperationsWorkforce({
  organizationId,
  canAdmin,
  repositories,
  post,
}: {
  organizationId: string
  canAdmin: boolean
  repositories: ReadonlyArray<{ name: string; permission: string }>
  post: Post
}) {
  const [action, setAction] = useState('')
  const [view, setView] = useState<WorkforceView | null>(null)
  const [viewError, setViewError] = useState(false)
  const [refresh, setRefresh] = useState(0)
  useEffect(() => {
    let alive = true
    setView(null)
    setViewError(false)
    void post('workforce', { action: 'view', organizationId })
      .then((value) => {
        if (alive) setView(value as WorkforceView)
      })
      .catch(() => {
        if (alive) setViewError(true)
      })
    return () => {
      alive = false
    }
  }, [organizationId, refresh])

  const [outcome, setOutcome] = useState<
    { kind: 'idle' | 'busy' } | { kind: 'success' | 'error'; message: string }
  >({ kind: 'idle' })
  const busy = outcome.kind === 'busy'
  const result = outcome.kind === 'success' ? outcome.message : ''
  const [bands, setBands] = useState<
    Array<{ jobGradeId: string; minimum: number; midpoint: number; maximum: number }>
  >([])
  const error = outcome.kind === 'error' ? outcome.message : ''
  const available = Object.entries(actions).filter(([key]) => {
    if (key === 'clockIn') return !!view && !view.attendance
    if (key === 'clockOut') return !!view?.attendance
    if (key === 'transferAttendance') return view?.attendance?.organizationId === organizationId
    return canAdmin
  })
  const selected = available.find(([key]) => key === action)
  const gradeName = (id: string) => view?.grades.find((grade) => grade.id === id)?.name ?? '職級'
  const requests =
    action === 'decideSalaryBand'
      ? (view?.salaryRequests ?? []).map((r) => ({
          id: r.id,
          label:
            gradeName(r.jobGradeId) + ' · ' + r.minimum + ' / ' + r.midpoint + ' / ' + r.maximum,
        }))
      : (view?.compensationRequests ?? []).map((r) => ({
          id: r.id,
          label:
            gradeName(r.jobGradeId) +
            ' · 每小時 ' +
            r.rate +
            ' · ' +
            new Date(r.effectiveFrom).toLocaleString('zh-TW') +
            ' · ' +
            r.label,
        }))
  const attendanceChoices =
    action === 'proposeSettlement'
      ? (view?.completedAttendances ?? []).map((row) => ({
          id: row.id,
          label:
            row.label +
            ' · ' +
            new Date(row.clockInAt).toLocaleString('zh-TW') +
            ' – ' +
            new Date(row.clockOutAt).toLocaleString('zh-TW'),
        }))
      : (view?.settlementRows ?? [])
          .filter((row) => (action === 'decideSettlement' ? row.canDecide : row.canPay))
          .map((row) => ({
            id: row.attendanceId,
            label: row.label + ' · ' + row.amount + ' Contribution',
          }))
  const writable = repositories.filter((repo) => ['write', 'admin'].includes(repo.permission))
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    if (!selected || busy) return
    const [key, config] = selected
    const operation: Record<string, unknown> = { action: key, organizationId }
    for (const [name, , type] of config.fields) {
      const raw = form.get(name)
      const value = typeof raw === 'string' ? raw.trim() : ''
      operation[name] =
        type === 'number'
          ? Number(value)
          : type === 'datetime-local'
            ? new Date(value).getTime()
            : value
    }
    if (key.startsWith('decide')) operation.status = form.get('status')
    setOutcome({ kind: 'busy' })
    try {
      const response = await post(key === 'list' ? 'salaryBand' : 'workforce', operation)
      if (key === 'list') setBands((response as { bands: typeof bands }).bands)
      setOutcome({ kind: 'success', message: config.label + '完成' })
      setAction('')
      setRefresh((n) => n + 1)
    } catch {
      setOutcome({ kind: 'error', message: '操作失敗，請確認資料、權限及目前狀態。' })
    }
  }
  return (
    <section className="space-y-3 rounded border border-border p-4">
      <h2 className="text-lg font-semibold">人力與薪酬</h2>
      <p role="status" className="text-sm text-muted-foreground">
        {viewError
          ? '無法取得出勤狀態'
          : !view
            ? '載入出勤狀態…'
            : view.attendance
              ? '上班中 · ' + new Date(view.attendance.clockInAt).toLocaleString('zh-TW')
              : '尚未上班'}
      </p>
      {viewError && (
        <Button type="button" variant="outline" onClick={() => setRefresh((n) => n + 1)}>
          重新載入
        </Button>
      )}
      <div className="grid grid-cols-2 gap-2" aria-label="出勤操作">
        {available
          .filter(([key]) => ['clockIn', 'transferAttendance', 'clockOut'].includes(key))
          .map(([key, config]) => (
            <Button
              key={key}
              type="button"
              variant={action === key ? 'default' : 'outline'}
              aria-pressed={action === key}
              disabled={busy}
              className="h-12 whitespace-normal"
              onClick={() => {
                setAction(key)
                setOutcome({ kind: 'idle' })
              }}
            >
              {config.label}
            </Button>
          ))}
      </div>
      {canAdmin && (
        <div className="grid gap-2 border-t pt-3">
          <h3 className="font-medium">薪酬與結算</h3>
          <div className="grid grid-cols-2 gap-2">
            {available
              .filter(([key]) => !['clockIn', 'transferAttendance', 'clockOut'].includes(key))
              .map(([key, config]) => (
                <Button
                  key={key}
                  type="button"
                  variant={action === key ? 'default' : 'outline'}
                  aria-pressed={action === key}
                  disabled={busy}
                  className="h-12 whitespace-normal"
                  onClick={() => {
                    setAction(key)
                    setOutcome({ kind: 'idle' })
                  }}
                >
                  {config.label}
                </Button>
              ))}
          </div>
        </div>
      )}
      {selected && (
        <form
          key={selected[0]}
          className="grid gap-3 rounded-lg border bg-card p-3"
          onSubmit={(event) => void submit(event)}
        >
          <h3 className="font-medium">{selected[1].label}</h3>
          {selected[1].fields.map(([name, label, type]) => (
            <Label key={name} className="grid gap-2">
              {label}
              {name === 'repositoryName' ? (
                <NativeSelect
                  name={name}
                  required
                  disabled={busy || !writable.length}
                  defaultValue={writable.length === 1 ? writable[0].name : ''}
                  className="w-full"
                >
                  <NativeSelectOption value="">選擇工作場域</NativeSelectOption>
                  {writable.map((repo) => (
                    <NativeSelectOption key={repo.name} value={repo.name}>
                      {repo.name}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
              ) : name === 'jobGradeId' ? (
                <NativeSelect
                  name={name}
                  required
                  disabled={busy || !view?.grades.length}
                  defaultValue={view?.grades.length === 1 ? view.grades[0].id : ''}
                  className="w-full"
                >
                  <NativeSelectOption value="">選擇職級</NativeSelectOption>
                  {view?.grades.map((grade) => (
                    <NativeSelectOption key={grade.id} value={grade.id}>
                      {grade.code} · {grade.name}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
              ) : name === 'attendanceId' ? (
                <NativeSelect
                  name={name}
                  required
                  disabled={busy || !attendanceChoices.length}
                  defaultValue=""
                  className="w-full"
                >
                  <NativeSelectOption value="">選擇出勤或結算紀錄</NativeSelectOption>
                  {attendanceChoices.map((row) => (
                    <NativeSelectOption key={row.id} value={row.id}>
                      {row.label}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
              ) : name === 'accountId' ? (
                <NativeSelect
                  name={name}
                  required
                  disabled={busy || !view?.members.length}
                  defaultValue=""
                  className="w-full"
                >
                  <NativeSelectOption value="">選擇成員</NativeSelectOption>
                  {view?.members.map((member) => (
                    <NativeSelectOption key={member.id} value={member.id}>
                      {member.label}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
              ) : name === 'id' ? (
                <NativeSelect
                  name={name}
                  required
                  disabled={busy || !requests.length}
                  defaultValue=""
                  className="w-full"
                >
                  <NativeSelectOption value="">選擇待審批申請</NativeSelectOption>
                  {requests.map((request) => (
                    <NativeSelectOption key={request.id} value={request.id}>
                      {request.label}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
              ) : (
                <Input
                  name={name}
                  type={type ?? 'text'}
                  min={type === 'number' ? 0 : undefined}
                  required
                  disabled={busy}
                  className="h-11"
                />
              )}
            </Label>
          ))}
          {selected[1].fields.some(([name]) => name === 'repositoryName') && !writable.length && (
            <p className="text-sm text-muted-foreground">目前沒有可寫入的工作場域。</p>
          )}
          {selected[1].fields.some(([name]) => name === 'attendanceId') &&
            !attendanceChoices.length && (
              <p className="text-sm text-muted-foreground">目前沒有可處理的出勤或結算紀錄。</p>
            )}
          {selected[1].fields.some(([name]) => name === 'id') && !requests.length && (
            <p className="text-sm text-muted-foreground">目前沒有可審批的申請。</p>
          )}
          {selected[0].startsWith('decide') && (
            <Label>
              決定{' '}
              <NativeSelect name="status" required defaultValue="" disabled={busy}>
                <NativeSelectOption value="">選擇審批決定</NativeSelectOption>
                <NativeSelectOption value="approved">核准</NativeSelectOption>
                <NativeSelectOption value="rejected">駁回</NativeSelectOption>
              </NativeSelect>
            </Label>
          )}
          <Button
            className="rounded bg-secondary px-3 py-2"
            disabled={
              busy ||
              (selected[1].fields.some(([name]) => name === 'attendanceId') &&
                !attendanceChoices.length) ||
              (selected[1].fields.some(([name]) => name === 'accountId') &&
                !view?.members.length) ||
              (selected[1].fields.some(([name]) => name === 'id') && !requests.length) ||
              (selected[1].fields.some(([name]) => name === 'jobGradeId') &&
                !view?.grades.length) ||
              (selected[1].fields.some(([name]) => name === 'repositoryName') && !writable.length)
            }
            type="submit"
          >
            {busy ? '處理中' : '確認' + selected[1].label}
          </Button>
        </form>
      )}
      {error && <p role="alert">{error}</p>}
      {result && (
        <p role="status" className="rounded border bg-muted p-3 text-sm">
          {result}
        </p>
      )}
      {bands.map((band) => (
        <div key={band.jobGradeId} className="rounded border p-3 text-sm">
          <p className="font-medium">
            {view?.grades.find((grade) => grade.id === band.jobGradeId)?.name ?? '職級'}
          </p>
          <p>
            下限 {band.minimum} · 中點 {band.midpoint} · 上限 {band.maximum}
          </p>
        </div>
      ))}
    </section>
  )
}
