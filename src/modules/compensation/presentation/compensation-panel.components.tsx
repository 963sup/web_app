import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Button } from '@/interfaces/shadcn/button'
import { Input } from '@/interfaces/shadcn/input'
import { NativeSelect, NativeSelectOption } from '@/interfaces/shadcn/native-select'
import { SalaryBandTable } from './compensation-salary-table.components'
import type {
  PayCommand,
  CompensationViewProjection as View,
} from '../application/compensation-api.dtos'

function percent(n: number, d: number) {
  return d > 0 ? ((100 * n) / d).toFixed(1) + '%' : '—'
}
export function CompensationPanel({
  organizationId,
  loadView,
  submitAction,
  matrix = false,
}: {
  organizationId: string
  matrix?: boolean
  loadView: () => Promise<View>
  submitAction: (payload: PayCommand) => Promise<unknown>
}) {
  const client = useQueryClient()
  const key = ['workspace', 'workforce', organizationId]
  const {
    data: view,
    isError,
    refetch,
  } = useQuery({
    queryKey: key,
    queryFn: loadView,
    refetchOnMount: 'always',
    gcTime: 0,
    retry: false,
  })
  const [user, select] = useState('')
  const [rate, change] = useState('')
  const [message, notify] = useState('')
  const mutation = useMutation({
    mutationFn: submitAction,
    retry: false,
    onSettled: async () => {
      await Promise.all([
        client.invalidateQueries({ queryKey: key }),
        client.invalidateQueries({ queryKey: ['workspace', 'positions', organizationId] }),
      ])
    },
  })
  const busy = mutation.isPending
  async function submit(payload: PayCommand) {
    notify('')
    try {
      await mutation.mutateAsync(payload)
      notify(
        payload.action === 'proposeSalaryBand'
          ? '申請薪資帶完成，待另一位 Owner 審核。'
          : payload.action === 'proposeCompensation'
            ? '個人薪酬已送審。'
            : '審核完成。',
      )
      return true
    } catch {
      notify('未能確認操作。請檢查權限、任職、費率、版本與模式切換覆蓋範圍。')
      return false
    }
  }
  if (isError)
    return (
      <div role="alert">
        無法讀取薪酬。<Button onClick={() => void refetch()}>重試</Button>
      </div>
    )
  if (!view) return <p>載入中…</p>
  const job = view.members.find((m) => m.id === user)?.job
  const band =
    job && (!view.familyMode || job.familyId)
      ? view.bands?.find(
          (b) =>
            b.jobGradeId === job.jobGradeId &&
            b.familyId === (view.familyMode ? job.familyId : undefined),
        )
      : undefined
  const grade = (id: string) => view.grades.find((g) => g.id === id)?.code ?? '未知職等'
  const family = (id?: string) => view.families?.find((f) => f.id === id)?.name ?? '未分職系'
  const requests = matrix ? view.salaryRequests : view.compensationRequests
  return (
    <section className="grid min-w-0 gap-4">
      {message && (
        <p role="status" className="rounded-lg border p-3">
          {message}
        </p>
      )}
      {matrix ? (
        <SalaryBandTable org={organizationId} view={view} busy={busy} submit={submit} />
      ) : (
        <form
          className="grid max-w-xl gap-4 rounded-xl border p-4"
          onSubmit={(event) => {
            event.preventDefault()
            const form = event.currentTarget
            const start = new FormData(form).get('start')
            if (!band || typeof start !== 'string') return
            void submit({
              action: 'proposeCompensation',
              organizationId,
              accountId: user,
              rate: Number(rate),
              effectiveFrom: new Date(start).getTime(),
            }).then((ok) => {
              if (ok) {
                select('')
                change('')
                form.reset()
              }
            })
          }}
        >
          <h2 className="font-semibold">申請個人薪酬</h2>
          <NativeSelect
            required
            aria-label="成員"
            value={user}
            onChange={(e) => {
              select(e.target.value)
              change('')
            }}
          >
            <NativeSelectOption value="">選擇成員</NativeSelectOption>
            {view.members.map((m) => (
              <NativeSelectOption key={m.id} value={m.id}>
                {m.label}
              </NativeSelectOption>
            ))}
          </NativeSelect>
          {user && (
            <p>
              {job
                ? [job.title, family(job.familyId), grade(job.jobGradeId)].join(' · ')
                : '無有效主職或尚未配置職等，請先至人力編制確認。'}
            </p>
          )}
          {job && !band && <p>目前模式沒有符合的核准薪資帶，無法提案。</p>}
          {band && (
            <>
              <p>
                生效薪資帶 {band.minimum} / {band.midpoint} / {band.maximum}
              </p>
              <label>
                每小時費率（Contribution）
                <Input
                  required
                  type="number"
                  min={band.minimum}
                  max={band.maximum}
                  value={rate}
                  onChange={(e) => change(e.target.value)}
                />
              </label>
              {rate && (
                <p>
                  中點比率 {percent(Number(rate), band.midpoint)} · 帶內位置{' '}
                  {percent(Number(rate) - band.minimum, band.maximum - band.minimum)}
                </p>
              )}
              <label>
                生效時間
                <Input name="start" type="datetime-local" required />
              </label>
            </>
          )}
          <Button type="submit" disabled={busy || !band}>
            確認申請個人薪酬
          </Button>
        </form>
      )}
      <h2 className="font-semibold">
        {matrix ? '薪資帶' : '個人薪酬'}待審核 · {requests.length}
      </h2>
      {requests.map((r) => (
        <form
          key={r.id}
          className="grid gap-2 rounded-xl border p-3"
          onSubmit={(event) => {
            event.preventDefault()
            const fields = new FormData(event.currentTarget),
              reason = fields.get('reason')
            if (typeof reason !== 'string' || !reason.trim()) return
            void submit({
              action: matrix ? 'decideSalaryBand' : 'decideCompensation',
              organizationId,
              id: r.id,
              status: fields.get('status') === 'approved' ? 'approved' : 'rejected',
              reason,
            })
          }}
        >
          <strong>
            {'minimum' in r
              ? [
                  r.familyId ? family(r.familyId) : '職等共用',
                  grade(r.jobGradeId),
                  [r.minimum, r.midpoint, r.maximum].join(' / '),
                  r.activate ? '核准將切換全組織為' + (r.familyId ? '職系 × 職等' : '職等制') : '',
                ]
                  .filter(Boolean)
                  .join(' · ')
              : [
                  r.label,
                  r.title,
                  family(r.familyId),
                  grade(r.jobGradeId),
                  '時薪 ' + r.rate,
                  new Date(r.effectiveFrom).toLocaleString(),
                ].join(' · ')}
          </strong>
          <NativeSelect required aria-label="審核決定" name="status" defaultValue="">
            <NativeSelectOption value="">選擇決定</NativeSelectOption>
            <NativeSelectOption value="approved">核准</NativeSelectOption>
            <NativeSelectOption value="rejected">駁回</NativeSelectOption>
          </NativeSelect>
          <Input required name="reason" placeholder="審核理由" aria-label="審核理由" />
          <Button type="submit" disabled={busy}>
            確認審核
          </Button>
        </form>
      ))}
    </section>
  )
}
