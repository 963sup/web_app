import { SalaryBandTable } from './compensation-salary-table.components'
import { useQuery } from '@tanstack/react-query'
import type { CompensationViewProjection } from '../application/compensation-api.dtos'
import { Button } from '@/interfaces/shadcn/button'
import { Input } from '@/interfaces/shadcn/input'
import { Label } from '@/interfaces/shadcn/label'
import { NativeSelect, NativeSelectOption } from '@/interfaces/shadcn/native-select'
import { useState } from 'react'
import type { FormEvent } from 'react'

type Field = readonly [name: string, label: string, type?: string]
type Section = 'salaryBand' | 'compensation'

const actions: Record<
  | 'createGrade'
  | 'proposeSalaryBand'
  | 'decideSalaryBand'
  | 'proposeCompensation'
  | 'decideCompensation',
  { label: string; group: Section; fields: ReadonlyArray<Field> }
> = {
  createGrade: {
    label: '建立職級',
    group: 'salaryBand',
    fields: [
      ['code', '職級代碼'],
      ['name', '名稱'],
      ['rank', '排序', 'number'],
    ],
  },
  proposeSalaryBand: {
    label: '申請薪資帶',
    group: 'salaryBand',
    fields: [
      ['jobGradeId', '職級'],
      ['minimum', '每小時下限', 'number'],
      ['midpoint', '每小時中點', 'number'],
      ['maximum', '每小時上限', 'number'],
    ],
  },
  decideSalaryBand: {
    label: '審核薪資帶',
    group: 'salaryBand',
    fields: [
      ['id', '待審批申請'],
      ['reason', '理由'],
    ],
  },
  proposeCompensation: {
    label: '申請個人薪酬',
    group: 'compensation',
    fields: [
      ['accountId', '成員'],
      ['jobGradeId', '職級'],
      ['rate', '每小時費率（Contribution）', 'number'],
      ['effectiveFrom', '生效時間', 'datetime-local'],
    ],
  },
  decideCompensation: {
    label: '審核個人薪酬',
    group: 'compensation',
    fields: [
      ['id', '待審批申請'],
      ['reason', '理由'],
    ],
  },
}

type ActionKey = keyof typeof actions

