import { useState } from 'react'
import type { FormEvent } from 'react'

type Post = (
  action: 'workforce' | 'salaryBand',
  operation: Record<string, unknown>,
) => Promise<unknown>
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
      ['level', '職級代碼'],
      ['minimum', '下限', 'number'],
      ['midpoint', '中點', 'number'],
      ['maximum', '上限', 'number'],
    ],
  },
  decideSalaryBand: {
    label: '審核薪資帶',
    fields: [
      ['id', '申請 ID'],
      ['reason', '理由'],
    ],
  },
  proposeCompensation: {
    label: '申請個人薪酬',
    fields: [
      ['accountId', '帳號 ID'],
      ['jobGradeId', '職級 ID'],
      ['code', '職級代碼'],
      ['rate', '每小時 Contribution', 'number'],
      ['effectiveFrom', '生效時間', 'datetime-local'],
    ],
  },
  decideCompensation: {
    label: '審核個人薪酬',
    fields: [
      ['id', '申請 ID'],
      ['reason', '理由'],
    ],
  },
  proposeSettlement: { label: '建立結算', fields: [['attendanceId', '出勤 ID']] },
  decideSettlement: {
    label: '審核結算',
    fields: [
      ['attendanceId', '出勤 ID'],
      ['reason', '理由'],
    ],
  },
  paySettlement: { label: '支付結算', fields: [['attendanceId', '出勤 ID']] },
  list: { label: '查詢現行薪資帶', fields: [] },
}

export function OperationsWorkforce({
  organizationId,
  canAdmin,
  post,
}: {
  organizationId: string
  canAdmin: boolean
  post: Post
}) {
  const [action, setAction] = useState('clockIn')
  const [outcome, setOutcome] = useState<
    { kind: 'idle' | 'busy' } | { kind: 'success' | 'error'; message: string }
  >({ kind: 'idle' })
  const busy = outcome.kind === 'busy'
  const result = outcome.kind === 'success' ? outcome.message : ''
  const error = outcome.kind === 'error' ? outcome.message : ''
  const available = Object.entries(actions).filter(
    ([key]) => canAdmin || ['clockIn', 'transferAttendance', 'clockOut'].includes(key),
  )
  const selected = available.find(([key]) => key === action) ?? available[0]
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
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
      setOutcome({
        kind: 'success',
        message: JSON.stringify(
          await post(key === 'list' ? 'salaryBand' : 'workforce', operation),
          null,
          2,
        ),
      })
    } catch {
      setOutcome({ kind: 'error', message: '操作失敗，請確認資料、權限及目前狀態。' })
    }
  }
  return (
    <section className="space-y-3 rounded border border-slate-700 p-4">
      <h2 className="text-lg font-semibold">人力與薪酬</h2>
      <label className="block">
        操作{' '}
        <select
          disabled={busy}
          value={selected[0]}
          onChange={(event) => {
            setAction(event.target.value)
            setOutcome({ kind: 'idle' })
          }}
        >
          {available.map(([key, config]) => (
            <option key={key} value={key}>
              {config.label}
            </option>
          ))}
        </select>
      </label>
      <form key={selected[0]} className="space-y-2" onSubmit={(event) => void submit(event)}>
        {selected[1].fields.map(([name, label, type]) => (
          <label key={name} className="block">
            {label}
            <input
              className="ml-2 rounded border border-slate-600 bg-transparent p-1"
              name={name}
              type={type ?? 'text'}
              min={type === 'number' ? 0 : undefined}
              required
              disabled={busy}
            />
          </label>
        ))}
        {selected[0].startsWith('decide') && (
          <label>
            決定{' '}
            <select name="status" disabled={busy}>
              <option value="approved">核准</option>
              <option value="rejected">駁回</option>
            </select>
          </label>
        )}
        <button className="rounded bg-slate-700 px-3 py-2" disabled={busy} type="submit">
          {busy ? '處理中' : '執行'}
        </button>
      </form>
      {error && <p role="alert">{error}</p>}
      {result && (
        <pre className="overflow-auto text-xs" aria-live="polite">
          {result}
        </pre>
      )}
    </section>
  )
}