export function CompensationPanel({
  organizationId,
  section,
  canAdmin,
  loadView,
  submitAction,
}: {
  organizationId: string
  section: Section
  canAdmin: boolean
  loadView: () => Promise<CompensationViewProjection>
  submitAction: (payload: Record<string, string | number>) => Promise<unknown>
}) {
  const {
    data: view = null,
    isError: viewError,
    refetch,
  } = useQuery<CompensationViewProjection>({
    queryKey: ['workspace', 'workforce', organizationId],
    queryFn: loadView,
    enabled: typeof window !== 'undefined',
  })
  const onReload = () => void refetch()
  const [action, setAction] = useState<ActionKey | ''>('')
  const [preview, setPreview] = useState('')
  const [selectedGradeId, setSelectedGradeId] = useState('')
  const [outcome, setOutcome] = useState<
    { kind: 'idle' | 'busy' } | { kind: 'success' | 'error'; message: string }
  >({ kind: 'idle' })

  const busy = outcome.kind === 'busy'
  const result = outcome.kind === 'success' ? outcome.message : ''
  const error = outcome.kind === 'error' ? outcome.message : ''

  const bands = view?.bands ?? []
  const grades = view?.grades ?? []
  const available = canAdmin
    ? (Object.keys(actions) as Array<ActionKey>).filter((key) => actions[key].group === section)
    : []
  const selected = action && available.includes(action) ? action : ''
  const gradeName = (id: string) => grades.find((grade) => grade.id === id)?.name ?? '職級'

  const requests =
    selected === 'decideSalaryBand'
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

  const effectiveGradeId = selectedGradeId || (grades.length === 1 ? grades[0].id : '')
  const activeBandForGrade = effectiveGradeId
    ? bands.find((item) => item.jobGradeId === effectiveGradeId)
    : undefined

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!selected || busy) return
    const config = actions[selected]
    const form = new FormData(event.currentTarget)
    const values: Record<string, string | number> = {}
    for (const [name, , type] of config.fields) {
      const raw = form.get(name)
      const value = typeof raw === 'string' ? raw.trim() : ''
      values[name] =
        type === 'number'
          ? Number(value)
          : type === 'datetime-local'
            ? new Date(value).getTime()
            : value
    }
    if (selected === 'proposeSalaryBand') {
      const min = Number(values.minimum)
      const mid = Number(values.midpoint)
      const max = Number(values.maximum)
      if (min > mid || mid > max) {
        setOutcome({ kind: 'error', message: '薪資帶須符合「下限 ≤ 中點 ≤ 上限」。' })
        return
      }
    }
    if (selected.startsWith('decide')) {
      const status = form.get('status')
      if (typeof status === 'string') values.status = status
    }
    setOutcome({ kind: 'busy' })
    try {
      await submitAction({ action: selected, organizationId, ...values })
      setOutcome({ kind: 'success', message: config.label + '完成' })
      setAction('')
      setSelectedGradeId('')
      onReload()
    } catch {
      setOutcome({ kind: 'error', message: '操作失敗，請確認資料、權限及目前狀態。' })
    }
  }

  function renderForm() {
    if (!selected) return null
    const config = actions[selected]
    const fieldNames = new Set(config.fields.map(([name]) => name))
    const missingChoices =
      (fieldNames.has('accountId') && !view?.members.length) ||
      (fieldNames.has('id') && !requests.length) ||
      (fieldNames.has('jobGradeId') && !grades.length)

    const emptyHint =
      fieldNames.has('jobGradeId') && !grades.length
        ? '尚未建立任何職級，請先點擊「建立職級」。'
        : fieldNames.has('id') && !requests.length
          ? '目前無可審核項目（提案人不可審核自己的申請，須由另一位組織擁有者審核）。'
          : '目前沒有可選擇的資料或待審批項目。'

    return (
      <form
        key={selected}
        className="grid gap-3 rounded-lg border border-border bg-muted/30 p-4"
        onSubmit={(event) => void submit(event)}
      >
        <div className="flex items-center justify-between gap-2">
          <h4 className="text-sm font-semibold">{config.label}</h4>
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

        {selected === 'proposeSalaryBand' && (
          <p className="text-xs text-muted-foreground">
            數值規則：下限 ≤ 中點 ≤ 上限；送出後須由另一位組織擁有者審核才會生效。
          </p>
        )}

        {selected === 'proposeCompensation' && effectiveGradeId && (
          <p className="text-xs text-muted-foreground tabular-nums">
            {activeBandForGrade
              ? `此職級生效薪資帶：${activeBandForGrade.minimum} – ${activeBandForGrade.maximum}（中點 ${activeBandForGrade.midpoint}）`
              : '此職級尚未有核准生效的薪資帶，請先至「薪資帶」完成審核。'}
          </p>
        )}

        <div className="grid gap-3 sm:grid-cols-2">
          {config.fields.map(([name, label, type]) => (
            <Label key={name} className="grid gap-1.5">
              <span>{label}</span>
              {name === 'jobGradeId' ? (
                <NativeSelect
                  name={name}
                  required
                  disabled={busy || !grades.length}
                  value={effectiveGradeId}
                  onChange={(event) => setSelectedGradeId(event.target.value)}
                  className="w-full"
                >
                  <NativeSelectOption value="">選擇職級</NativeSelectOption>
                  {grades.map((grade) => (
                    <NativeSelectOption key={grade.id} value={grade.id}>
                      {grade.code} · {grade.name}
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
                  onChange={name === 'rate' ? (e) => setPreview(e.target.value) : undefined}
                  type={type ?? 'text'}
                  min={type === 'number' ? 0 : undefined}
                  required
                  disabled={busy}
                  className="h-10 tabular-nums"
                />
              )}
            </Label>
          ))}
          {selected === 'proposeCompensation' && activeBandForGrade && preview !== '' && (
            <output className="rounded-lg bg-muted p-3 text-sm tabular-nums">
              試算 · 中點比率{' '}
              {activeBandForGrade.midpoint > 0
                ? ((Number(preview) / activeBandForGrade.midpoint) * 100).toFixed(2) + '%'
                : '—'}{' '}
              · 帶內位置{' '}
              {activeBandForGrade.maximum > activeBandForGrade.minimum
                ? (
                    ((Number(preview) - activeBandForGrade.minimum) /
                      (activeBandForGrade.maximum - activeBandForGrade.minimum)) *
                    100
                  ).toFixed(2) + '%'
                : '—'}
              {Number(preview) < activeBandForGrade.minimum ||
              Number(preview) > activeBandForGrade.maximum
                ? ' · 帶外'
                : ''}
            </output>
          )}
          {selected.startsWith('decide') && (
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

        {missingChoices && <p className="text-xs text-muted-foreground">{emptyHint}</p>}

        <div>
          <Button
            className="h-10 shrink-0 px-4 whitespace-nowrap"
            disabled={busy || missingChoices}
            type="submit"
          >
            {busy ? '處理中' : '確認' + config.label}
          </Button>
        </div>
      </form>
    )
  }

  return (
    <section className="grid gap-5">
      <p role="status" className="text-xs text-muted-foreground tabular-nums">
        {viewError
          ? '無法載入資料'
          : !view
            ? '載入中…'
            : section === 'salaryBand'
              ? `職級 ${grades.length} · 生效 ${bands.length} · 待審 ${view.salaryRequests.length}`
              : `待審 ${view.compensationRequests.length}`}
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

      {section === 'salaryBand' && (
        <>
          <p className="text-xs text-muted-foreground">
            流程：① 建立職級 → ② 申請薪資帶（下限 ≤ 中點 ≤ 上限）→ ③ 由另一位組織擁有者審核生效。
          </p>
          {grades.length > 0 && (
            <SalaryBandTable
              rows={grades.map((grade) => {
                const band = bands.find((item) => item.jobGradeId === grade.id)
                return {
                  id: grade.id,
                  code: grade.code,
                  name: grade.name,
                  minimum: band?.minimum ?? null,
                  midpoint: band?.midpoint ?? null,
                  maximum: band?.maximum ?? null,
                }
              })}
            />
          )}
        </>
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
                setPreview('')
                setAction((prev) => (prev === key ? '' : key))
                setSelectedGradeId('')
                setOutcome({ kind: 'idle' })
              }}
            >
              {actions[key].label}
            </Button>
          ))}
        </div>
      )}

      {renderForm()}
    </section>
  )
}
